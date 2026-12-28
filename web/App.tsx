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
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FileText,
  FolderKanban,
  History,
  LogIn,
  LogOut,
  Play,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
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

const SWOT_META: Record<
  SwotCategory,
  {
    label: string;
    badge: string;
    card: string;
    icon: typeof TrendingUp;
  }
> = {
  strength: {
    label: 'Strengths',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    card: 'border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10',
    icon: TrendingUp,
  },
  weakness: {
    label: 'Weaknesses',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    card: 'border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10',
    icon: AlertTriangle,
  },
  opportunity: {
    label: 'Opportunities',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    card: 'border-sky-500/30 bg-sky-500/5 hover:bg-sky-500/10',
    icon: Sparkles,
  },
  threat: {
    label: 'Threats',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    card: 'border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/10',
    icon: ShieldAlert,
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

  // Audit configuration state
  const [workspaceName, setWorkspaceName] = useState('VectraDB Q4 Competitive GEO');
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

  // Persisted cloud collections (populated strictly inside onAuthStateChanged)
  const [savedAudits, setSavedAudits] = useState<AuditRunDoc[]>([]);
  const [savedWorkspaces, setSavedWorkspaces] = useState<AuditWorkspaceDoc[]>([]);

  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Subscribe to Auth & owner-scoped Firestore collections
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

  // Run an initial preview audit on first load so visitors get an immediate interactive view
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
        setStatusMessage('Audit notes updated.');
      } else {
        const created = await addDoc(collection(db, 'audits'), docPayload);
        setActiveAuditId(created.id);
        setStatusMessage('Audit saved to your workspace history.');
      }
    } catch (err: unknown) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'audits');
      } catch (formatted) {
        setErrorMessage(
          formatted instanceof Error ? formatted.message : 'Unable to save audit.'
        );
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
      const trimmedName = (workspaceName.trim() || `${clientBrand} Audit Workspace`).slice(0, 120);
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
      if (activeAuditId === auditId) {
        setActiveAuditId(null);
      }
      setStatusMessage('Saved audit removed.');
    } catch (err: unknown) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `audits/${auditId}`);
      } catch (formatted) {
        setErrorMessage(
          formatted instanceof Error ? formatted.message : 'Unable to delete audit.'
        );
      }
    }
  };

  const handleDeleteWorkspace = async (workspaceId: string) => {
    setErrorMessage(null);
    try {
      await deleteDoc(doc(db, 'workspaces', workspaceId));
      if (activeWorkspaceId === workspaceId) {
        setActiveWorkspaceId(null);
      }
      setStatusMessage('Saved workspace removed.');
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
    setStatusMessage(`Loaded workspace "${ws.name}".`);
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
    setStatusMessage(`Viewing saved audit "${audit.title}".`);
  };

  const handleAddKeyword = () => {
    const cleaned = newKeyword.trim().replace(/\s+/g, ' ');
    if (!cleaned) return;
    if (keywords.some((k) => k.keyword.toLowerCase() === cleaned.toLowerCase())) {
      setErrorMessage(`Keyword "${cleaned}" is already in the list.`);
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
      setErrorMessage('No valid keywords found in CSV. Ensure a "keyword" column is present.');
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
    setStatusMessage(`Added ${extracted.length} extracted keyword(s) to your audit list.`);
  };

  const handleReplaceWithExtractedKeywords = (
    extracted: KeywordInput[],
    detectedBrand?: string | null
  ) => {
    if (!extracted.length) return;
    const nextBrand =
      detectedBrand && !clientBrand.trim() ? detectedBrand : clientBrand;
    if (detectedBrand && !clientBrand.trim()) {
      setClientBrand(detectedBrand);
    }
    const trimmed = extracted.slice(0, 100);
    setKeywords(trimmed);
    setStatusMessage(`Loaded ${trimmed.length} extracted keywords and ran GEO audit.`);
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400 ring-1 ring-indigo-500/40">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">
                GEO Audit Studio
              </h1>
              <p className="text-xs text-slate-400">
                Generative Engine Optimization &amp; Brand Authority Intelligence
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/80 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('studio')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'studio'
                  ? 'bg-indigo-500 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Audit Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audits')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'audits'
                  ? 'bg-indigo-500 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Saved Audits
              {savedAudits.length > 0 && (
                <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200">
                  {savedAudits.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('workspaces')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'workspaces'
                  ? 'bg-indigo-500 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FolderKanban className="h-3.5 w-3.5" />
              Workspaces
              {savedWorkspaces.length > 0 && (
                <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200">
                  {savedWorkspaces.length}
                </span>
              )}
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            {authReady && user ? (
              <div className="flex items-center gap-2.5">
                <div className="hidden text-right sm:block">
                  <p className="text-xs font-medium text-slate-200">
                    {user.displayName || 'Signed In'}
                  </p>
                  <p className="text-[11px] text-slate-400">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignInClick()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Notifications & Embedded Sign-In Fallback */}
        {(needsExternalSignIn || isEmbeddedPreview()) && !user && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-xs text-indigo-200">
            <span>
              To sign in and save audits across sessions, open this workspace in a full browser tab.
            </span>
            <a
              href={getStandaloneUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 font-semibold text-white transition hover:bg-indigo-400"
            >
              Open in Browser to Sign In
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <span className="break-all">{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="shrink-0 font-semibold text-rose-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {statusMessage && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            <span className="flex items-center gap-2">
              <BookmarkCheck className="h-4 w-4 text-emerald-400" />
              {statusMessage}
            </span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-emerald-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* STUDIO TAB */}
        {activeTab === 'studio' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Configuration Panel */}
            <aside className="space-y-5 lg:col-span-4">
              <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">Audit Configuration</h2>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveWorkspace()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:text-white disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {activeWorkspaceId ? 'Update Preset' : 'Save Preset'}
                  </button>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      Workspace Name
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      Client Brand
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={clientBrand}
                      onChange={(e) => setClientBrand(e.target.value)}
                      placeholder="e.g. VectraDB"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      Competitors (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={competitorsText}
                      onChange={(e) => setCompetitorsText(e.target.value)}
                      placeholder="Pinecone, Weaviate, Qdrant"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-400">
                      Generative Engines to Probe
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {ALL_ENGINES.map((engine) => {
                        const active = selectedEngines.includes(engine.id);
                        return (
                          <button
                            key={engine.id}
                            type="button"
                            onClick={() => toggleEngine(engine.id)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                              active
                                ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                                : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                            }`}
                          >
                            {engine.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-400">
                        Strong ≥
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={95}
                        value={strongThreshold}
                        onChange={(e) => setStrongThreshold(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-400">
                        Weak &lt;
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={85}
                        value={weakThreshold}
                        onChange={(e) => setWeakThreshold(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-400">
                        Run Seed
                      </label>
                      <input
                        type="number"
                        value={seed}
                        onChange={(e) => setSeed(Number(e.target.value) || 0)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Website & Client Asset Keyword Extractor */}
              <KeywordExtractorPanel
                clientBrand={clientBrand}
                onUseDetectedBrand={(brand) => {
                  setClientBrand(brand);
                  setStatusMessage(`Client brand set to "${brand}".`);
                }}
                onAppendKeywords={handleAppendExtractedKeywords}
                onReplaceAndRun={handleReplaceWithExtractedKeywords}
              />

              {/* Keyword Dataset Manager */}
              <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-white">
                    Keywords ({keywords.length})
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
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-indigo-500/60 hover:text-white"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Import CSV
                    </button>
                  </div>
                </div>

                {/* Add keyword mini-form */}
                <div className="mb-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <input
                    type="text"
                    value={newKeyword}
                    onChange={(e) => setNewKeyword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddKeyword();
                    }}
                    placeholder="Add target keyword or topic..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-indigo-500"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    <select
                      value={newIntent}
                      onChange={(e) => setNewIntent(e.target.value as SearchIntent)}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] text-slate-200 outline-none"
                    >
                      <option value="commercial">commercial</option>
                      <option value="informational">informational</option>
                      <option value="transactional">transactional</option>
                      <option value="navigational">navigational</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={newVolume}
                      onChange={(e) => setNewVolume(e.target.value)}
                      placeholder="Volume"
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-[11px] text-white outline-none"
                    />
                    <input
                      type="text"
                      value={newCluster}
                      onChange={(e) => setNewCluster(e.target.value)}
                      placeholder="Cluster"
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] text-white outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddKeyword}
                    className="flex w-full items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Keyword
                  </button>
                </div>

                <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                  {keywords.map((kw, index) => (
                    <div
                      key={`${kw.keyword}-${index}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-200">{kw.keyword}</p>
                        <p className="text-[11px] text-slate-500">
                          {kw.intent} · {kw.topicCluster} ·{' '}
                          {kw.monthlySearchVolume.toLocaleString('en-US')}/mo
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setKeywords((prev) => prev.filter((_, idx) => idx !== index))
                        }
                        aria-label={`Remove ${kw.keyword}`}
                        className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    disabled={isRunning || keywords.length === 0}
                    onClick={() => void runAudit()}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-400 disabled:opacity-50"
                  >
                    <Play className="h-4 w-4" />
                    {isRunning ? 'Running Audit...' : 'Run GEO Audit'}
                  </button>
                </div>
              </section>
            </aside>

            {/* Right Results Canvas */}
            <div className="space-y-6 lg:col-span-8">
              {report ? (
                <>
                  {/* Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 px-5 py-3.5">
                    <div>
                      <h2 className="text-base font-semibold text-white">
                        {report.clientBrand} — Competitive GEO Report
                      </h2>
                      <p className="text-xs text-slate-400">
                        {report.totalKeywords} keywords · {report.enginesProbed.length} engines ·
                        Seed #{report.seed}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyMarkdown()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
                      >
                        {copiedMd ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy MD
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        .md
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
                      >
                        <FileJson className="h-3.5 w-3.5" />
                        .json
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveAudit()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {activeAuditId ? 'Save Notes' : 'Save Audit'}
                      </button>
                    </div>
                  </div>

                  {/* Executive Insights */}
                  {report.keyInsights.length > 0 && (
                    <section className="rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-5">
                      <h3 className="mb-2.5 text-xs font-semibold tracking-wider text-indigo-300 uppercase">
                        Executive Insights
                      </h3>
                      <ul className="space-y-1.5 text-sm text-slate-200">
                        {report.keyInsights.map((insight, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                            <span>{insight}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {/* SWOT Quadrant Summary Cards */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {(['strength', 'weakness', 'opportunity', 'threat'] as SwotCategory[]).map(
                      (cat) => {
                        const meta = SWOT_META[cat];
                        const Icon = meta.icon;
                        const count = report.swotSummary[cat] ?? 0;
                        const share =
                          report.totalKeywords > 0
                            ? ((count / report.totalKeywords) * 100).toFixed(0)
                            : '0';
                        const isSelected = swotFilter === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setSwotFilter(isSelected ? 'all' : cat)}
                            className={`rounded-2xl border p-4 text-left transition ${meta.card} ${
                              isSelected ? 'ring-2 ring-indigo-400' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium text-slate-300">
                                {meta.label}
                              </span>
                              <Icon className="h-4 w-4 text-slate-300" />
                            </div>
                            <div className="mt-2 flex items-baseline gap-2">
                              <span className="font-mono text-2xl font-bold text-white">
                                {count}
                              </span>
                              <span className="text-xs text-slate-400">{share}%</span>
                            </div>
                          </button>
                        );
                      }
                    )}
                  </div>

                  {/* Brand Authority Leaderboard */}
                  <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
                    <div className="border-b border-slate-800 px-5 py-3.5">
                      <h3 className="text-sm font-semibold text-white">
                        Brand Authority Leaderboard
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-800 bg-slate-950/60 text-[11px] text-slate-400 uppercase">
                          <tr>
                            <th className="px-4 py-3">#</th>
                            <th className="px-4 py-3">Brand</th>
                            <th className="px-4 py-3">Authority Index</th>
                            <th className="px-4 py-3 text-right">Citation</th>
                            <th className="px-4 py-3 text-right">Mention</th>
                            <th className="px-4 py-3 text-right">Sentiment</th>
                            <th className="px-4 py-3 text-right">SERP Vis.</th>
                            <th className="px-4 py-3 text-right">AIO Cite</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {report.authorityScores.map((score, idx) => (
                            <tr
                              key={score.brand}
                              className={score.isClient ? 'bg-indigo-500/10' : ''}
                            >
                              <td className="px-4 py-3 font-mono text-slate-400">{idx + 1}</td>
                              <td className="px-4 py-3 font-medium text-white">
                                {score.brand}
                                {score.isClient && (
                                  <span className="ml-2 rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                                    Client
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2.5">
                                  <span className="w-10 font-mono font-semibold text-white">
                                    {score.authorityIndex.toFixed(1)}
                                  </span>
                                  <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-800">
                                    <div
                                      className={`h-full rounded-full ${
                                        score.isClient ? 'bg-indigo-400' : 'bg-slate-400'
                                      }`}
                                      style={{ width: `${Math.min(100, score.authorityIndex)}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-slate-300">
                                {(score.citationRate * 100).toFixed(1)}%
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-slate-300">
                                {(score.mentionRate * 100).toFixed(1)}%
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-slate-300">
                                {score.avgSentimentScore >= 0 ? '+' : ''}
                                {score.avgSentimentScore.toFixed(2)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-slate-300">
                                {score.serpVisibilityScore.toFixed(1)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-slate-300">
                                {(score.aiOverviewCitationRate * 100).toFixed(1)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Comparative Keyword Positioning Matrix */}
                  <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          Comparative Keyword Positioning Matrix
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Click any row to inspect rationale, rival breakdown, and GEO action plan
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="relative">
                          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Filter keywords..."
                            className="rounded-lg border border-slate-700 bg-slate-950 py-1.5 pr-3 pl-8 text-xs text-white outline-none focus:border-indigo-500"
                          />
                        </div>
                        {swotFilter !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setSwotFilter('all')}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
                          >
                            Clear filter
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="divide-y divide-slate-800/70">
                      {filteredKeywords.map((kp) => {
                        const isExpanded = expandedKeyword === kp.keyword;
                        const badgeClass = SWOT_META[kp.swotCategory].badge;
                        return (
                          <div key={kp.keyword} className="transition hover:bg-slate-800/30">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedKeyword(isExpanded ? null : kp.keyword)
                              }
                              className="grid w-full grid-cols-12 items-center gap-2 px-5 py-3.5 text-left text-xs"
                            >
                              <div className="col-span-12 sm:col-span-4">
                                <p className="font-medium text-white">{kp.keyword}</p>
                                <p className="text-[11px] text-slate-500">
                                  {kp.topicCluster} · {kp.intent} ·{' '}
                                  {kp.monthlySearchVolume.toLocaleString('en-US')}/mo
                                </p>
                              </div>
                              <div className="col-span-3 font-mono text-slate-300 sm:col-span-1">
                                {kp.clientSerpRank ? `#${kp.clientSerpRank}` : '—'}
                              </div>
                              <div className="col-span-3 font-mono font-semibold text-white sm:col-span-2">
                                {kp.clientLlmVisibility.toFixed(1)}
                                <span className="ml-1 text-[10px] font-normal text-slate-500">
                                  GEO
                                </span>
                              </div>
                              <div className="col-span-6 truncate text-slate-300 sm:col-span-2">
                                {kp.topCompetitor || '—'}{' '}
                                <span className="font-mono text-slate-400">
                                  ({kp.topCompetitorLlmVisibility.toFixed(1)})
                                </span>
                              </div>
                              <div className="col-span-4 flex items-center gap-1 font-mono sm:col-span-1">
                                {kp.visibilityGap >= 0 ? (
                                  <ArrowUpRight className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <ArrowDownRight className="h-3.5 w-3.5 text-rose-400" />
                                )}
                                <span
                                  className={
                                    kp.visibilityGap >= 0 ? 'text-emerald-300' : 'text-rose-300'
                                  }
                                >
                                  {kp.visibilityGap >= 0 ? '+' : ''}
                                  {kp.visibilityGap.toFixed(1)}
                                </span>
                              </div>
                              <div className="col-span-8 flex items-center justify-end gap-2 sm:col-span-2">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${badgeClass}`}
                                >
                                  {kp.swotCategory}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4 text-slate-400" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 text-slate-400" />
                                )}
                              </div>
                            </button>

                            {isExpanded && (
                              <div className="border-t border-slate-800/70 bg-slate-950/60 px-5 py-4 text-xs">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                  <div className="space-y-2">
                                    <p className="font-semibold text-slate-300">
                                      Diagnostic Rationale
                                    </p>
                                    <p className="leading-relaxed text-slate-400">{kp.rationale}</p>
                                    <p className="pt-1 font-semibold text-indigo-300">
                                      Recommended GEO Action
                                    </p>
                                    <p className="leading-relaxed text-slate-300">
                                      {kp.recommendedAction}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="mb-2 font-semibold text-slate-300">
                                      Competitor Breakdown &amp; Search Telemetry
                                    </p>
                                    <p className="mb-2 text-[11px] text-slate-400">
                                      Client Search Clicks:{' '}
                                      <span className="font-mono text-slate-200">
                                        {kp.clientGscClicks.toLocaleString('en-US')}
                                      </span>{' '}
                                      · Impressions:{' '}
                                      <span className="font-mono text-slate-200">
                                        {kp.clientGscImpressions.toLocaleString('en-US')}
                                      </span>
                                    </p>
                                    <div className="space-y-1.5">
                                      {kp.competitorPositions.map((cp) => (
                                        <div
                                          key={cp.brand}
                                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5"
                                        >
                                          <span className="font-medium text-slate-200">
                                            {cp.brand}
                                          </span>
                                          <span className="font-mono text-[11px] text-slate-400">
                                            GEO {cp.llmVisibilityScore.toFixed(1)} · Cited{' '}
                                            {cp.citedCount}/{cp.probeCount} · SERP{' '}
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
                        <div className="px-5 py-8 text-center text-xs text-slate-400">
                          No keywords match the current filter.
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Analyst Notes */}
                  <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                    <div className="mb-2 flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-300">
                        Analyst Notes (saved with this audit)
                      </label>
                      <span className="text-[11px] text-slate-500">
                        {auditNotes.length}/2000
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={auditNotes}
                      onChange={(e) => setAuditNotes(e.target.value)}
                      placeholder="Capture priority experiments, citation targets, or next-sprint owners..."
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-white outline-none focus:border-indigo-500"
                    />
                  </section>
                </>
              ) : (
                <div className="flex h-80 items-center justify-center rounded-2xl border border-dashed border-slate-800 text-sm text-slate-400">
                  Configure your client brand and keywords, then click Run GEO Audit.
                </div>
              )}
            </div>
          </div>
        )}

        {/* SAVED AUDITS TAB */}
        {activeTab === 'audits' && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">Saved Audit History</h2>
                <p className="text-xs text-slate-400">
                  Reopen historical GEO snapshots, export reports, or track changes over time.
                </p>
              </div>
            </div>

            {!user ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-8 text-center">
                <p className="mb-4 text-sm text-slate-300">
                  Sign in with Google to access and persist your audit history online.
                </p>
                <button
                  type="button"
                  onClick={() => void handleSignInClick()}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-slate-200"
                >
                  <LogIn className="h-4 w-4" />
                  Sign in with Google
                </button>
              </div>
            ) : savedAudits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
                No saved audits yet. Run an audit in Audit Studio and click Save Audit.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {savedAudits.map((audit) => {
                  const clientScore = audit.authorityScores.find((s) => s.isClient);
                  return (
                    <div
                      key={audit.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-white">{audit.title}</h3>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {new Date(audit.generatedAt).toLocaleString()} ·{' '}
                              {audit.totalKeywords} keywords
                            </p>
                          </div>
                          {clientScore && (
                            <span className="rounded-lg bg-indigo-500/20 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-300">
                              {clientScore.authorityIndex.toFixed(1)}/100
                            </span>
                          )}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                          <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                            S: {audit.swotSummary.strength}
                          </span>
                          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-300">
                            W: {audit.swotSummary.weakness}
                          </span>
                          <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">
                            O: {audit.swotSummary.opportunity}
                          </span>
                          <span className="rounded bg-rose-500/15 px-2 py-0.5 text-rose-300">
                            T: {audit.swotSummary.threat}
                          </span>
                        </div>
                        {audit.notes && (
                          <p className="mt-2.5 line-clamp-2 text-xs text-slate-400">
                            {audit.notes}
                          </p>
                        )}
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenSavedAudit(audit)}
                            className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400"
                          >
                            Open Report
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
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
                          >
                            <Download className="h-3.5 w-3.5" />
                            MD
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteAudit(audit.id)}
                          aria-label="Delete saved audit"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* SAVED WORKSPACES TAB */}
        {activeTab === 'workspaces' && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-white">Saved Brand Workspaces</h2>
              <p className="text-xs text-slate-400">
                Reusable client + competitor sets, keyword lists, and SWOT thresholds.
              </p>
            </div>

            {!user ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-8 text-center">
                <p className="mb-4 text-sm text-slate-300">
                  Sign in with Google to save and manage reusable brand workspaces.
                </p>
                <button
                  type="button"
                  onClick={() => void handleSignInClick()}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-slate-200"
                >
                  <LogIn className="h-4 w-4" />
                  Sign in with Google
                </button>
              </div>
            ) : savedWorkspaces.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
                No saved workspaces yet. Configure a client and keyword list in Audit Studio and
                click Save Preset.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {savedWorkspaces.map((ws) => (
                  <div
                    key={ws.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-white">{ws.name}</h3>
                      <p className="mt-1 text-xs text-slate-300">
                        <span className="font-medium text-indigo-300">{ws.clientBrand}</span> vs{' '}
                        {ws.competitors.join(', ')}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {ws.keywords.length} keywords · Engines: {ws.engines.join(', ')} ·
                        Thresholds: {ws.weakThreshold}/{ws.strongThreshold}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
                      <button
                        type="button"
                        onClick={() => handleLoadWorkspace(ws)}
                        className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400"
                      >
                        Load &amp; Run
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteWorkspace(ws.id)}
                        aria-label="Delete workspace"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
