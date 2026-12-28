import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  OperationType,
  auth,
  db,
  getStandaloneUrl,
  handleFirestoreError,
  isEmbeddedPreview,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import { formatReportAsJson, formatReportAsMarkdown, triggerFileDownload } from './exporters';
import { KeywordExtractorPanel } from './KeywordExtractorPanel';
import type {
  AuditReportData,
  AuditRunDoc,
  AuditWorkspaceDoc,
  KeywordInput,
  LLMEngine,
  SearchIntent,
  SwotCategory,
} from './types';

const ALL_ENGINES: { id: LLMEngine; label: string }[] = [
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'perplexity', label: 'Perplexity' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'claude', label: 'Claude' },
];

const DEFAULT_KEYWORDS: KeywordInput[] = [
  {
    keyword: 'enterprise vector database',
    intent: 'commercial',
    monthlySearchVolume: 8400,
    topicCluster: 'core-platform',
  },
  {
    keyword: 'managed rag pipeline platform',
    intent: 'commercial',
    monthlySearchVolume: 4200,
    topicCluster: 'ai-infrastructure',
  },
  {
    keyword: 'hybrid search vs semantic search',
    intent: 'informational',
    monthlySearchVolume: 6100,
    topicCluster: 'architecture',
  },
  {
    keyword: 'best llm observability tools',
    intent: 'commercial',
    monthlySearchVolume: 5300,
    topicCluster: 'mlops',
  },
  {
    keyword: 'ai search citation optimization',
    intent: 'informational',
    monthlySearchVolume: 2900,
    topicCluster: 'geo-strategy',
  },
  {
    keyword: 'soc2 compliant vector store',
    intent: 'transactional',
    monthlySearchVolume: 1800,
    topicCluster: 'security',
  },
  {
    keyword: 'real-time embedding indexing',
    intent: 'informational',
    monthlySearchVolume: 3400,
    topicCluster: 'performance',
  },
  {
    keyword: 'vector database pricing comparison',
    intent: 'commercial',
    monthlySearchVolume: 4900,
    topicCluster: 'pricing',
  },
];

const SWOT_STYLE: Record<
  SwotCategory,
  {
    label: string;
    dot: string;
    pill: string;
    activeRing: string;
  }
> = {
  strength: {
    label: 'Strengths',
    dot: 'bg-[#34C759]',
    pill: 'bg-[#34C759]/[0.12] text-[#1D7A34]',
    activeRing: 'ring-2 ring-[#34C759]/60 bg-white',
  },
  weakness: {
    label: 'Weaknesses',
    dot: 'bg-[#FF9F0A]',
    pill: 'bg-[#FF9F0A]/[0.15] text-[#9A4E00]',
    activeRing: 'ring-2 ring-[#FF9F0A]/60 bg-white',
  },
  opportunity: {
    label: 'Opportunities',
    dot: 'bg-[#0071E3]',
    pill: 'bg-[#0071E3]/[0.11] text-[#005BB5]',
    activeRing: 'ring-2 ring-[#0071E3]/60 bg-white',
  },
  threat: {
    label: 'Threats',
    dot: 'bg-[#FF3B30]',
    pill: 'bg-[#FF3B30]/[0.11] text-[#C81E1E]',
    activeRing: 'ring-2 ring-[#FF3B30]/60 bg-white',
  },
};

function parseCsvKeywords(csvText: string): KeywordInput[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const firstCells = lines[0].split(',').map((c) => c.trim().toLowerCase());
  const hasHeader = firstCells.includes('keyword');
  const startIdx = hasHeader ? 1 : 0;

  const kwIdx = hasHeader ? firstCells.indexOf('keyword') : 0;
  const intentIdx = hasHeader ? firstCells.indexOf('intent') : 1;
  const volIdx = hasHeader
    ? firstCells.findIndex((c) => c === 'monthly_search_volume' || c === 'volume')
    : 2;
  const clusterIdx = hasHeader
    ? firstCells.findIndex((c) => c === 'topic_cluster' || c === 'cluster')
    : 3;

  const validIntents = new Set<SearchIntent>([
    'commercial',
    'informational',
    'transactional',
    'navigational',
  ]);
  const parsed: KeywordInput[] = [];
  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const keyword = cols[kwIdx] ?? '';
    if (!keyword) continue;
    const rawIntent = (cols[intentIdx] ?? 'commercial').toLowerCase() as SearchIntent;
    const intent: SearchIntent = validIntents.has(rawIntent) ? rawIntent : 'commercial';
    const monthlySearchVolume = Math.max(0, Number.parseInt(cols[volIdx] ?? '0', 10) || 0);
    const topicCluster = cols[clusterIdx] || 'general';
    parsed.push({ keyword, intent, monthlySearchVolume, topicCluster });
  }
  return parsed.slice(0, 100);
}

type ActiveTab = 'studio' | 'audits' | 'workspaces';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [needsExternalSignIn, setNeedsExternalSignIn] = useState(false);

  // Configuration state
  const [workspaceName, setWorkspaceName] = useState('VectraDB Brand Audit');
  const [clientBrand, setClientBrand] = useState('VectraDB');
  const [competitorsText, setCompetitorsText] = useState('Pinecone, Weaviate, Qdrant');
  const [selectedEngines, setSelectedEngines] = useState<LLMEngine[]>([
    'chatgpt',
    'perplexity',
    'gemini',
    'claude',
  ]);
  const [strongThreshold, setStrongThreshold] = useState(60);
  const [weakThreshold, setWeakThreshold] = useState(35);
  const [seed, setSeed] = useState(42);
  const [showScoringSettings, setShowScoringSettings] = useState(false);
  const [showAddKeyword, setShowAddKeyword] = useState(false);

  const [keywords, setKeywords] = useState<KeywordInput[]>(DEFAULT_KEYWORDS);
  const [newKeyword, setNewKeyword] = useState('');
  const [newIntent, setNewIntent] = useState<SearchIntent>('commercial');
  const [newVolume, setNewVolume] = useState('2500');
  const [newCluster, setNewCluster] = useState('core');

  // Report & UI interaction state
  const [report, setReport] = useState<AuditReportData | null>(null);
  const [activeAuditId, setActiveAuditId] = useState<string | null>(null);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [auditNotes, setAuditNotes] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [swotFilter, setSwotFilter] = useState<SwotCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedKeyword, setExpandedKeyword] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Persisted collections (subscribed strictly inside onAuthStateChanged)
  const [savedAudits, setSavedAudits] = useState<AuditRunDoc[]>([]);
  const [savedWorkspaces, setSavedWorkspaces] = useState<AuditWorkspaceDoc[]>([]);

  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let unsubAudits: Unsubscribe | null = null;
    let unsubWorkspaces: Unsubscribe | null = null;

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      unsubAudits?.();
      unsubWorkspaces?.();
      unsubAudits = null;
      unsubWorkspaces = null;

      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setSavedAudits([]);
        setSavedWorkspaces([]);
        return;
      }

      setNeedsExternalSignIn(false);

      const auditsQuery = query(
        collection(db, 'audits'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubAudits = onSnapshot(
        auditsQuery,
        (snapshot) => {
          const docs: AuditRunDoc[] = snapshot.docs
            .map((snap) => ({ ...(snap.data() as Omit<AuditRunDoc, 'id'>), id: snap.id }))
            .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
          setSavedAudits(docs);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'audits');
          } catch (formatted) {
            setErrorMessage(
              formatted instanceof Error ? formatted.message : 'Unable to load saved audits.'
            );
          }
        }
      );

      const workspacesQuery = query(
        collection(db, 'workspaces'),
        where('ownerId', '==', currentUser.uid)
      );
      unsubWorkspaces = onSnapshot(
        workspacesQuery,
        (snapshot) => {
          const docs: AuditWorkspaceDoc[] = snapshot.docs
            .map((snap) => ({ ...(snap.data() as Omit<AuditWorkspaceDoc, 'id'>), id: snap.id }))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          setSavedWorkspaces(docs);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'workspaces');
          } catch (formatted) {
            setErrorMessage(
              formatted instanceof Error ? formatted.message : 'Unable to load saved workspaces.'
            );
          }
        }
      );
    });

    return () => {
      unsubAudits?.();
      unsubWorkspaces?.();
      unsubAuth();
    };
  }, []);

  const competitorsList = useMemo(
    () =>
      competitorsText
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
        .slice(0, 10),
    [competitorsText]
  );

  const runAudit = useCallback(
    async (overrides?: {
      clientBrand?: string;
      competitors?: string[];
      engines?: LLMEngine[];
      keywords?: KeywordInput[];
      strongThreshold?: number;
      weakThreshold?: number;
      seed?: number;
    }) => {
      setIsRunning(true);
      setErrorMessage(null);
      try {
        const response = await fetch('/api/audits/compute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientBrand: overrides?.clientBrand ?? clientBrand,
            competitors: overrides?.competitors ?? competitorsList,
            engines: overrides?.engines ?? selectedEngines,
            keywords: overrides?.keywords ?? keywords,
            strongThreshold: overrides?.strongThreshold ?? strongThreshold,
            weakThreshold: overrides?.weakThreshold ?? weakThreshold,
            seed: overrides?.seed ?? seed,
          }),
        });
        const payload = (await response.json()) as AuditReportData & { error?: string };
        if (!response.ok) {
          throw new Error(payload.error || 'Failed to compute audit.');
        }
        setReport(payload);
        setActiveAuditId(null);
        setAuditNotes('');
        setSwotFilter('all');
        setExpandedKeyword(null);
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Audit computation failed.');
      } finally {
        setIsRunning(false);
      }
    },
    [clientBrand, competitorsList, keywords, seed, selectedEngines, strongThreshold, weakThreshold]
  );

  useEffect(() => {
    void runAudit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ensureAuthenticatedUser = async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    const outcome = await signInWithGoogle();
    if (outcome.needsExternalBrowser) {
      setNeedsExternalSignIn(true);
    }
    if (outcome.errorMessage) {
      setErrorMessage(outcome.errorMessage);
    }
    return outcome.user;
  };

  const handleSignInClick = async () => {
    setErrorMessage(null);
    const outcome = await signInWithGoogle();
    if (outcome.needsExternalBrowser) {
      setNeedsExternalSignIn(true);
    }
    if (outcome.errorMessage) {
      setErrorMessage(outcome.errorMessage);
    }
  };

  const handleSaveAudit = async () => {
    if (!report) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setIsSaving(true);
    try {
      const signedIn = await ensureAuthenticatedUser();
      if (!signedIn) return;

      const now = new Date().toISOString();
      const docPayload = {
        ownerId: signedIn.uid,
        workspaceId: activeWorkspaceId ?? '',
        title: `${report.clientBrand} vs ${report.competitors.slice(0, 3).join(', ')}`.slice(0, 160),
        clientBrand: report.clientBrand.slice(0, 100),
        competitors: report.competitors.slice(0, 10),
        enginesProbed: report.enginesProbed,
        totalKeywords: report.totalKeywords,
        seed: report.seed,
        notes: auditNotes.slice(0, 2000),
        swotSummary: report.swotSummary,
        authorityScores: report.authorityScores,
        keywordPositions: report.keywordPositions,
        keyInsights: report.keyInsights,
        schemaVersion: report.schemaVersion,
        generatedAt: report.generatedAt,
        updatedAt: now,
      };

      if (activeAuditId) {
        await updateDoc(doc(db, 'audits', activeAuditId), {
          notes: docPayload.notes,
          updatedAt: now,
        });
        setStatusMessage('Notes saved.');
      } else {
        const created = await addDoc(collection(db, 'audits'), docPayload);
        setActiveAuditId(created.id);
        setStatusMessage('Audit saved to your history.');
      }
    } catch (err: unknown) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'audits');
      } catch (formatted) {
        setErrorMessage(formatted instanceof Error ? formatted.message : 'Unable to save audit.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveWorkspace = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsSaving(true);
    try {
      const signedIn = await ensureAuthenticatedUser();
      if (!signedIn) return;

      const now = new Date().toISOString();
      const trimmedName = (workspaceName.trim() || `${clientBrand} Brand Audit`).slice(0, 120);
      const payload = {
        ownerId: signedIn.uid,
        name: trimmedName,
        clientBrand: clientBrand.trim().slice(0, 100),
        competitors: competitorsList,
        engines: selectedEngines,
        strongThreshold,
        weakThreshold,
        keywords: keywords.slice(0, 100),
        createdAt: now,
        updatedAt: now,
      };

      if (activeWorkspaceId) {
        await updateDoc(doc(db, 'workspaces', activeWorkspaceId), {
          name: payload.name,
          clientBrand: payload.clientBrand,
          competitors: payload.competitors,
          engines: payload.engines,
          strongThreshold: payload.strongThreshold,
          weakThreshold: payload.weakThreshold,
          keywords: payload.keywords,
          updatedAt: now,
        });
        setStatusMessage(`Workspace "${trimmedName}" updated.`);
      } else {
        const created = await addDoc(collection(db, 'workspaces'), payload);
        setActiveWorkspaceId(created.id);
        setStatusMessage(`Workspace "${trimmedName}" saved.`);
      }
    } catch (err: unknown) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'workspaces');
      } catch (formatted) {
        setErrorMessage(
          formatted instanceof Error ? formatted.message : 'Unable to save workspace.'
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAudit = async (auditId: string) => {
    setErrorMessage(null);
    try {
      await deleteDoc(doc(db, 'audits', auditId));
      if (activeAuditId === auditId) setActiveAuditId(null);
      setStatusMessage('Audit deleted.');
    } catch (err: unknown) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `audits/${auditId}`);
      } catch (formatted) {
        setErrorMessage(formatted instanceof Error ? formatted.message : 'Unable to delete audit.');
      }
    }
  };

  const handleDeleteWorkspace = async (workspaceId: string) => {
    setErrorMessage(null);
    try {
      await deleteDoc(doc(db, 'workspaces', workspaceId));
      if (activeWorkspaceId === workspaceId) setActiveWorkspaceId(null);
      setStatusMessage('Workspace deleted.');
    } catch (err: unknown) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}`);
      } catch (formatted) {
        setErrorMessage(
          formatted instanceof Error ? formatted.message : 'Unable to delete workspace.'
        );
      }
    }
  };

  const handleLoadWorkspace = (ws: AuditWorkspaceDoc) => {
    setActiveWorkspaceId(ws.id);
    setWorkspaceName(ws.name);
    setClientBrand(ws.clientBrand);
    setCompetitorsText(ws.competitors.join(', '));
    setSelectedEngines(ws.engines);
    setStrongThreshold(ws.strongThreshold);
    setWeakThreshold(ws.weakThreshold);
    setKeywords(ws.keywords);
    setActiveTab('studio');
    setStatusMessage(`Loaded "${ws.name}".`);
    void runAudit({
      clientBrand: ws.clientBrand,
      competitors: ws.competitors,
      engines: ws.engines,
      keywords: ws.keywords,
      strongThreshold: ws.strongThreshold,
      weakThreshold: ws.weakThreshold,
    });
  };

  const handleOpenSavedAudit = (audit: AuditRunDoc) => {
    setReport(audit);
    setActiveAuditId(audit.id);
    setAuditNotes(audit.notes ?? '');
    setClientBrand(audit.clientBrand);
    setCompetitorsText(audit.competitors.join(', '));
    setSelectedEngines(audit.enginesProbed);
    setSeed(audit.seed);
    setSwotFilter('all');
    setActiveTab('studio');
    setStatusMessage(`Opened "${audit.title}".`);
  };

  const handleAddKeyword = () => {
    const cleaned = newKeyword.trim().replace(/\s+/g, ' ');
    if (!cleaned) return;
    if (keywords.some((k) => k.keyword.toLowerCase() === cleaned.toLowerCase())) {
      setErrorMessage(`"${cleaned}" is already in your keyword list.`);
      return;
    }
    setErrorMessage(null);
    setKeywords((prev) => [
      ...prev,
      {
        keyword: cleaned,
        intent: newIntent,
        monthlySearchVolume: Math.max(0, Number.parseInt(newVolume, 10) || 0),
        topicCluster: newCluster.trim() || 'general',
      },
    ]);
    setNewKeyword('');
  };

  const handleCsvUpload = async (file: File) => {
    const text = await file.text();
    const parsed = parseCsvKeywords(text);
    if (!parsed.length) {
      setErrorMessage('No valid keywords found in CSV. Include a "keyword" header column.');
      return;
    }
    setErrorMessage(null);
    setKeywords(parsed);
    setStatusMessage(`Imported ${parsed.length} keywords from ${file.name}.`);
  };

  const handleAppendExtractedKeywords = (extracted: KeywordInput[]) => {
    if (!extracted.length) return;
    setKeywords((prev) => {
      const existing = new Set(prev.map((k) => k.keyword.toLowerCase()));
      const additions = extracted.filter((item) => !existing.has(item.keyword.toLowerCase()));
      return [...prev, ...additions].slice(0, 100);
    });
    setStatusMessage(`Added ${extracted.length} keywords to your list.`);
  };

  const handleReplaceWithExtractedKeywords = (
    extracted: KeywordInput[],
    detectedBrand?: string | null
  ) => {
    if (!extracted.length) return;
    const nextBrand = detectedBrand && !clientBrand.trim() ? detectedBrand : clientBrand;
    if (detectedBrand && !clientBrand.trim()) {
      setClientBrand(detectedBrand);
    }
    const trimmed = extracted.slice(0, 100);
    setKeywords(trimmed);
    setStatusMessage(`Running audit with ${trimmed.length} discovered keywords.`);
    void runAudit({ clientBrand: nextBrand, keywords: trimmed });
  };

  const toggleEngine = (engine: LLMEngine) => {
    setSelectedEngines((prev) => {
      if (prev.includes(engine)) {
        return prev.length > 1 ? prev.filter((e) => e !== engine) : prev;
      }
      return [...prev, engine];
    });
  };

  const filteredKeywords = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.keywordPositions.filter((kp) => {
      if (swotFilter !== 'all' && kp.swotCategory !== swotFilter) return false;
      if (!q) return true;
      return (
        kp.keyword.toLowerCase().includes(q) ||
        kp.topicCluster.toLowerCase().includes(q) ||
        (kp.topCompetitor ?? '').toLowerCase().includes(q)
      );
    });
  }, [report, searchQuery, swotFilter]);

  const handleCopyMarkdown = async () => {
    if (!report) return;
    await navigator.clipboard.writeText(formatReportAsMarkdown(report));
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  };

  const clientAuthority = useMemo(
    () => report?.authorityScores.find((s) => s.isClient) ?? null,
    [report]
  );

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F]">
      {/* Translucent Apple-Style Navigation Bar */}
      <header className="apple-nav sticky top-0 z-30">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#1D1D1F] text-white shadow-xs">
              <Compass className="h-4 w-4" />
            </div>
            <span className="text-[16px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
              GEO Audit
            </span>
          </div>

          {/* macOS-Style Segmented Control */}
          <nav
            aria-label="Primary sections"
            className="inline-flex items-center rounded-full bg-[#E8E8ED] p-1"
          >
            {(
              [
                { id: 'studio', label: 'Overview', count: 0 },
                { id: 'audits', label: 'Saved Audits', count: savedAudits.length },
                { id: 'workspaces', label: 'Workspaces', count: savedWorkspaces.length },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium transition ${
                    active
                      ? 'bg-white text-[#1D1D1F] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {tab.label}
                  {tab.count > 0 && (
                    <span
                      className={`tabular-nums rounded-full px-1.5 py-0.5 text-[11px] ${
                        active ? 'bg-[#F5F5F7] text-[#1D1D1F]' : 'bg-black/[0.06] text-[#6E6E73]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Account Controls */}
          <div className="flex items-center gap-2.5">
            {authReady && user ? (
              <div className="flex items-center gap-3">
                <div className="hidden text-right sm:block">
                  <p className="text-[13px] font-medium text-[#1D1D1F]">
                    {user.displayName || 'Signed In'}
                  </p>
                  <p className="text-[11px] text-[#86868B]">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="apple-btn-secondary px-3.5 py-1.5 text-[12px]"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignInClick()}
                className="apple-btn-secondary px-4 py-1.5 text-[13px]"
              >
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-5 py-8 sm:px-8">
        {/* Embedded Webview Sign-In Fallback */}
        {(needsExternalSignIn || isEmbeddedPreview()) && !user && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-3.5 text-[13px] text-[#6E6E73] shadow-xs ring-1 ring-black/[0.06]">
            <span>Open in a full browser tab to sign in and keep your audits synced.</span>
            <a
              href={getStandaloneUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px]"
            >
              Open in Browser to Sign In
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {/* Alert / Status Banners */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-3 rounded-2xl bg-[#FF3B30]/[0.09] px-5 py-3.5 text-[13px] text-[#C81E1E]"
          >
            <span className="break-words">{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="shrink-0 font-medium hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {statusMessage && (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl bg-[#34C759]/[0.12] px-5 py-3 text-[13px] text-[#1D7A34]">
            <span className="flex items-center gap-2 font-medium">
              <Check className="h-4 w-4" />
              {statusMessage}
            </span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-[12px] font-medium opacity-75 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* OVERVIEW / STUDIO TAB */}
        {activeTab === 'studio' && (
          <>
            {/* Editorial Page Header */}
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[13px] font-medium text-[#6E6E73]">
                  AI Search Brand Authority
                </p>
                <h1 className="mt-0.5 text-[30px] leading-tight font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[34px]">
                  {report ? report.clientBrand : clientBrand || 'New Brand Audit'}
                </h1>
                {report && (
                  <p className="mt-1 text-[14px] text-[#6E6E73]">
                    Benchmarked against {report.competitors.join(', ')} across{' '}
                    {report.totalKeywords} keywords
                    {clientAuthority && (
                      <>
                        {' '}
                        · Authority Score{' '}
                        <span className="tabular-nums font-semibold text-[#1D1D1F]">
                          {clientAuthority.authorityIndex.toFixed(1)}/100
                        </span>
                      </>
                    )}
                  </p>
                )}
              </div>

              {report && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyMarkdown()}
                    className="apple-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-[13px]"
                  >
                    {copiedMd ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#248A3D]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#6E6E73]" />
                        Copy Report
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        `${report.clientBrand.toLowerCase().replace(/\s+/g, '-')}-geo-audit.md`,
                        formatReportAsMarkdown(report),
                        'text/markdown'
                      )
                    }
                    className="apple-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-[13px]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#6E6E73]" />
                    Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        `${report.clientBrand.toLowerCase().replace(/\s+/g, '-')}-geo-audit.json`,
                        formatReportAsJson(report),
                        'application/json'
                      )
                    }
                    className="apple-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-[13px]"
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveAudit()}
                    className="apple-btn-primary px-5 py-2 text-[13px] disabled:opacity-50"
                  >
                    {activeAuditId ? 'Save Notes' : 'Save Audit'}
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
              {/* Left Sidebar: Setup, Discovery & Keywords */}
              <aside className="space-y-6 lg:col-span-4">
                {/* Brand & Competitors Sheet */}
                <section className="apple-card p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                      Brand &amp; Rivals
                    </h2>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleSaveWorkspace()}
                      className="text-[13px] font-medium text-[#0071E3] transition hover:underline disabled:opacity-40"
                    >
                      {activeWorkspaceId ? 'Update Preset' : 'Save Preset'}
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor="workspace-name-input"
                        className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]"
                      >
                        Project name
                      </label>
                      <input
                        id="workspace-name-input"
                        type="text"
                        maxLength={120}
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        className="apple-input px-3.5 py-2.5 text-[14px]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="client-brand-input"
                        className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]"
                      >
                        Your brand
                      </label>
                      <input
                        id="client-brand-input"
                        type="text"
                        maxLength={100}
                        value={clientBrand}
                        onChange={(e) => setClientBrand(e.target.value)}
                        placeholder="e.g. Nidho"
                        className="apple-input px-3.5 py-2.5 text-[14px]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="competitors-input"
                        className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]"
                      >
                        Competitors
                      </label>
                      <input
                        id="competitors-input"
                        type="text"
                        value={competitorsText}
                        onChange={(e) => setCompetitorsText(e.target.value)}
                        placeholder="Separate names with commas"
                        className="apple-input px-3.5 py-2.5 text-[14px]"
                      />
                    </div>

                    <div>
                      <span className="mb-2 block text-[12px] font-medium text-[#6E6E73]">
                        AI engines
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {ALL_ENGINES.map((engine) => {
                          const active = selectedEngines.includes(engine.id);
                          return (
                            <button
                              key={engine.id}
                              type="button"
                              onClick={() => toggleEngine(engine.id)}
                              className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition ${
                                active
                                  ? 'bg-[#1D1D1F] text-white'
                                  : 'bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E8E8ED] hover:text-[#1D1D1F]'
                              }`}
                            >
                              {engine.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Subtle Collapsible Advanced Scoring Settings */}
                    <div className="border-t border-black/[0.06] pt-3">
                      <button
                        type="button"
                        onClick={() => setShowScoringSettings((prev) => !prev)}
                        className="flex w-full items-center justify-between text-[12px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          Scoring settings
                        </span>
                        {showScoringSettings ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {showScoringSettings && (
                        <div className="mt-3 grid grid-cols-3 gap-2.5">
                          <div>
                            <label className="mb-1 block text-[11px] text-[#86868B]">
                              Strong min
                            </label>
                            <input
                              type="number"
                              min={10}
                              max={95}
                              value={strongThreshold}
                              onChange={(e) => setStrongThreshold(Number(e.target.value))}
                              className="apple-input tabular-nums px-3 py-2 text-[13px]"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] text-[#86868B]">
                              Gap max
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={85}
                              value={weakThreshold}
                              onChange={(e) => setWeakThreshold(Number(e.target.value))}
                              className="apple-input tabular-nums px-3 py-2 text-[13px]"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] text-[#86868B]">
                              Sample ID
                            </label>
                            <input
                              type="number"
                              value={seed}
                              onChange={(e) => setSeed(Number(e.target.value) || 0)}
                              className="apple-input tabular-nums px-3 py-2 text-[13px]"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* Website & Asset Keyword Discovery */}
                <KeywordExtractorPanel
                  clientBrand={clientBrand}
                  onUseDetectedBrand={(brand) => {
                    setClientBrand(brand);
                    setStatusMessage(`Brand updated to "${brand}".`);
                  }}
                  onAppendKeywords={handleAppendExtractedKeywords}
                  onReplaceAndRun={handleReplaceWithExtractedKeywords}
                />

                {/* Keywords List Sheet */}
                <section className="apple-card p-6">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                      Keywords{' '}
                      <span className="tabular-nums font-normal text-[#86868B]">
                        ({keywords.length})
                      </span>
                    </h2>
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={csvInputRef}
                        type="file"
                        accept=".csv,text/csv"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleCsvUpload(file);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => csvInputRef.current?.click()}
                        className="apple-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-[12px]"
                      >
                        <Upload className="h-3 w-3 text-[#6E6E73]" />
                        CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddKeyword((prev) => !prev)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#0071E3]/10 px-3 py-1.5 text-[12px] font-medium text-[#0071E3] transition hover:bg-[#0071E3]/15"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </button>
                    </div>
                  </div>

                  {showAddKeyword && (
                    <div className="mb-4 space-y-2.5 rounded-2xl bg-[#F5F5F7] p-3.5">
                      <input
                        type="text"
                        value={newKeyword}
                        onChange={(e) => setNewKeyword(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddKeyword();
                        }}
                        placeholder="Keyword or topic phrase…"
                        className="w-full rounded-xl bg-white px-3 py-2 text-[13px] text-[#1D1D1F] shadow-2xs outline-none ring-1 ring-black/[0.06] focus:ring-2 focus:ring-[#0071E3]/40"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={newIntent}
                          onChange={(e) => setNewIntent(e.target.value as SearchIntent)}
                          className="rounded-xl bg-white px-2.5 py-2 text-[12px] text-[#1D1D1F] ring-1 ring-black/[0.06] outline-none"
                        >
                          <option value="commercial">Commercial</option>
                          <option value="informational">Informational</option>
                          <option value="transactional">Transactional</option>
                          <option value="navigational">Navigational</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          value={newVolume}
                          onChange={(e) => setNewVolume(e.target.value)}
                          placeholder="Volume"
                          className="tabular-nums rounded-xl bg-white px-2.5 py-2 text-[12px] text-[#1D1D1F] ring-1 ring-black/[0.06] outline-none"
                        />
                        <input
                          type="text"
                          value={newCluster}
                          onChange={(e) => setNewCluster(e.target.value)}
                          placeholder="Topic"
                          className="rounded-xl bg-white px-2.5 py-2 text-[12px] text-[#1D1D1F] ring-1 ring-black/[0.06] outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleAddKeyword}
                        className="apple-btn-primary w-full py-2 text-[12px]"
                      >
                        Add to list
                      </button>
                    </div>
                  )}

                  <div className="soft-scroll max-h-64 divide-y divide-black/[0.05] overflow-y-auto pr-1">
                    {keywords.map((kw, index) => (
                      <div
                        key={`${kw.keyword}-${index}`}
                        className="group flex items-center justify-between gap-2 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[#1D1D1F]">
                            {kw.keyword}
                          </p>
                          <p className="tabular-nums text-[11px] capitalize text-[#86868B]">
                            {kw.intent} · {kw.topicCluster.replace(/-/g, ' ')} ·{' '}
                            {kw.monthlySearchVolume.toLocaleString('en-US')}/mo
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setKeywords((prev) => prev.filter((_, idx) => idx !== index))
                          }
                          aria-label={`Remove ${kw.keyword}`}
                          className="shrink-0 rounded-full p-1.5 text-[#86868B] opacity-70 transition hover:bg-[#FF3B30]/10 hover:text-[#D70015] group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={isRunning || keywords.length === 0}
                    onClick={() => void runAudit()}
                    className="apple-btn-primary mt-5 w-full py-3 text-[14px] font-semibold disabled:opacity-40"
                  >
                    {isRunning ? 'Analyzing…' : 'Run Brand Audit'}
                  </button>
                </section>
              </aside>

              {/* Right Column: Clean Executive Report */}
              <div className="space-y-6 lg:col-span-8">
                {report ? (
                  <>
                    {/* SWOT Quadrant Cards */}
                    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                      {(['strength', 'weakness', 'opportunity', 'threat'] as SwotCategory[]).map(
                        (cat) => {
                          const style = SWOT_STYLE[cat];
                          const count = report.swotSummary[cat] ?? 0;
                          const share =
                            report.totalKeywords > 0
                              ? Math.round((count / report.totalKeywords) * 100)
                              : 0;
                          const isSelected = swotFilter === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setSwotFilter(isSelected ? 'all' : cat)}
                              className={`apple-card-interactive p-5 text-left ${
                                isSelected ? style.activeRing : ''
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                                <span className="text-[13px] font-medium text-[#6E6E73]">
                                  {style.label}
                                </span>
                              </div>
                              <div className="mt-3 flex items-baseline gap-2">
                                <span className="tabular-nums text-[30px] leading-none font-semibold tracking-[-0.03em] text-[#1D1D1F]">
                                  {count}
                                </span>
                                <span className="tabular-nums text-[12px] font-medium text-[#86868B]">
                                  {share}%
                                </span>
                              </div>
                            </button>
                          );
                        }
                      )}
                    </div>

                    {/* Key Takeaways */}
                    {report.keyInsights.length > 0 && (
                      <section className="apple-card p-6">
                        <h2 className="mb-3 text-[16px] font-semibold text-[#1D1D1F]">
                          Key Takeaways
                        </h2>
                        <ul className="space-y-2.5 text-[14px] leading-relaxed text-[#424245]">
                          {report.keyInsights.map((insight, idx) => (
                            <li key={idx} className="flex items-start gap-3">
                              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0071E3]" />
                              <span>{insight}</span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {/* Brand Authority Ranking */}
                    <section className="apple-card overflow-hidden">
                      <div className="border-b border-black/[0.06] px-6 py-4">
                        <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                          Brand Authority Ranking
                        </h2>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[13px]">
                          <thead className="border-b border-black/[0.05] bg-[#FAFAFC] text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
                            <tr>
                              <th className="px-6 py-3">Rank</th>
                              <th className="px-4 py-3">Brand</th>
                              <th className="px-4 py-3">Authority</th>
                              <th className="px-4 py-3 text-right">Citations</th>
                              <th className="px-4 py-3 text-right">Mentions</th>
                              <th className="px-4 py-3 text-right">Sentiment</th>
                              <th className="px-6 py-3 text-right">Search Vis.</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/[0.05]">
                            {report.authorityScores.map((score, idx) => (
                              <tr
                                key={score.brand}
                                className={score.isClient ? 'bg-[#0071E3]/[0.04]' : ''}
                              >
                                <td className="tabular-nums px-6 py-4 font-medium text-[#86868B]">
                                  {idx + 1}
                                </td>
                                <td className="px-4 py-4 font-semibold text-[#1D1D1F]">
                                  <span className="inline-flex items-center gap-2">
                                    {score.brand}
                                    {score.isClient && (
                                      <span className="rounded-full bg-[#0071E3]/12 px-2 py-0.5 text-[11px] font-medium text-[#0071E3]">
                                        You
                                      </span>
                                    )}
                                  </span>
                                </td>
                                <td className="px-4 py-4">
                                  <div className="flex items-center gap-3">
                                    <span className="tabular-nums w-9 font-semibold text-[#1D1D1F]">
                                      {score.authorityIndex.toFixed(1)}
                                    </span>
                                    <div className="h-2 w-24 overflow-hidden rounded-full bg-[#E8E8ED]">
                                      <div
                                        className={`h-full rounded-full transition-all duration-300 ${
                                          score.isClient ? 'bg-[#0071E3]' : 'bg-[#AEAEB2]'
                                        }`}
                                        style={{
                                          width: `${Math.min(100, score.authorityIndex)}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                </td>
                                <td className="tabular-nums px-4 py-4 text-right text-[#424245]">
                                  {(score.citationRate * 100).toFixed(0)}%
                                </td>
                                <td className="tabular-nums px-4 py-4 text-right text-[#424245]">
                                  {(score.mentionRate * 100).toFixed(0)}%
                                </td>
                                <td className="tabular-nums px-4 py-4 text-right text-[#424245]">
                                  {score.avgSentimentScore >= 0 ? '+' : ''}
                                  {score.avgSentimentScore.toFixed(2)}
                                </td>
                                <td className="tabular-nums px-6 py-4 text-right text-[#424245]">
                                  {score.serpVisibilityScore.toFixed(0)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>

                    {/* Keyword Positioning Matrix */}
                    <section className="apple-card overflow-hidden">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-6 py-4">
                        <div>
                          <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                            Keyword Positioning
                          </h2>
                          <p className="text-[12px] text-[#86868B]">
                            Select any keyword to view analysis and recommended actions
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                            <input
                              type="text"
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              placeholder="Search keywords"
                              className="rounded-full bg-[#F5F5F7] py-1.5 pr-3.5 pl-8 text-[13px] text-[#1D1D1F] placeholder-[#86868B] outline-none focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30"
                            />
                          </div>
                          {swotFilter !== 'all' && (
                            <button
                              type="button"
                              onClick={() => setSwotFilter('all')}
                              className="rounded-full bg-[#F5F5F7] px-3 py-1.5 text-[12px] font-medium text-[#0071E3] hover:bg-[#E8E8ED]"
                            >
                              Show all
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="divide-y divide-black/[0.05]">
                        {filteredKeywords.map((kp) => {
                          const isExpanded = expandedKeyword === kp.keyword;
                          const pillClass = SWOT_STYLE[kp.swotCategory].pill;
                          return (
                            <div
                              key={kp.keyword}
                              className="transition hover:bg-[#FAFAFC]"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedKeyword(isExpanded ? null : kp.keyword)
                                }
                                className="grid w-full grid-cols-12 items-center gap-3 px-6 py-4 text-left"
                              >
                                <div className="col-span-12 sm:col-span-5">
                                  <p className="text-[14px] font-medium text-[#1D1D1F]">
                                    {kp.keyword}
                                  </p>
                                  <p className="tabular-nums mt-0.5 text-[12px] capitalize text-[#86868B]">
                                    {kp.topicCluster.replace(/-/g, ' ')} · {kp.intent} ·{' '}
                                    {kp.monthlySearchVolume.toLocaleString('en-US')}/mo
                                  </p>
                                </div>

                                <div className="col-span-4 sm:col-span-2">
                                  <p className="tabular-nums text-[14px] font-semibold text-[#1D1D1F]">
                                    {kp.clientLlmVisibility.toFixed(1)}
                                  </p>
                                  <p className="text-[11px] text-[#86868B]">
                                    AI Score · {kp.clientSerpRank ? `#${kp.clientSerpRank}` : 'Unranked'}
                                  </p>
                                </div>

                                <div className="col-span-4 sm:col-span-2">
                                  <p className="truncate text-[13px] font-medium text-[#424245]">
                                    {kp.topCompetitor || '—'}
                                  </p>
                                  <p className="tabular-nums text-[11px] text-[#86868B]">
                                    Rival {kp.topCompetitorLlmVisibility.toFixed(1)}
                                  </p>
                                </div>

                                <div className="col-span-4 flex items-center justify-end gap-2.5 sm:col-span-3">
                                  <span
                                    className={`tabular-nums inline-flex items-center gap-0.5 text-[12px] font-semibold ${
                                      kp.visibilityGap >= 0
                                        ? 'text-[#1D7A34]'
                                        : 'text-[#C81E1E]'
                                    }`}
                                  >
                                    {kp.visibilityGap >= 0 ? (
                                      <ArrowUpRight className="h-3.5 w-3.5" />
                                    ) : (
                                      <ArrowDownRight className="h-3.5 w-3.5" />
                                    )}
                                    {kp.visibilityGap >= 0 ? '+' : ''}
                                    {kp.visibilityGap.toFixed(1)}
                                  </span>
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${pillClass}`}
                                  >
                                    {kp.swotCategory}
                                  </span>
                                  {isExpanded ? (
                                    <ChevronUp className="h-4 w-4 text-[#86868B]" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4 text-[#86868B]" />
                                  )}
                                </div>
                              </button>

                              {isExpanded && (
                                <div className="border-t border-black/[0.05] bg-[#FAFAFC] px-6 py-5">
                                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                    <div className="space-y-3">
                                      <div>
                                        <p className="text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
                                          Why it scored here
                                        </p>
                                        <p className="mt-1 text-[13px] leading-relaxed text-[#424245]">
                                          {kp.rationale}
                                        </p>
                                      </div>
                                      <div>
                                        <p className="text-[11px] font-semibold tracking-wide text-[#0071E3] uppercase">
                                          Recommended next step
                                        </p>
                                        <p className="mt-1 text-[13px] leading-relaxed text-[#1D1D1F]">
                                          {kp.recommendedAction}
                                        </p>
                                      </div>
                                    </div>

                                    <div>
                                      <p className="text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
                                        Competitor Comparison
                                      </p>
                                      <p className="tabular-nums mt-1 mb-3 text-[12px] text-[#6E6E73]">
                                        Organic clicks:{' '}
                                        <strong className="font-medium text-[#1D1D1F]">
                                          {kp.clientGscClicks.toLocaleString('en-US')}
                                        </strong>{' '}
                                        · Impressions:{' '}
                                        <strong className="font-medium text-[#1D1D1F]">
                                          {kp.clientGscImpressions.toLocaleString('en-US')}
                                        </strong>
                                      </p>
                                      <div className="space-y-2">
                                        {kp.competitorPositions.map((cp) => (
                                          <div
                                            key={cp.brand}
                                            className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2.5 text-[12px] ring-1 ring-black/[0.05]"
                                          >
                                            <span className="font-medium text-[#1D1D1F]">
                                              {cp.brand}
                                            </span>
                                            <span className="tabular-nums text-[#6E6E73]">
                                              AI {cp.llmVisibilityScore.toFixed(1)} · Cited{' '}
                                              {cp.citedCount}/{cp.probeCount} · Search{' '}
                                              {cp.serpRank ? `#${cp.serpRank}` : '—'}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {filteredKeywords.length === 0 && (
                          <div className="px-6 py-10 text-center text-[13px] text-[#86868B]">
                            No keywords match this filter.
                          </div>
                        )}
                      </div>
                    </section>

                    {/* Executive Notes */}
                    <section className="apple-card p-6">
                      <div className="mb-2 flex items-center justify-between">
                        <label
                          htmlFor="analyst-notes"
                          className="text-[14px] font-semibold text-[#1D1D1F]"
                        >
                          Notes
                        </label>
                        <span className="tabular-nums text-[12px] text-[#86868B]">
                          {auditNotes.length} / 2000
                        </span>
                      </div>
                      <textarea
                        id="analyst-notes"
                        rows={3}
                        maxLength={2000}
                        value={auditNotes}
                        onChange={(e) => setAuditNotes(e.target.value)}
                        placeholder="Add priorities, content ideas, or follow-up actions for this audit…"
                        className="apple-input p-3.5 text-[14px] leading-relaxed"
                      />
                    </section>
                  </>
                ) : (
                  <div className="apple-card flex h-80 items-center justify-center text-[14px] text-[#86868B]">
                    Configure your brand and keywords, then select Run Brand Audit.
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* SAVED AUDITS TAB */}
        {activeTab === 'audits' && (
          <div>
            <div className="mb-7">
              <h1 className="text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
                Saved Audits
              </h1>
              <p className="mt-1 text-[14px] text-[#6E6E73]">
                Reopen past brand authority snapshots, review notes, or export reports.
              </p>
            </div>

            {!user ? (
              <div className="apple-card p-12 text-center">
                <p className="mb-5 text-[15px] text-[#6E6E73]">
                  Sign in to view and save your audit history.
                </p>
                <button
                  type="button"
                  onClick={() => void handleSignInClick()}
                  className="apple-btn-primary px-6 py-2.5 text-[14px]"
                >
                  Sign in with Google
                </button>
              </div>
            ) : savedAudits.length === 0 ? (
              <div className="apple-card p-12 text-center text-[15px] text-[#86868B]">
                No saved audits yet. Run an audit in Overview and select Save Audit.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {savedAudits.map((audit) => {
                  const clientScore = audit.authorityScores.find((s) => s.isClient);
                  return (
                    <div
                      key={audit.id}
                      className="apple-card-interactive flex flex-col justify-between p-6"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h2 className="text-[17px] font-semibold text-[#1D1D1F]">
                              {audit.title}
                            </h2>
                            <p className="mt-1 text-[12px] text-[#86868B]">
                              {new Date(audit.generatedAt).toLocaleDateString(undefined, {
                                dateStyle: 'medium',
                              })}{' '}
                              · {audit.totalKeywords} keywords
                            </p>
                          </div>
                          {clientScore && (
                            <span className="tabular-nums rounded-full bg-[#0071E3]/10 px-3 py-1 text-[13px] font-semibold text-[#0071E3]">
                              {clientScore.authorityIndex.toFixed(1)}
                            </span>
                          )}
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2 text-[12px] font-medium">
                          <span className="rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-[#1D7A34]">
                            {audit.swotSummary.strength} Strengths
                          </span>
                          <span className="rounded-full bg-[#FF9F0A]/15 px-2.5 py-0.5 text-[#9A4E00]">
                            {audit.swotSummary.weakness} Weaknesses
                          </span>
                          <span className="rounded-full bg-[#0071E3]/10 px-2.5 py-0.5 text-[#005BB5]">
                            {audit.swotSummary.opportunity} Opportunities
                          </span>
                          <span className="rounded-full bg-[#FF3B30]/10 px-2.5 py-0.5 text-[#C81E1E]">
                            {audit.swotSummary.threat} Threats
                          </span>
                        </div>

                        {audit.notes && (
                          <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-[#6E6E73]">
                            {audit.notes}
                          </p>
                        )}
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-black/[0.06] pt-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenSavedAudit(audit)}
                            className="apple-btn-primary px-4 py-1.5 text-[13px]"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerFileDownload(
                                `${audit.clientBrand.toLowerCase().replace(/\s+/g, '-')}-audit.md`,
                                formatReportAsMarkdown(audit),
                                'text/markdown'
                              )
                            }
                            className="apple-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px]"
                          >
                            <Download className="h-3.5 w-3.5 text-[#6E6E73]" />
                            Export
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteAudit(audit.id)}
                          aria-label="Delete saved audit"
                          className="rounded-full p-2 text-[#86868B] transition hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* WORKSPACES TAB */}
        {activeTab === 'workspaces' && (
          <div>
            <div className="mb-7">
              <h1 className="text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
                Workspaces
              </h1>
              <p className="mt-1 text-[14px] text-[#6E6E73]">
                Saved brand profiles, competitor lists, and keyword sets ready to re-run anytime.
              </p>
            </div>

            {!user ? (
              <div className="apple-card p-12 text-center">
                <p className="mb-5 text-[15px] text-[#6E6E73]">
                  Sign in to save and reuse brand workspaces.
                </p>
                <button
                  type="button"
                  onClick={() => void handleSignInClick()}
                  className="apple-btn-primary px-6 py-2.5 text-[14px]"
                >
                  Sign in with Google
                </button>
              </div>
            ) : savedWorkspaces.length === 0 ? (
              <div className="apple-card p-12 text-center text-[15px] text-[#86868B]">
                No workspaces saved yet. Set up your brand in Overview and select Save Preset.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {savedWorkspaces.map((ws) => (
                  <div
                    key={ws.id}
                    className="apple-card-interactive flex flex-col justify-between p-6"
                  >
                    <div>
                      <h2 className="text-[17px] font-semibold text-[#1D1D1F]">{ws.name}</h2>
                      <p className="mt-1.5 text-[14px] text-[#424245]">
                        <strong className="font-semibold text-[#1D1D1F]">{ws.clientBrand}</strong>{' '}
                        vs {ws.competitors.join(', ')}
                      </p>
                      <p className="mt-1 text-[12px] text-[#86868B]">
                        {ws.keywords.length} keywords · {ws.engines.length} AI engines
                      </p>
                    </div>
                    <div className="mt-5 flex items-center justify-between border-t border-black/[0.06] pt-4">
                      <button
                        type="button"
                        onClick={() => handleLoadWorkspace(ws)}
                        className="apple-btn-primary px-4 py-1.5 text-[13px]"
                      >
                        Load &amp; Run
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteWorkspace(ws.id)}
                        aria-label="Delete workspace"
                        className="rounded-full p-2 text-[#86868B] transition hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
