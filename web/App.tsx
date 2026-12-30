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
  AlertTriangle,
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
  Layers,
  Link2,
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
  IndustrySnapshot,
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
    industryVertical: '',
    customerQuestions: '',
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
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedKeyword, setExpandedKeyword] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Persisted Firestore collections
  const [savedAudits, setSavedAudits] = useState<AuditRunDoc[]>([]);
  const [savedWorkspaces, setSavedWorkspaces] = useState<AuditWorkspaceDoc[]>([]);

  const suggestedCategories = useMemo(() => {
    const set = new Set<string>();
    const combined = `${clientBrand} ${websiteUrl} ${businessContext.productsServices} ${businessContext.differentiators} ${businessContext.industryVertical || ''}`.toLowerCase();
    for (const part of businessContext.productsServices.split(/[,;\n·]+/)) {
      const cleaned = part.trim();
      if (cleaned.length >= 3 && cleaned.length <= 36) set.add(cleaned);
    }
    if (/play|parque|niñ|kid|nidho|fiesta|cumple|taller|estimulaci/i.test(combined)) {
      (uiLang === 'es'
        ? ['Parque Infantil / Playground', 'Fiestas y Cumpleaños', 'Estimulación y Talleres', 'Café Familiar']
        : ['Indoor Playground', 'Kids Birthday Venues', 'Early Childhood / Workshops', 'Family Café']
      ).forEach((c) => set.add(c));
    } else if (/cowork|oficina|workspace/i.test(combined)) {
      (uiLang === 'es'
        ? ['Coworking', 'Oficinas Privadas', 'Salas de Eventos']
        : ['Coworking', 'Private Offices', 'Event Spaces']
      ).forEach((c) => set.add(c));
    }
    if (set.size === 0) {
      (uiLang === 'es'
        ? ['Servicio Principal', 'Alternativa de Nicho', 'Competidor Local']
        : ['Core Service', 'Niche Alternative', 'Local Competitor']
      ).forEach((c) => set.add(c));
    }
    return [...set].slice(0, 6);
  }, [clientBrand, websiteUrl, businessContext.productsServices, businessContext.differentiators, businessContext.industryVertical, uiLang]);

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
        name: 'Divercity',
        url: '',
        relationship: 'direct',
        category: uiLang === 'es' ? 'Parque Infantil / Playground' : 'Indoor Playground',
        verified: false,
        title: 'Divercity',
        description: '',
        keyLinks: [],
        wikidataQid: null,
        wikidataUrl: null,
      },
      {
        name: 'Gymboree',
        url: '',
        relationship: 'indirect',
        category: uiLang === 'es' ? 'Estimulación y Talleres' : 'Early Childhood / Workshops',
        verified: false,
        title: 'Gymboree',
        description: '',
        keyLinks: [],
        wikidataQid: null,
        wikidataUrl: null,
      },
      {
        name: 'Compensar',
        url: '',
        relationship: 'indirect',
        category: uiLang === 'es' ? 'Fiestas y Cumpleaños' : 'Kids Birthday Venues',
        verified: false,
        title: 'Compensar',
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
      industryVertical:
        uiLang === 'es'
          ? 'Entretenimiento Familiar y Parques Infantiles'
          : 'Family Entertainment & Indoor Playgrounds',
      customerQuestions:
        'mejores parques infantiles en Bogotá, dónde celebrar cumpleaños infantiles en Bogotá, talleres de estimulación temprana para niños',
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
          body: JSON.stringify({
            competitors: list,
            businessCategories: suggestedCategories,
            geo,
            language,
          }),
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
      setCompetitors((prev) =>
        payload.competitors!.map((discovered) => {
          const existing = prev.find(
            (p) => p.name.toLowerCase() === discovered.name.toLowerCase()
          );
          return {
            ...discovered,
            relationship: existing?.relationship || discovered.relationship || 'direct',
            category: existing?.category?.trim() ? existing.category : discovered.category || '',
          };
        })
      );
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
      .map(
        ({
          keyword,
          intent,
          monthlySearchVolume,
          topicCluster,
          sourceUrl,
          matchedPageUrl,
          keywordGroup,
          coveredOnSite,
          onSite,
          isGap,
        }) => ({
          keyword,
          intent,
          monthlySearchVolume,
          topicCluster,
          sourceUrl: matchedPageUrl || sourceUrl || null,
          onSite:
            keywordGroup === 'industry_recommended'
              ? Boolean(coveredOnSite)
              : onSite !== false && !isGap,
        })
      );

    if (!approvedKeywords.length) {
      setErrorMessage(t.messages.selectKeywordError);
      return;
    }

    const competitorProfiles = competitors.map((c) => ({
      name: c.name,
      url: c.url || '',
      relationship: c.relationship === 'indirect' ? ('indirect' as const) : ('direct' as const),
      category: c.category?.trim() || 'General',
    }));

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
            competitorProfiles,
            engines: selectedEngines,
            keywords: approvedKeywords,
            language: uiLang,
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

      const rawAlignment =
        highLevelAudit?.gapAnalysis?.alignmentScore ??
        highLevelAudit?.industrySnapshot?.alignmentScore;
      const finalSnapshot: IndustrySnapshot | undefined = highLevelAudit?.industrySnapshot
        ? {
            ...highLevelAudit.industrySnapshot,
            siteKeywordCount: highLevelAudit.gapAnalysis
              ? highLevelAudit.gapAnalysis.coveredOnSiteCount
              : approvedKeywords.filter((k) => k.onSite !== false).length,
            gapKeywordCount: highLevelAudit.gapAnalysis
              ? highLevelAudit.gapAnalysis.missingFromSiteCount
              : approvedKeywords.filter((k) => k.onSite === false).length,
            ...(typeof rawAlignment === 'number'
              ? { alignmentScore: Math.min(100, Math.max(0, Math.round(rawAlignment))) }
              : {}),
          }
        : undefined;

      setReport({
        ...auditPayload,
        competitorProfiles,
        ...(finalSnapshot ? { industrySnapshot: finalSnapshot } : {}),
      });
      setSeoData(seoPayload);
      setActiveAuditId(null);
      setSwotFilter('all');
      setCategoryFilter('all');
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
        keywordGroup: 'industry_recommended' as const,
        coveredOnSite: false,
        matchedPageUrl: null,
        onSite: false,
        isGap: true,
        relevanceScore: 90,
        occurrences: 1,
        sources: [`csv:${file.name}`],
        sampleContext: file.name,
        sourceType: 'client_asset',
        validationCategory: 'core_service',
        recommendedKeep: true,
        validationReason: t.step4.part4ABanner,
        bucketReason: t.step4.part4ABanner,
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

      const cleanCompetitorProfiles = Array.isArray(report.competitorProfiles)
        ? report.competitorProfiles.slice(0, 10).map((c) => ({
            name: String(c.name || '').slice(0, 100),
            url: String(c.url || '').slice(0, 300),
            relationship: c.relationship === 'indirect' ? ('indirect' as const) : ('direct' as const),
            category: String(c.category || 'General').slice(0, 80),
          }))
        : undefined;

      const cleanIndustrySnapshot = report.industrySnapshot
        ? {
            primaryIndustry: String(report.industrySnapshot.primaryIndustry || '').slice(0, 160),
            subCategories: (report.industrySnapshot.subCategories || [])
              .slice(0, 8)
              .map((s) => String(s).slice(0, 80)),
            topCrawledPages: (report.industrySnapshot.topCrawledPages || [])
              .slice(0, 12)
              .map((p) => ({
                url: String(p.url || '').slice(0, 300),
                title: String(p.title || '').slice(0, 120),
                keywordCount: Math.max(0, Math.round(Number(p.keywordCount || 0))),
                wordCount: Math.max(0, Math.round(Number(p.wordCount || 0))),
              })),
            flaggedAnomalies: (report.industrySnapshot.flaggedAnomalies || [])
              .slice(0, 12)
              .map((a) => ({
                url: String(a.url || '').slice(0, 300),
                title: String(a.title || '').slice(0, 120),
                type: a.type,
                wordCount: Math.max(0, Math.round(Number(a.wordCount || 0))),
                ...(a.loremHits !== undefined ? { loremHits: Math.round(Number(a.loremHits)) } : {}),
              })),
            siteKeywordCount: Math.max(
              0,
              Math.min(200, Math.round(Number(report.industrySnapshot.siteKeywordCount || 0)))
            ),
            gapKeywordCount: Math.max(
              0,
              Math.min(200, Math.round(Number(report.industrySnapshot.gapKeywordCount || 0)))
            ),
            ...(typeof report.industrySnapshot.alignmentScore === 'number'
              ? {
                  alignmentScore: Math.max(
                    0,
                    Math.min(100, Math.round(Number(report.industrySnapshot.alignmentScore)))
                  ),
                }
              : {}),
          }
        : undefined;

      const now = new Date().toISOString();
      const docPayload = {
        ownerId: signedIn.uid,
        workspaceId: activeWorkspaceId ?? '',
        title: `${report.clientBrand} vs ${report.competitors.slice(0, 3).join(', ')}`.slice(0, 160),
        clientBrand: report.clientBrand.slice(0, 100),
        competitors: report.competitors.slice(0, 10),
        ...(cleanCompetitorProfiles && cleanCompetitorProfiles.length > 0
          ? { competitorProfiles: cleanCompetitorProfiles }
          : {}),
        enginesProbed: report.enginesProbed,
        totalKeywords: report.totalKeywords,
        seed: report.seed,
        notes: auditNotes.slice(0, 2000),
        swotSummary: report.swotSummary,
        ...(cleanIndustrySnapshot ? { industrySnapshot: cleanIndustrySnapshot } : {}),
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

  const competitorMetaMap = useMemo(() => {
    const map = new Map<string, { relationship: 'direct' | 'indirect'; category: string }>();
    if (!report) return map;
    for (const p of report.competitorProfiles ?? []) {
      map.set(p.name.toLowerCase(), {
        relationship: p.relationship === 'indirect' ? 'indirect' : 'direct',
        category: p.category?.trim() || 'General',
      });
    }
    for (const s of report.authorityScores) {
      if (s.isClient) continue;
      const key = s.brand.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          relationship: s.relationship === 'indirect' ? 'indirect' : 'direct',
          category: s.category?.trim() || 'General',
        });
      }
    }
    return map;
  }, [report]);

  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    for (const m of competitorMetaMap.values()) {
      cats.add(m.category || 'General');
    }
    return [...cats];
  }, [competitorMetaMap]);

  const effectiveCategoryFilter =
    categoryFilter !== 'all' && !availableCategories.includes(categoryFilter)
      ? 'all'
      : categoryFilter;

  const filteredAuthorityScores = useMemo(() => {
    if (!report) return [];
    if (effectiveCategoryFilter === 'all') return report.authorityScores;
    return report.authorityScores.filter((s) => {
      if (s.isClient) return true;
      const meta = competitorMetaMap.get(s.brand.toLowerCase());
      return (meta?.category || 'General') === effectiveCategoryFilter;
    });
  }, [report, competitorMetaMap, effectiveCategoryFilter]);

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
                suggestedCategories={suggestedCategories}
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

                  {/* Industry Snapshot & Relevant Client Links */}
                  {report.industrySnapshot && (
                    <section className="apple-card p-6">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0071E3]/10 text-[#0071E3]">
                          <Layers className="h-4 w-4" />
                        </span>
                        <div>
                          <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                            {t.report.industryPanel.title}
                          </h2>
                          <p className="mt-0.5 text-[12px] text-[#6E6E73]">
                            {t.report.industryPanel.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-2xl bg-[#FAFAFC] p-4 ring-1 ring-black/[0.05]">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#86868B]">
                            {t.report.industryPanel.primaryLabel}
                          </p>
                          <p className="mt-1 text-[14px] font-semibold text-[#1D1D1F]">
                            {report.industrySnapshot.primaryIndustry}
                          </p>
                          {report.industrySnapshot.subCategories.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {report.industrySnapshot.subCategories.map((sub) => (
                                <span
                                  key={sub}
                                  className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#1D1D1F] ring-1 ring-black/[0.06]"
                                >
                                  {sub}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="rounded-2xl bg-[#FAFAFC] p-4 ring-1 ring-black/[0.05]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#86868B]">
                              {t.report.industryPanel.coverageLabel}
                            </p>
                            {typeof report.industrySnapshot.alignmentScore === 'number' && (
                              <span
                                className={`tabular-nums rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  report.industrySnapshot.alignmentScore >= 65
                                    ? 'bg-[#34C759]/14 text-[#1D7A34]'
                                    : report.industrySnapshot.alignmentScore >= 35
                                      ? 'bg-[#FF9F0A]/15 text-[#9A4E00]'
                                      : 'bg-[#FF3B30]/12 text-[#C81E1E]'
                                }`}
                              >
                                {t.report.industryPanel.alignmentBadge(
                                  Math.round(report.industrySnapshot.alignmentScore)
                                )}
                              </span>
                            )}
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2.5">
                            <div className="rounded-xl bg-white p-2.5 ring-1 ring-black/[0.05]">
                              <p className="tabular-nums text-[18px] font-semibold text-[#1D7A34]">
                                {report.industrySnapshot.siteKeywordCount}
                              </p>
                              <p className="text-[11px] text-[#6E6E73]">
                                {t.report.industryPanel.onSiteCount}
                              </p>
                            </div>
                            <div className="rounded-xl bg-white p-2.5 ring-1 ring-black/[0.05]">
                              <p className="tabular-nums text-[18px] font-semibold text-[#0071E3]">
                                {report.industrySnapshot.gapKeywordCount}
                              </p>
                              <p className="text-[11px] text-[#6E6E73]">
                                {t.report.industryPanel.gapCount}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {report.industrySnapshot.topCrawledPages.length > 0 && (
                        <div className="mt-4">
                          <h3 className="text-[12px] font-semibold text-[#1D1D1F]">
                            {t.report.industryPanel.topPagesTitle}
                          </h3>
                          <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            {report.industrySnapshot.topCrawledPages.slice(0, 6).map((page) => (
                              <a
                                key={page.url}
                                href={page.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-2 rounded-xl bg-[#FAFAFC] px-3 py-2 text-[12px] ring-1 ring-black/[0.05] hover:bg-[#F5F5F7]"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-medium text-[#1D1D1F]">
                                    {page.title || page.url}
                                  </p>
                                  <p className="truncate text-[11px] text-[#0071E3]">{page.url}</p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  {typeof page.keywordCount === 'number' && (
                                    <span className="tabular-nums rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#1D1D1F] ring-1 ring-black/[0.06]">
                                      {t.report.industryPanel.keywordsCount(page.keywordCount)}
                                    </span>
                                  )}
                                  <ExternalLink className="h-3 w-3 text-[#86868B]" />
                                </div>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="mt-4 border-t border-black/[0.06] pt-4">
                        <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-[#1D1D1F]">
                          <AlertTriangle
                            className={`h-3.5 w-3.5 ${
                              report.industrySnapshot.flaggedAnomalies.length > 0
                                ? 'text-[#FF9F0A]'
                                : 'text-[#34C759]'
                            }`}
                          />
                          {t.report.industryPanel.anomaliesTitle}
                        </h3>
                        {report.industrySnapshot.flaggedAnomalies.length === 0 ? (
                          <p className="mt-1 text-[12px] text-[#1D7A34]">
                            {t.report.industryPanel.noAnomalies}
                          </p>
                        ) : (
                          <div className="mt-2 space-y-2">
                            {report.industrySnapshot.flaggedAnomalies.map((anom) => (
                              <div
                                key={anom.url}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FF9F0A]/[0.1] px-3.5 py-2.5 text-[12px] ring-1 ring-[#FF9F0A]/25"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold text-[#9A4E00]">
                                    {anom.type === 'placeholder_lorem'
                                      ? t.report.industryPanel.anomalyLorem
                                      : t.report.industryPanel.anomalyThin}
                                  </p>
                                  <p className="truncate text-[11px] text-[#6E6E73]">
                                    {anom.title} · {anom.url}
                                  </p>
                                </div>
                                <a
                                  href={anom.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#9A4E00] ring-1 ring-[#FF9F0A]/30 hover:bg-[#FFFBF2]"
                                >
                                  {t.report.industryPanel.inspectUrl}
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </section>
                  )}

                  {/* Category Filter Pill Bar for Authority Ranking & SWOT */}
                  {availableCategories.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white px-4 py-3 shadow-xs ring-1 ring-black/[0.06]">
                      <span className="text-[12px] font-semibold text-[#6E6E73]">
                        {t.report.categoryFilterLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCategoryFilter('all')}
                        className={`rounded-full px-3.5 py-1 text-[12px] font-medium transition ${
                          effectiveCategoryFilter === 'all'
                            ? 'bg-[#0071E3] text-white'
                            : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {t.report.allCategories}
                      </button>
                      {availableCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`rounded-full px-3.5 py-1 text-[12px] font-medium transition ${
                            effectiveCategoryFilter === cat
                              ? 'bg-[#0071E3] text-white'
                              : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                          }`}
                        >
                          {cat === 'General' ? t.report.generalCategory : cat}
                        </button>
                      ))}
                    </div>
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
                            <th className="px-4 py-3">{t.report.cols.typeCategory}</th>
                            <th className="px-4 py-3">{t.report.cols.authority}</th>
                            <th className="px-4 py-3 text-right">{t.report.cols.citations}</th>
                            <th className="px-4 py-3 text-right">{t.report.cols.mentions}</th>
                            <th className="px-4 py-3 text-right">{t.report.cols.sentiment}</th>
                            <th className="px-6 py-3 text-right">{t.report.cols.searchVis}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.05]">
                          {filteredAuthorityScores.map((score, idx) => {
                            const meta = competitorMetaMap.get(score.brand.toLowerCase());
                            const rel =
                              meta?.relationship ??
                              (score.relationship === 'indirect' ? 'indirect' : 'direct');
                            const cat = meta?.category || score.category || 'General';
                            return (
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
                                  {score.isClient ? (
                                    <span className="text-[11px] text-[#86868B]">—</span>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                          rel === 'direct'
                                            ? 'bg-[#0071E3]/10 text-[#005BB5]'
                                            : 'bg-black/[0.07] text-[#1D1D1F]'
                                        }`}
                                      >
                                        {rel === 'direct'
                                          ? t.report.directBadge
                                          : t.report.indirectBadge}
                                      </span>
                                      <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73]">
                                        {cat === 'General' ? t.report.generalCategory : cat}
                                      </span>
                                    </div>
                                  )}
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
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Live Google Trends & Open-Source SEO Intelligence */}
                  {seoData && (
                    <SeoIntelligencePanel
                      seoData={seoData}
                      t={t}
                      clientAuthority={clientAuthority}
                    />
                  )}

                  {/* Keyword Positioning Matrix */}
                  <section id="studio-swot-section" className="apple-card overflow-hidden scroll-mt-24">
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
                        const scopedComps =
                          effectiveCategoryFilter === 'all'
                            ? kp.competitorPositions
                            : kp.competitorPositions.filter((cp) => {
                                const meta = competitorMetaMap.get(cp.brand.toLowerCase());
                                return (meta?.category || cp.category || 'General') === effectiveCategoryFilter;
                              });
                        const topScoped = scopedComps[0] ?? null;
                        const displayRival =
                          effectiveCategoryFilter === 'all'
                            ? kp.topCompetitor
                            : topScoped?.brand ?? kp.topCompetitor;
                        const displayRivalVis =
                          effectiveCategoryFilter === 'all'
                            ? kp.topCompetitorLlmVisibility
                            : topScoped?.llmVisibilityScore ?? kp.topCompetitorLlmVisibility;
                        const displayGap =
                          effectiveCategoryFilter === 'all'
                            ? kp.visibilityGap
                            : kp.clientLlmVisibility - displayRivalVis;
                        return (
                          <div key={kp.keyword} className="transition hover:bg-[#FAFAFC]">
                            <button
                              type="button"
                              onClick={() => setExpandedKeyword(isExpanded ? null : kp.keyword)}
                              className="grid w-full grid-cols-12 items-center gap-3 px-6 py-4 text-left"
                            >
                              <div className="col-span-12 sm:col-span-5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-[14px] font-medium text-[#1D1D1F]">
                                    {kp.keyword}
                                  </p>
                                  {kp.onSite === false ? (
                                    <span className="rounded-full bg-[#0071E3]/10 px-2 py-0.5 text-[10px] font-semibold text-[#005BB5]">
                                      {t.report.gapPill}
                                    </span>
                                  ) : kp.sourceUrl ? (
                                    <span className="rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[10px] font-semibold text-[#1D7A34]">
                                      {t.report.onSitePill}
                                    </span>
                                  ) : null}
                                </div>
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
                                  {displayRival || '—'}
                                </p>
                                <p className="tabular-nums text-[11px] text-[#86868B]">
                                  {t.report.rival} {displayRivalVis.toFixed(1)}
                                </p>
                              </div>

                              <div className="col-span-4 flex items-center justify-end gap-2.5 sm:col-span-3">
                                <span
                                  className={`tabular-nums inline-flex items-center gap-0.5 text-[12px] font-semibold ${
                                    displayGap >= 0 ? 'text-[#1D7A34]' : 'text-[#C81E1E]'
                                  }`}
                                >
                                  {displayGap >= 0 ? (
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                  ) : (
                                    <ArrowDownRight className="h-3.5 w-3.5" />
                                  )}
                                  {displayGap >= 0 ? '+' : ''}
                                  {displayGap.toFixed(1)}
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
                              const localized = localizeConsultantSwot(
                                {
                                  ...kp,
                                  topCompetitor: displayRival,
                                  topCompetitorLlmVisibility: displayRivalVis,
                                  visibilityGap: displayGap,
                                },
                                report.clientBrand,
                                uiLang
                              );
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
                                      {kp.sourceUrl && (
                                        <a
                                          href={kp.sourceUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-medium text-[#0071E3] ring-1 ring-black/[0.06] hover:underline"
                                        >
                                          <Link2 className="h-3 w-3" />
                                          <span className="max-w-[260px] truncate">{kp.sourceUrl}</span>
                                          <ExternalLink className="h-3 w-3 shrink-0" />
                                        </a>
                                      )}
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
                                        {scopedComps.map((cp) => (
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
