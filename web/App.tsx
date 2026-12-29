import { useEffect, useMemo, useState } from 'react';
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
  Globe,
  RotateCcw,
  Search,
  Trash2,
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
import { TRANSLATIONS, UI_LANGUAGES, type UiLanguage } from './i18n';
import { localizeConsultantInsights, localizeConsultantSwot } from './localizeReport';
import { SeoIntelligencePanel } from './SeoIntelligencePanel';
import { ClientCrmMasterSuite } from './ClientCrmMasterSuite';
import { TransitionScreen, type TransitionStageConfig } from './TransitionScreen';
import {
  Step1Client,
  Step2Competitors,
  Step3Business,
  Step4ValidateKeywords,
  WizardStepper,
  type WizardStep,
} from './WizardSteps';
import type {
  AuditReportData,
  AuditRunDoc,
  AuditWorkspaceDoc,
  AuditedKeyword,
  BusinessContext,
  CompetitorProfile,
  HighLevelAuditResponse,
  KeywordInput,
  LLMEngine,
  SearchIntent,
  SeoEnrichmentResponse,
  SwotCategory,
  UploadedAsset,
} from './types';

const SWOT_STYLE: Record<
  SwotCategory,
  {
    dot: string;
    pill: string;
    activeRing: string;
  }
> = {
  strength: {
    dot: 'bg-[#34C759]',
    pill: 'bg-[#34C759]/[0.12] text-[#1D7A34]',
    activeRing: 'ring-2 ring-[#34C759]/60 bg-white',
  },
  weakness: {
    dot: 'bg-[#FF9F0A]',
    pill: 'bg-[#FF9F0A]/[0.15] text-[#9A4E00]',
    activeRing: 'ring-2 ring-[#FF9F0A]/60 bg-white',
  },
  opportunity: {
    dot: 'bg-[#0071E3]',
    pill: 'bg-[#0071E3]/[0.11] text-[#005BB5]',
    activeRing: 'ring-2 ring-[#0071E3]/60 bg-white',
  },
  threat: {
    dot: 'bg-[#FF3B30]',
    pill: 'bg-[#FF3B30]/[0.11] text-[#C81E1E]',
    activeRing: 'ring-2 ring-[#FF3B30]/60 bg-white',
  },
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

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

type ActiveTab = 'wizard' | 'audits' | 'workspaces' | 'crm';

export default function App() {
  const [uiLang, setUiLang] = useState<UiLanguage>('en');
  const t = TRANSLATIONS[uiLang];

  const [activeTab, setActiveTab] = useState<ActiveTab>('wizard');
  const [step, setStep] = useState<WizardStep>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<WizardStep>(1);
  const [transitionStage, setTransitionStage] = useState<TransitionStageConfig | null>(null);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [needsExternalSignIn, setNeedsExternalSignIn] = useState(false);

  // Step 1: Client & Assets
  const [clientBrand, setClientBrand] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [extraLinksText, setExtraLinksText] = useState('');
  const [geo, setGeo] = useState('CO');
  const [language, setLanguage] = useState('es');
  const [maxPages, setMaxPages] = useState(15);
  const [assets, setAssets] = useState<UploadedAsset[]>([]);
  const [pastedText, setPastedText] = useState('');

  // Step 2: Competitors
  const [competitors, setCompetitors] = useState<CompetitorProfile[]>([]);

  // Step 3: Business Context & Engines
  const [businessContext, setBusinessContext] = useState<BusinessContext>({
    productsServices: '',
    targetAudience: '',
    geography: 'Bogotá, Colombia',
    differentiators: '',
    primaryGoal: TRANSLATIONS.en.step3.goals[0],
  });
  const [selectedEngines, setSelectedEngines] = useState<LLMEngine[]>([
    'chatgpt',
    'perplexity',
    'gemini',
    'claude',
  ]);

  // Step 4: High-level Keyword Audit & Validation
  const [highLevelAudit, setHighLevelAudit] = useState<HighLevelAuditResponse | null>(null);
  const [candidates, setCandidates] = useState<AuditedKeyword[]>([]);
  const [selectedKeywords, setSelectedKeywords] = useState<Set<string>>(new Set());

  // Step 5: Final Report & Open SEO/Trends Intelligence
  const [report, setReport] = useState<AuditReportData | null>(null);
  const [seoData, setSeoData] = useState<SeoEnrichmentResponse | null>(null);
  const [activeAuditId, setActiveAuditId] = useState<string | null>(null);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [auditNotes, setAuditNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Report filter state
  const [swotFilter, setSwotFilter] = useState<SwotCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedKeyword, setExpandedKeyword] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Persisted Firestore collections
  const [savedAudits, setSavedAudits] = useState<AuditRunDoc[]>([]);
  const [savedWorkspaces, setSavedWorkspaces] = useState<AuditWorkspaceDoc[]>([]);

  const handleUiLanguageChange = (nextLang: UiLanguage) => {
    const prevGoals = TRANSLATIONS[uiLang].step3.goals as readonly string[];
    const nextGoals = TRANSLATIONS[nextLang].step3.goals;
    const goalIdx = prevGoals.indexOf(businessContext.primaryGoal);
    if (goalIdx >= 0) {
      setBusinessContext((prev) => ({ ...prev, primaryGoal: nextGoals[goalIdx] }));
    }
    setUiLang(nextLang);
    setLanguage(nextLang);
  };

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

  const advanceStep = (next: WizardStep) => {
    setStep(next);
    setMaxReachedStep((prev) => (next > prev ? next : prev));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoadSample = () => {
    setClientBrand('Nidho');
    setWebsiteUrl('https://nidhoplayground.com');
    setGeo('CO');
    setLanguage('es');
    setMaxPages(15);
    setCompetitors([
      {
        name: 'Compensar',
        url: '',
        verified: false,
        title: 'Compensar',
        description: '',
        keyLinks: [],
        wikidataQid: null,
        wikidataUrl: null,
      },
      {
        name: 'Divercity',
        url: '',
        verified: false,
        title: 'Divercity',
        description: '',
        keyLinks: [],
        wikidataQid: null,
        wikidataUrl: null,
      },
      {
        name: 'Mundo Aventura',
        url: '',
        verified: false,
        title: 'Mundo Aventura',
        description: '',
        keyLinks: [],
        wikidataQid: null,
        wikidataUrl: null,
      },
    ]);
    setBusinessContext({
      productsServices:
        'fiestas infantiles, playground por horas, cafetería familiar, talleres para niños',
      targetAudience: 'Familias con niños pequeños en Bogotá',
      geography: 'Bogotá, Colombia',
      differentiators:
        'Espacios seguros diseñados para crianza respetuosa y salones privados de cumpleaños',
      primaryGoal: t.step3.goals[0],
    });
    setStatusMessage(t.messages.sampleLoaded);
  };

  /* ---- Step 2 Transition: Discover Competitor Websites ---- */
  const handleDiscoverCompetitors = async (list: { name: string; url: string }[]) => {
    setErrorMessage(null);
    setTransitionStage({
      title: t.transitions.competitors.title,
      subtitle: t.transitions.competitors.subtitle,
      milestones: [...t.transitions.competitors.milestones],
    });
    try {
      const [response] = await Promise.all([
        fetch('/api/competitors/discover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ competitors: list, geo, language }),
        }),
        sleep(2200),
      ]);
      const payload = (await response.json()) as {
        competitors?: CompetitorProfile[];
        error?: string;
      };
      if (!response.ok || !payload.competitors) {
        throw new Error(payload.error || 'Could not resolve competitor websites.');
      }
      setCompetitors(payload.competitors);
      const verifiedCount = payload.competitors.filter((c) => c.verified).length;
      setStatusMessage(t.messages.verifiedCompetitors(verifiedCount, payload.competitors.length));
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Competitor discovery failed.');
    } finally {
      setTransitionStage(null);
    }
  };

  /* ---- Step 3 -> Step 4 Transition: High-Level Keyword Audit ---- */
  const handleRunHighLevelAudit = async () => {
    setErrorMessage(null);
    setTransitionStage({
      title: t.transitions.highLevelAudit.title,
      subtitle: t.transitions.highLevelAudit.subtitle(clientBrand),
      milestones: [...t.transitions.highLevelAudit.milestones],
    });
    try {
      const [response] = await Promise.all([
        fetch('/api/keywords/high-level-audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientBrand: clientBrand.trim(),
            websiteUrl: websiteUrl.trim(),
            crawlInternalPages: true,
            maxPages,
            assets: assets.map((a) => ({ name: a.name, content: a.content })),
            pastedText: [pastedText.trim(), extraLinksText.trim()].filter(Boolean).join('\n'),
            competitors: competitors.map((c) => ({ name: c.name, url: c.url })),
            businessContext,
            geo,
            language,
            maxKeywords: 24,
          }),
        }),
        sleep(2600),
      ]);
      const payload = (await response.json()) as HighLevelAuditResponse & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || 'High-level keyword audit failed.');
      }
      setHighLevelAudit(payload);
      setCandidates(payload.keywords);
      const recommended = new Set(
        payload.keywords.filter((k) => k.recommendedKeep).map((k) => k.keyword)
      );
      if (recommended.size === 0 && payload.keywords.length > 0) {
        payload.keywords.slice(0, 6).forEach((k) => recommended.add(k.keyword));
      }
      setSelectedKeywords(recommended);
      advanceStep(4);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'High-level keyword audit failed.');
    } finally {
      setTransitionStage(null);
    }
  };

  /* ---- Step 4 -> Step 5 Transition: Final Comparative Report + Open SEO & Trends ---- */
  const handleGenerateFinalReport = async () => {
    const approvedKeywords: KeywordInput[] = candidates
      .filter((c) => selectedKeywords.has(c.keyword))
      .map(({ keyword, intent, monthlySearchVolume, topicCluster }) => ({
        keyword,
        intent,
        monthlySearchVolume,
        topicCluster,
      }));

    if (!approvedKeywords.length) {
      setErrorMessage(t.messages.selectKeywordError);
      return;
    }

    setErrorMessage(null);
    setTransitionStage({
      title: t.transitions.finalReport.title,
      subtitle: t.transitions.finalReport.subtitle,
      milestones: [...t.transitions.finalReport.milestones],
    });

    try {
      const compNames = competitors.map((c) => c.name);
      const [auditRes, seoRes] = await Promise.all([
        fetch('/api/audits/compute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientBrand: clientBrand.trim(),
            competitors: compNames,
            engines: selectedEngines,
            keywords: approvedKeywords,
            strongThreshold: 60,
            weakThreshold: 35,
            seed: 42,
          }),
        }),
        fetch('/api/seo/enrich', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientBrand: clientBrand.trim(),
            clientUrl: websiteUrl.trim(),
            competitors: competitors.map((c) => ({ name: c.name, url: c.url })),
            keywords: approvedKeywords.map((k) => k.keyword),
            geo,
            language,
          }),
        }),
        sleep(2800),
      ]);

      const auditPayload = (await auditRes.json()) as AuditReportData & { error?: string };
      if (!auditRes.ok) {
        throw new Error(auditPayload.error || 'Failed to compute Brand Authority report.');
      }

      let seoPayload: SeoEnrichmentResponse | null = null;
      if (seoRes.ok) {
        seoPayload = (await seoRes.json()) as SeoEnrichmentResponse;
      }

      setReport(auditPayload);
      setSeoData(seoPayload);
      setActiveAuditId(null);
      setSwotFilter('all');
      setExpandedKeyword(null);
      const contextNote = [
        businessContext.primaryGoal ? `${businessContext.primaryGoal}` : '',
        businessContext.geography ? `${businessContext.geography}` : '',
        businessContext.productsServices ? `${businessContext.productsServices}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      setAuditNotes(contextNote);
      advanceStep(5);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to generate report.');
    } finally {
      setTransitionStage(null);
    }
  };

  const handleImportCsvOnStep4 = async (file: File) => {
    const text = await file.text();
    const parsed = parseCsvKeywords(text);
    if (!parsed.length) {
      setErrorMessage('No valid keywords found in CSV. Ensure a "keyword" header is present.');
      return;
    }
    const existing = new Set(candidates.map((c) => c.keyword.toLowerCase()));
    const additions: AuditedKeyword[] = parsed
      .filter((item) => !existing.has(item.keyword.toLowerCase()))
      .map((item) => ({
        ...item,
        relevanceScore: 90,
        occurrences: 1,
        sources: [`csv:${file.name}`],
        sampleContext: file.name,
        sourceType: 'client_asset',
        validationCategory: 'core_service',
        recommendedKeep: true,
        validationReason: t.step4.tabs.core_service.helper,
      }));
    setCandidates((prev) => [...additions, ...prev]);
    setSelectedKeywords((prev) => new Set([...prev, ...additions.map((a) => a.keyword)]));
    setStatusMessage(t.messages.importedCsv(additions.length, file.name));
  };

  const toggleEngine = (engine: LLMEngine) => {
    setSelectedEngines((prev) => {
      if (prev.includes(engine)) {
        return prev.length > 1 ? prev.filter((e) => e !== engine) : prev;
      }
      return [...prev, engine];
    });
  };

  const ensureAuthenticatedUser = async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    const outcome = await signInWithGoogle();
    if (outcome.needsExternalBrowser) setNeedsExternalSignIn(true);
    if (outcome.errorMessage) setErrorMessage(outcome.errorMessage);
    return outcome.user;
  };

  const handleSignInClick = async () => {
    setErrorMessage(null);
    const outcome = await signInWithGoogle();
    if (outcome.needsExternalBrowser) setNeedsExternalSignIn(true);
    if (outcome.errorMessage) setErrorMessage(outcome.errorMessage);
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
        setStatusMessage(t.messages.notesSaved);
      } else {
        const created = await addDoc(collection(db, 'audits'), docPayload);
        setActiveAuditId(created.id);
        setStatusMessage(t.messages.auditSaved);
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
    const approvedKeywords: KeywordInput[] =
      report?.keywordPositions.map((kp) => ({
        keyword: kp.keyword,
        intent: kp.intent,
        monthlySearchVolume: kp.monthlySearchVolume,
        topicCluster: kp.topicCluster,
      })) ??
      candidates
        .filter((c) => selectedKeywords.has(c.keyword))
        .map(({ keyword, intent, monthlySearchVolume, topicCluster }) => ({
          keyword,
          intent,
          monthlySearchVolume,
          topicCluster,
        }));

    if (!approvedKeywords.length) {
      setErrorMessage(t.messages.selectKeywordError);
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setIsSaving(true);
    try {
      const signedIn = await ensureAuthenticatedUser();
      if (!signedIn) return;

      const now = new Date().toISOString();
      const name = `${clientBrand.trim() || 'Client'} Brand Workspace`.slice(0, 120);
      const payload = {
        ownerId: signedIn.uid,
        name,
        clientBrand: clientBrand.trim().slice(0, 100),
        competitors: competitors.map((c) => c.name).slice(0, 10),
        engines: selectedEngines,
        strongThreshold: 60,
        weakThreshold: 35,
        keywords: approvedKeywords.slice(0, 100),
        createdAt: now,
        updatedAt: now,
      };

      const created = await addDoc(collection(db, 'workspaces'), payload);
      setActiveWorkspaceId(created.id);
      setStatusMessage(t.messages.workspaceSaved(name));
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
      setStatusMessage(t.messages.auditDeleted);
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
      setStatusMessage(t.messages.workspaceDeleted);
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

  const handleOpenSavedAudit = (audit: AuditRunDoc) => {
    setReport(audit);
    setSeoData(null);
    setActiveAuditId(audit.id);
    setAuditNotes(audit.notes ?? '');
    setClientBrand(audit.clientBrand);
    setCompetitors(
      audit.competitors.map((name) => ({
        name,
        url: '',
        verified: false,
        title: name,
        description: '',
        keyLinks: [],
        wikidataQid: null,
        wikidataUrl: null,
      }))
    );
    setSelectedEngines(audit.enginesProbed);
    setSwotFilter('all');
    setActiveTab('wizard');
    setStep(5);
    setMaxReachedStep(5);
    setStatusMessage(t.messages.openedAudit(audit.title));
  };

  const handleLoadWorkspace = (ws: AuditWorkspaceDoc) => {
    setActiveWorkspaceId(ws.id);
    setClientBrand(ws.clientBrand);
    setCompetitors(
      ws.competitors.map((name) => ({
        name,
        url: '',
        verified: false,
        title: name,
        description: '',
        keyLinks: [],
        wikidataQid: null,
        wikidataUrl: null,
      }))
    );
    setSelectedEngines(ws.engines);
    const restoredCandidates: AuditedKeyword[] = ws.keywords.map((kw) => ({
      ...kw,
      relevanceScore: 90,
      occurrences: 1,
      sources: ['saved-workspace'],
      sampleContext: 'Saved workspace',
      sourceType: 'client_asset',
      validationCategory: 'core_service',
      recommendedKeep: true,
      validationReason: t.step4.tabs.core_service.helper,
    }));
    setCandidates(restoredCandidates);
    setSelectedKeywords(new Set(restoredCandidates.map((c) => c.keyword)));
    setActiveTab('wizard');
    setStep(4);
    setMaxReachedStep(4);
    setStatusMessage(t.messages.loadedWorkspace(ws.name));
  };

  const handleResetWizard = () => {
    setStep(1);
    setMaxReachedStep(1);
    setReport(null);
    setSeoData(null);
    setHighLevelAudit(null);
    setCandidates([]);
    setSelectedKeywords(new Set());
    setActiveAuditId(null);
    setActiveTab('wizard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      {/* Frosted Apple Navigation */}
      <header className="apple-nav sticky top-0 z-30">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <button
            type="button"
            onClick={() => setActiveTab('wizard')}
            className="flex items-center gap-2.5"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#1D1D1F] text-white shadow-xs">
              <Compass className="h-4 w-4" />
            </div>
            <span className="text-[16px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
              {t.brandTitle}
            </span>
          </button>

          <nav
            aria-label="Primary sections"
            className="inline-flex items-center rounded-full bg-[#E8E8ED] p-1"
          >
            {(
              [
                { id: 'wizard', label: t.nav.wizard, count: 0 },
                { id: 'audits', label: t.nav.audits, count: savedAudits.length },
                { id: 'workspaces', label: t.nav.workspaces, count: savedWorkspaces.length },
                {
                  id: 'crm',
                  label: uiLang === 'es' ? 'CRM & Master' : 'Client CRM',
                  count: 0,
                },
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

          {/* Language Switcher Dropdown & Account Controls */}
          <div className="flex items-center gap-2.5">
            <div className="relative inline-flex items-center">
              <Globe className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#6E6E73]" />
              <select
                id="ui-language-switcher"
                aria-label={t.nav.languageLabel}
                value={uiLang}
                onChange={(e) => handleUiLanguageChange(e.target.value as UiLanguage)}
                className="appearance-none rounded-full border border-black/[0.06] bg-[#F5F5F7] py-1.5 pr-7 pl-8 text-[12px] font-medium text-[#1D1D1F] transition outline-none hover:bg-[#E8E8ED] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30"
              >
                {UI_LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#86868B]" />
            </div>

            {authReady && user ? (
              <div className="flex items-center gap-3">
                <div className="hidden text-right sm:block">
                  <p className="text-[13px] font-medium text-[#1D1D1F]">
                    {user.displayName || t.nav.signedIn}
                  </p>
                  <p className="text-[11px] text-[#86868B]">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="apple-btn-secondary px-3.5 py-1.5 text-[12px]"
                >
                  {t.nav.signOut}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignInClick()}
                className="apple-btn-secondary px-4 py-1.5 text-[13px]"
              >
                {t.nav.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-5 py-8 sm:px-8">
        {/* Embedded preview fallback */}
        {(needsExternalSignIn || isEmbeddedPreview()) && !user && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-3.5 text-[13px] text-[#6E6E73] shadow-xs ring-1 ring-black/[0.06]">
            <span>{t.banners.embeddedPrompt}</span>
            <a
              href={getStandaloneUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px]"
            >
              {t.banners.openInBrowser}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mx-auto mb-6 flex max-w-4xl items-start justify-between gap-3 rounded-2xl bg-[#FF3B30]/[0.09] px-5 py-3.5 text-[13px] text-[#C81E1E]"
          >
            <span className="break-words">{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="shrink-0 font-medium hover:underline"
            >
              {t.banners.dismiss}
            </button>
          </div>
        )}

        {statusMessage && (
          <div className="mx-auto mb-6 flex max-w-4xl items-center justify-between gap-3 rounded-2xl bg-[#34C759]/[0.12] px-5 py-3 text-[13px] text-[#1D7A34]">
            <span className="flex items-center gap-2 font-medium">
              <Check className="h-4 w-4" />
              {statusMessage}
            </span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-[12px] font-medium opacity-75 hover:opacity-100"
            >
              {t.banners.dismiss}
            </button>
          </div>
        )}

        {/* ==================== GUIDED SEQUENTIAL AUDIT ==================== */}
        {activeTab === 'wizard' && (
          <>
            {!transitionStage && (
              <WizardStepper
                currentStep={step}
                maxReachedStep={maxReachedStep}
                onSelectStep={(s) => setStep(s)}
                t={t}
              />
            )}

            {transitionStage ? (
              <TransitionScreen config={transitionStage} />
            ) : step === 1 ? (
              <Step1Client
                t={t}
                clientBrand={clientBrand}
                setClientBrand={setClientBrand}
                websiteUrl={websiteUrl}
                setWebsiteUrl={setWebsiteUrl}
                extraLinksText={extraLinksText}
                setExtraLinksText={setExtraLinksText}
                geo={geo}
                setGeo={setGeo}
                language={language}
                setLanguage={setLanguage}
                maxPages={maxPages}
                setMaxPages={setMaxPages}
                assets={assets}
                setAssets={setAssets}
                pastedText={pastedText}
                setPastedText={setPastedText}
                onLoadSample={handleLoadSample}
                onNext={() => advanceStep(2)}
              />
            ) : step === 2 ? (
              <Step2Competitors
                t={t}
                competitors={competitors}
                setCompetitors={setCompetitors}
                onDiscoverCompetitors={handleDiscoverCompetitors}
                onBack={() => setStep(1)}
                onNext={() => advanceStep(3)}
              />
            ) : step === 3 ? (
              <Step3Business
                t={t}
                clientBrand={clientBrand}
                businessContext={businessContext}
                setBusinessContext={setBusinessContext}
                selectedEngines={selectedEngines}
                toggleEngine={toggleEngine}
                onBack={() => setStep(2)}
                onRunHighLevelAudit={() => void handleRunHighLevelAudit()}
              />
            ) : step === 4 ? (
              <Step4ValidateKeywords
                t={t}
                auditResult={highLevelAudit}
                candidates={candidates}
                setCandidates={setCandidates}
                selectedKeywords={selectedKeywords}
                setSelectedKeywords={setSelectedKeywords}
                onImportCsv={handleImportCsvOnStep4}
                onBack={() => setStep(3)}
                onGenerateFinalReport={() => void handleGenerateFinalReport()}
              />
            ) : (
              /* ==================== STEP 5: EXECUTIVE REPORT ==================== */
              report && (
                <div className="mx-auto max-w-5xl space-y-6">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="text-[12px] font-semibold tracking-wide text-[#0071E3] uppercase">
                        {t.report.kicker}
                      </p>
                      <h1 className="mt-1 text-[32px] leading-tight font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[36px]">
                        {report.clientBrand}
                      </h1>
                      <p className="mt-1 text-[14px] text-[#6E6E73]">
                        {t.report.benchmarkedAgainst} {report.competitors.join(', ')} ·{' '}
                        {report.totalKeywords} {t.report.validatedKeywords}
                        {clientAuthority && (
                          <>
                            {' '}
                            · {t.report.authorityScore}{' '}
                            <span className="tabular-nums font-semibold text-[#1D1D1F]">
                              {clientAuthority.authorityIndex.toFixed(1)}/100
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleResetWizard}
                        className="apple-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px]"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-[#6E6E73]" />
                        {t.report.newAudit}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyMarkdown()}
                        className="apple-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px]"
                      >
                        {copiedMd ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#248A3D]" />
                            {t.report.copied}
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-[#6E6E73]" />
                            {t.report.copyReport}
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
                        className="apple-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px]"
                      >
                        <Download className="h-3.5 w-3.5 text-[#6E6E73]" />
                        {t.report.markdown}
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
                        className="apple-btn-secondary px-3.5 py-2 text-[12px]"
                      >
                        {t.report.json}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveWorkspace()}
                        className="apple-btn-secondary px-3.5 py-2 text-[12px] disabled:opacity-40"
                      >
                        {t.report.savePreset}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveAudit()}
                        className="apple-btn-primary px-5 py-2 text-[13px] disabled:opacity-40"
                      >
                        {activeAuditId ? t.report.saveNotes : t.report.saveAudit}
                      </button>
                    </div>
                  </div>

                  {/* SWOT Summary Cards */}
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
                                {t.report.swot[cat]}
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
                        {t.report.keyTakeaways}
                      </h2>
                      <ul className="space-y-2.5 text-[14px] leading-relaxed text-[#424245]">
                        {localizeConsultantInsights(report, uiLang).map((insight, idx) => (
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
                        {t.report.authorityRanking}
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[13px]">
                        <thead className="border-b border-black/[0.05] bg-[#FAFAFC] text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
                          <tr>
                            <th className="px-6 py-3">{t.report.cols.rank}</th>
                            <th className="px-4 py-3">{t.report.cols.brand}</th>
                            <th className="px-4 py-3">{t.report.cols.authority}</th>
                            <th className="px-4 py-3 text-right">{t.report.cols.citations}</th>
                            <th className="px-4 py-3 text-right">{t.report.cols.mentions}</th>
                            <th className="px-4 py-3 text-right">{t.report.cols.sentiment}</th>
                            <th className="px-6 py-3 text-right">{t.report.cols.searchVis}</th>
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
                                      {t.report.youBadge}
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
                                      style={{ width: `${Math.min(100, score.authorityIndex)}%` }}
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

                  {/* Live Google Trends & Open-Source SEO Intelligence */}
                  {seoData && <SeoIntelligencePanel seoData={seoData} t={t} />}

                  {/* Keyword Positioning Matrix */}
                  <section className="apple-card overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-6 py-4">
                      <div>
                        <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                          {t.report.keywordPositioning}
                        </h2>
                        <p className="text-[12px] text-[#86868B]">
                          {t.report.keywordPositioningHint}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="relative">
                          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={t.report.searchKeywords}
                            className="rounded-full bg-[#F5F5F7] py-1.5 pr-3.5 pl-8 text-[13px] text-[#1D1D1F] placeholder-[#86868B] outline-none focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30"
                          />
                        </div>
                        {swotFilter !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setSwotFilter('all')}
                            className="rounded-full bg-[#F5F5F7] px-3 py-1.5 text-[12px] font-medium text-[#0071E3] hover:bg-[#E8E8ED]"
                          >
                            {t.report.showAll}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="divide-y divide-black/[0.05]">
                      {filteredKeywords.map((kp) => {
                        const isExpanded = expandedKeyword === kp.keyword;
                        const pillClass = SWOT_STYLE[kp.swotCategory].pill;
                        return (
                          <div key={kp.keyword} className="transition hover:bg-[#FAFAFC]">
                            <button
                              type="button"
                              onClick={() => setExpandedKeyword(isExpanded ? null : kp.keyword)}
                              className="grid w-full grid-cols-12 items-center gap-3 px-6 py-4 text-left"
                            >
                              <div className="col-span-12 sm:col-span-5">
                                <p className="text-[14px] font-medium text-[#1D1D1F]">
                                  {kp.keyword}
                                </p>
                                <p className="tabular-nums mt-0.5 text-[12px] capitalize text-[#86868B]">
                                  {kp.topicCluster.replace(/-/g, ' ')} ·{' '}
                                  {t.step4.intents[kp.intent]} ·{' '}
                                  {kp.monthlySearchVolume.toLocaleString('en-US')}/mo
                                </p>
                              </div>

                              <div className="col-span-4 sm:col-span-2">
                                <p className="tabular-nums text-[14px] font-semibold text-[#1D1D1F]">
                                  {kp.clientLlmVisibility.toFixed(1)}
                                </p>
                                <p className="text-[11px] text-[#86868B]">
                                  {t.report.aiScore} ·{' '}
                                  {kp.clientSerpRank ? `#${kp.clientSerpRank}` : t.report.unranked}
                                </p>
                              </div>

                              <div className="col-span-4 sm:col-span-2">
                                <p className="truncate text-[13px] font-medium text-[#424245]">
                                  {kp.topCompetitor || '—'}
                                </p>
                                <p className="tabular-nums text-[11px] text-[#86868B]">
                                  {t.report.rival} {kp.topCompetitorLlmVisibility.toFixed(1)}
                                </p>
                              </div>

                              <div className="col-span-4 flex items-center justify-end gap-2.5 sm:col-span-3">
                                <span
                                  className={`tabular-nums inline-flex items-center gap-0.5 text-[12px] font-semibold ${
                                    kp.visibilityGap >= 0 ? 'text-[#1D7A34]' : 'text-[#C81E1E]'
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
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pillClass}`}
                                >
                                  {t.report.swot[kp.swotCategory]}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4 text-[#86868B]" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 text-[#86868B]" />
                                )}
                              </div>
                            </button>

                            {isExpanded && (() => {
                              const localized = localizeConsultantSwot(kp, report.clientBrand, uiLang);
                              return (
                              <div className="border-t border-black/[0.05] bg-[#FAFAFC] px-6 py-5">
                                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                  <div className="space-y-3">
                                    <div>
                                      <p className="text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
                                        {t.report.whyScored}
                                      </p>
                                      <p className="mt-1 text-[13px] leading-relaxed text-[#424245]">
                                        {localized.rationale}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[11px] font-semibold tracking-wide text-[#0071E3] uppercase">
                                        {t.report.recommendedStep}
                                      </p>
                                      <p className="mt-1 text-[13px] leading-relaxed text-[#1D1D1F]">
                                        {localized.recommendedAction}
                                      </p>
                                    </div>
                                  </div>

                                  <div>
                                    <p className="text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
                                      {t.report.competitorComparison}
                                    </p>
                                    <p className="tabular-nums mt-1 mb-3 text-[12px] text-[#6E6E73]">
                                      {t.report.organicClicks}:{' '}
                                      <strong className="font-medium text-[#1D1D1F]">
                                        {kp.clientGscClicks.toLocaleString('en-US')}
                                      </strong>{' '}
                                      · {t.report.impressions}:{' '}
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
                                            AI {cp.llmVisibilityScore.toFixed(1)} · {t.report.cited}{' '}
                                            {cp.citedCount}/{cp.probeCount} · {t.report.searchRank}{' '}
                                            {cp.serpRank ? `#${cp.serpRank}` : '—'}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              </div>
                              );
                            })()}
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Executive Notes */}
                  <section className="apple-card p-6">
                    <div className="mb-2 flex items-center justify-between">
                      <label
                        htmlFor="executive-notes"
                        className="text-[14px] font-semibold text-[#1D1D1F]"
                      >
                        {t.report.executiveNotes}
                      </label>
                      <span className="tabular-nums text-[12px] text-[#86868B]">
                        {auditNotes.length} / 2000
                      </span>
                    </div>
                    <textarea
                      id="executive-notes"
                      rows={3}
                      maxLength={2000}
                      value={auditNotes}
                      onChange={(e) => setAuditNotes(e.target.value)}
                      placeholder={t.report.notesPlaceholder}
                      className="apple-input p-3.5 text-[14px] leading-relaxed"
                    />
                  </section>
                </div>
              )
            )}
          </>
        )}

        {/* ==================== SAVED AUDITS TAB ==================== */}
        {activeTab === 'audits' && (
          <div className="mx-auto max-w-5xl">
            <div className="mb-7">
              <h1 className="text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
                {t.savedAudits.title}
              </h1>
              <p className="mt-1 text-[14px] text-[#6E6E73]">{t.savedAudits.subtitle}</p>
            </div>

            {!user ? (
              <div className="apple-card p-12 text-center">
                <p className="mb-5 text-[15px] text-[#6E6E73]">{t.savedAudits.signInPrompt}</p>
                <button
                  type="button"
                  onClick={() => void handleSignInClick()}
                  className="apple-btn-primary px-6 py-2.5 text-[14px]"
                >
                  {t.nav.signIn}
                </button>
              </div>
            ) : savedAudits.length === 0 ? (
              <div className="apple-card p-12 text-center text-[15px] text-[#86868B]">
                {t.savedAudits.empty}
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
                              {new Date(audit.generatedAt).toLocaleDateString(
                                uiLang === 'es' ? 'es-CO' : 'en-US',
                                { dateStyle: 'medium' }
                              )}{' '}
                              · {audit.totalKeywords} {t.savedAudits.keywords}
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
                            {audit.swotSummary.strength} {t.report.swot.strength}
                          </span>
                          <span className="rounded-full bg-[#FF9F0A]/15 px-2.5 py-0.5 text-[#9A4E00]">
                            {audit.swotSummary.weakness} {t.report.swot.weakness}
                          </span>
                          <span className="rounded-full bg-[#0071E3]/10 px-2.5 py-0.5 text-[#005BB5]">
                            {audit.swotSummary.opportunity} {t.report.swot.opportunity}
                          </span>
                          <span className="rounded-full bg-[#FF3B30]/10 px-2.5 py-0.5 text-[#C81E1E]">
                            {audit.swotSummary.threat} {t.report.swot.threat}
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
                            {t.savedAudits.open}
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
                            {t.savedAudits.export}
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

        {/* ==================== WORKSPACES TAB ==================== */}
        {activeTab === 'workspaces' && (
          <div className="mx-auto max-w-5xl">
            <div className="mb-7">
              <h1 className="text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
                {t.workspaces.title}
              </h1>
              <p className="mt-1 text-[14px] text-[#6E6E73]">{t.workspaces.subtitle}</p>
            </div>

            {!user ? (
              <div className="apple-card p-12 text-center">
                <p className="mb-5 text-[15px] text-[#6E6E73]">{t.workspaces.signInPrompt}</p>
                <button
                  type="button"
                  onClick={() => void handleSignInClick()}
                  className="apple-btn-primary px-6 py-2.5 text-[14px]"
                >
                  {t.nav.signIn}
                </button>
              </div>
            ) : savedWorkspaces.length === 0 ? (
              <div className="apple-card p-12 text-center text-[15px] text-[#86868B]">
                {t.workspaces.empty}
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
                        {ws.keywords.length} {t.workspaces.validatedKeywords} · {ws.engines.length}{' '}
                        {t.workspaces.aiEngines}
                      </p>
                    </div>
                    <div className="mt-5 flex items-center justify-between border-t border-black/[0.06] pt-4">
                      <button
                        type="button"
                        onClick={() => handleLoadWorkspace(ws)}
                        className="apple-btn-primary px-4 py-1.5 text-[13px]"
                      >
                        {t.workspaces.loadAndValidate}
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

        {/* ==================== CLIENT CRM & MASTER SUITE TAB ==================== */}
        {activeTab === 'crm' && (
          <ClientCrmMasterSuite
            uiLang={uiLang}
            userEmail={user?.email}
            isSignedIn={Boolean(user)}
            onSignIn={() => void handleSignInClick()}
          />
        )}
      </main>
    </div>
  );
}
