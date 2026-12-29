import { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  ExternalLink,
  FlaskConical,
  Globe,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { db } from './firebase';
import type { UiLanguage } from './i18n';

const ADMIN_EMAIL = 'santianghu@gmail.com';
const DEFAULT_TEST_EMAILS = new Set(['santianghu@gmail.com']);
const PUBLIC_HUB_URL = 'https://geo-visibility-hub-1030835590803.us-east1.run.app';

type PlanTier = 'starter_free' | 'growth' | 'pro';
type BillingCycle = 'monthly' | 'annual';
type InquiryStatus = 'submitted' | 'contacted' | 'in_progress' | 'closed';

interface CrmBusinessContext {
  productsServices?: string;
  targetAudience?: string;
  geography?: string;
  differentiator?: string;
  businessGoals?: string;
}

interface CrmClientProfile {
  id: string;
  ownerId: string;
  email?: string;
  displayName?: string;
  planTier: PlanTier;
  billingCycle: BillingCycle;
  creditsBalance: number;
  totalAuditsRun: number;
  brandName?: string;
  websiteUrl?: string;
  marketGeo?: string;
  language: 'en' | 'es';
  checklistState: Record<string, boolean>;
  businessContext?: CrmBusinessContext;
  lastAuditScore?: number;
  lastTechnicalScore?: number;
  lastAuditAt?: string;
  lastError?: string;
  overrideStatus?: 'normal' | 'error_flagged' | 'override_cleared';
  isTestAccount?: boolean;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

interface CrmClientAudit {
  id: string;
  ownerId: string;
  title: string;
  clientBrand: string;
  websiteUrl?: string;
  totalKeywords: number;
  creditsSpent: number;
  planAtRun: PlanTier;
  swotSummary: { strength: number; weakness: number; opportunity: number; threat: number };
  authorityScores: { brand: string; isClient: boolean; authorityIndex: number }[];
  generatedAt: string;
}

interface CrmCreditTx {
  id: string;
  ownerId: string;
  type: string;
  delta: number;
  balanceAfter: number;
  label: string;
  createdAt: string;
}

interface CrmInquiry {
  id: string;
  ownerId: string;
  brandName: string;
  websiteUrl?: string;
  contactEmail: string;
  focusAreas: string[];
  notes?: string;
  status: InquiryStatus;
  createdAt: string;
}

interface ClientCrmMasterSuiteProps {
  uiLang: UiLanguage;
  userEmail: string | null | undefined;
  isSignedIn: boolean;
  onSignIn: () => void;
}

const PLAN_LABELS: Record<PlanTier, { en: string; es: string; mrr: number; badge: string }> = {
  starter_free: {
    en: 'Starter Free',
    es: 'Inicial Gratis',
    mrr: 0,
    badge: 'bg-black/[0.06] text-[#6E6E73]',
  },
  growth: {
    en: 'Growth',
    es: 'Crecimiento',
    mrr: 39,
    badge: 'bg-[#0071E3]/12 text-[#005BB5]',
  },
  pro: {
    en: 'Pro',
    es: 'Pro',
    mrr: 99,
    badge: 'bg-[#1D1D1F] text-white',
  },
};

export function ClientCrmMasterSuite({
  uiLang,
  userEmail,
  isSignedIn,
  onSignIn,
}: ClientCrmMasterSuiteProps) {
  const isEs = uiLang === 'es';
  const isAdminUser = isSignedIn && userEmail?.toLowerCase() === ADMIN_EMAIL;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [profiles, setProfiles] = useState<CrmClientProfile[]>([]);
  const [audits, setAudits] = useState<CrmClientAudit[]>([]);
  const [transactions, setTransactions] = useState<CrmCreditTx[]>([]);
  const [inquiries, setInquiries] = useState<CrmInquiry[]>([]);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'starter_free' | 'growth' | 'pro' | 'errors' | 'leads' | 'test'
  >('all');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

  // Master Suite action state
  const [customCredits, setCustomCredits] = useState('');
  const [creditReason, setCreditReason] = useState('');
  const [planDraft, setPlanDraft] = useState<PlanTier>('starter_free');
  const [cycleDraft, setCycleDraft] = useState<BillingCycle>('monthly');
  const [adminNotesDraft, setAdminNotesDraft] = useState('');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [savingAction, setSavingAction] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3800);
  };

  const loadCrmData = async () => {
    if (!isAdminUser) return;
    setLoading(true);
    setError(null);
    try {
      const [profSnap, auditSnap, txSnap, inqSnap] = await Promise.all([
        getDocs(collection(db, 'clientProfiles')),
        getDocs(collection(db, 'clientAudits')),
        getDocs(collection(db, 'creditTransactions')),
        getDocs(collection(db, 'consultingInquiries')),
      ]);

      const loadedProfiles = profSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CrmClientProfile, 'id'>) }))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

      // Automatically ensure designated test accounts (e.g. santianghu@gmail.com) are flagged in Firestore
      const now = new Date().toISOString();
      const normalizedProfiles = await Promise.all(
        loadedProfiles.map(async (p) => {
          const emailLower = (p.email || '').trim().toLowerCase();
          if (DEFAULT_TEST_EMAILS.has(emailLower) && p.isTestAccount !== true) {
            try {
              await updateDoc(doc(db, 'clientProfiles', p.id), {
                isTestAccount: true,
                updatedAt: now,
              });
              return { ...p, isTestAccount: true, updatedAt: now };
            } catch {
              return p;
            }
          }
          return p;
        })
      );

      const loadedAudits = auditSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CrmClientAudit, 'id'>) }))
        .sort((a, b) => (b.generatedAt || '').localeCompare(a.generatedAt || ''));
      const loadedTxs = txSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CrmCreditTx, 'id'>) }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      const loadedInqs = inqSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CrmInquiry, 'id'>) }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

      setProfiles(normalizedProfiles);
      setAudits(loadedAudits);
      setTransactions(loadedTxs);
      setInquiries(loadedInqs);

      if (normalizedProfiles.length > 0 && !selectedClientId) {
        setSelectedClientId(normalizedProfiles[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEs
            ? 'No se pudieron cargar los datos del CRM.'
            : 'Failed to load Client CRM data.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdminUser) {
      void loadCrmData();
    }
  }, [isAdminUser]);

  const selectedClient = useMemo(
    () => profiles.find((p) => p.id === selectedClientId) ?? null,
    [profiles, selectedClientId]
  );

  useEffect(() => {
    if (selectedClient) {
      setCustomCredits(String(selectedClient.creditsBalance));
      setPlanDraft(selectedClient.planTier);
      setCycleDraft(selectedClient.billingCycle);
      setAdminNotesDraft(selectedClient.adminNotes ?? '');
      setCreditReason('');
      setConfirmResetOpen(false);
    }
  }, [selectedClient?.id, selectedClient?.creditsBalance, selectedClient?.planTier]);

  const inquiryOwnerIds = useMemo(
    () => new Set(inquiries.filter((i) => i.status !== 'closed').map((i) => i.ownerId)),
    [inquiries]
  );

  const filteredProfiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return profiles.filter((p) => {
      if (filterMode === 'starter_free' && p.planTier !== 'starter_free') return false;
      if (filterMode === 'growth' && p.planTier !== 'growth') return false;
      if (filterMode === 'pro' && p.planTier !== 'pro') return false;
      if (filterMode === 'errors' && p.overrideStatus !== 'error_flagged' && !p.lastError) {
        return false;
      }
      if (filterMode === 'leads' && !inquiryOwnerIds.has(p.ownerId)) return false;
      if (filterMode === 'test' && !p.isTestAccount) return false;

      if (!q) return true;
      return (
        (p.brandName || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q) ||
        (p.displayName || '').toLowerCase().includes(q) ||
        (p.websiteUrl || '').toLowerCase().includes(q) ||
        p.ownerId.toLowerCase().includes(q)
      );
    });
  }, [profiles, searchTerm, filterMode, inquiryOwnerIds]);

  const selectedAudits = useMemo(
    () => (selectedClient ? audits.filter((a) => a.ownerId === selectedClient.ownerId) : []),
    [audits, selectedClient]
  );

  const selectedTransactions = useMemo(
    () => (selectedClient ? transactions.filter((tx) => tx.ownerId === selectedClient.ownerId) : []),
    [transactions, selectedClient]
  );

  const selectedInquiries = useMemo(
    () => (selectedClient ? inquiries.filter((i) => i.ownerId === selectedClient.ownerId) : []),
    [inquiries, selectedClient]
  );

  // Global CRM KPIs
  const kpis = useMemo(() => {
    const paidCount = profiles.filter((p) => p.planTier !== 'starter_free').length;
    const estMrr = profiles.reduce((acc, p) => acc + PLAN_LABELS[p.planTier].mrr, 0);
    const totalCredits = profiles.reduce((acc, p) => acc + (p.creditsBalance || 0), 0);
    const totalAuditsCount = audits.length;
    const activeErrors = profiles.filter(
      (p) => p.overrideStatus === 'error_flagged' || Boolean(p.lastError)
    ).length;
    const openLeads = inquiries.filter((i) => i.status !== 'closed').length;
    return { paidCount, estMrr, totalCredits, totalAuditsCount, activeErrors, openLeads };
  }, [profiles, audits, inquiries]);

  // Master Suite Actions
  const handleSetExactCredits = async (targetBalance: number, reasonText: string) => {
    if (!selectedClient) return;
    const clamped = Math.max(0, Math.min(10000, Math.trunc(targetBalance)));
    const delta = clamped - selectedClient.creditsBalance;
    if (delta === 0) return;

    setSavingAction(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'clientProfiles', selectedClient.id), {
        creditsBalance: clamped,
        updatedAt: now,
      });
      const label = (
        reasonText.trim() ||
        `Master Suite adjustment (${selectedClient.creditsBalance} → ${clamped})`
      ).slice(0, 160);
      const txPayload = {
        ownerId: selectedClient.ownerId,
        type: 'admin_adjustment',
        delta,
        balanceAfter: clamped,
        label,
        createdAt: now,
      };
      const txRef = await addDoc(collection(db, 'creditTransactions'), txPayload);
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === selectedClient.id ? { ...p, creditsBalance: clamped, updatedAt: now } : p
        )
      );
      setTransactions((prev) => [{ id: txRef.id, ...txPayload }, ...prev]);
      setCreditReason('');
      showToast(
        isEs
          ? `Créditos actualizados a ${clamped}.`
          : `Token balance updated to ${clamped} credits.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update credits.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleOverridePlan = async () => {
    if (!selectedClient) return;
    setSavingAction(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'clientProfiles', selectedClient.id), {
        planTier: planDraft,
        billingCycle: cycleDraft,
        updatedAt: now,
      });
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === selectedClient.id
            ? { ...p, planTier: planDraft, billingCycle: cycleDraft, updatedAt: now }
            : p
        )
      );
      showToast(
        isEs
          ? `Plan cambiado a ${PLAN_LABELS[planDraft].es}.`
          : `Plan updated to ${PLAN_LABELS[planDraft].en}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to override plan.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleClearErrorOverride = async (refundCredits = 0) => {
    if (!selectedClient) return;
    setSavingAction(true);
    try {
      const now = new Date().toISOString();
      const nextBalance = Math.min(10000, selectedClient.creditsBalance + refundCredits);
      await updateDoc(doc(db, 'clientProfiles', selectedClient.id), {
        lastError: '',
        overrideStatus: 'override_cleared',
        creditsBalance: nextBalance,
        updatedAt: now,
      });

      if (refundCredits > 0) {
        const txPayload = {
          ownerId: selectedClient.ownerId,
          type: 'admin_adjustment',
          delta: refundCredits,
          balanceAfter: nextBalance,
          label: 'Master Suite error override & credit refund',
          createdAt: now,
        };
        const txRef = await addDoc(collection(db, 'creditTransactions'), txPayload);
        setTransactions((prev) => [{ id: txRef.id, ...txPayload }, ...prev]);
      }

      setProfiles((prev) =>
        prev.map((p) =>
          p.id === selectedClient.id
            ? {
                ...p,
                lastError: '',
                overrideStatus: 'override_cleared',
                creditsBalance: nextBalance,
                updatedAt: now,
              }
            : p
        )
      );
      showToast(
        refundCredits > 0
          ? isEs
            ? `Error limpiado y +${refundCredits} créditos reembolsados.`
            : `Automated error cleared & +${refundCredits} credits refunded.`
          : isEs
            ? 'Error automático limpiado y estado restablecido.'
            : 'Automated error cleared and client access restored.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to override error.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveAdminNotes = async () => {
    if (!selectedClient) return;
    setSavingAction(true);
    try {
      const now = new Date().toISOString();
      const trimmed = adminNotesDraft.slice(0, 2000);
      await updateDoc(doc(db, 'clientProfiles', selectedClient.id), {
        adminNotes: trimmed,
        updatedAt: now,
      });
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === selectedClient.id ? { ...p, adminNotes: trimmed, updatedAt: now } : p
        )
      );
      showToast(isEs ? 'Notas CRM guardadas.' : 'CRM notes saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save notes.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleUpdateInquiryStatus = async (inquiryId: string, nextStatus: InquiryStatus) => {
    setSavingAction(true);
    try {
      await updateDoc(doc(db, 'consultingInquiries', inquiryId), { status: nextStatus });
      setInquiries((prev) =>
        prev.map((inq) => (inq.id === inquiryId ? { ...inq, status: nextStatus } : inq))
      );
      showToast(isEs ? 'Estado del lead actualizado.' : 'Consulting lead status updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update inquiry status.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleToggleTestAccount = async () => {
    if (!selectedClient) return;
    const nextFlag = !selectedClient.isTestAccount;
    setSavingAction(true);
    setError(null);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'clientProfiles', selectedClient.id), {
        isTestAccount: nextFlag,
        updatedAt: now,
      });
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === selectedClient.id ? { ...p, isTestAccount: nextFlag, updatedAt: now } : p
        )
      );
      setConfirmResetOpen(false);
      showToast(
        nextFlag
          ? isEs
            ? 'Cuenta marcada como cuenta de prueba.'
            : 'Account flagged as a Test Account.'
          : isEs
            ? 'Etiqueta de cuenta de prueba removida.'
            : 'Test Account flag removed.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update test account flag.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleResetTestAccountData = async () => {
    if (!selectedClient || !selectedClient.isTestAccount) return;
    setSavingAction(true);
    setError(null);
    try {
      const targetUid = selectedClient.ownerId;
      const auditsToDelete = audits.filter((a) => a.ownerId === targetUid);
      const txsToDelete = transactions.filter((tx) => tx.ownerId === targetUid);
      const inqsToDelete = inquiries.filter((i) => i.ownerId === targetUid);

      // 1. Delete all Client Hub audits, credit transactions, and consulting inquiries for this test UID
      await Promise.all([
        ...auditsToDelete.map((a) => deleteDoc(doc(db, 'clientAudits', a.id))),
        ...txsToDelete.map((tx) => deleteDoc(doc(db, 'creditTransactions', tx.id))),
        ...inqsToDelete.map((inq) => deleteDoc(doc(db, 'consultingInquiries', inq.id))),
      ]);

      // 2. Reset clientProfile back to pristine starter state while preserving test flag & immutable keys
      const now = new Date().toISOString();
      const cleanProfile: Omit<CrmClientProfile, 'id'> = {
        ownerId: selectedClient.ownerId,
        ...(selectedClient.email ? { email: selectedClient.email } : {}),
        ...(selectedClient.displayName ? { displayName: selectedClient.displayName } : {}),
        planTier: 'starter_free',
        billingCycle: 'monthly',
        creditsBalance: 3,
        totalAuditsRun: 0,
        brandName: '',
        websiteUrl: '',
        marketGeo: 'CO',
        language: selectedClient.language || 'es',
        checklistState: {},
        lastError: '',
        overrideStatus: 'normal',
        isTestAccount: true,
        ...(selectedClient.adminNotes ? { adminNotes: selectedClient.adminNotes } : {}),
        createdAt: selectedClient.createdAt,
        updatedAt: now,
      };
      await setDoc(doc(db, 'clientProfiles', selectedClient.id), cleanProfile);

      // 3. Record a single clean starting credit ledger row
      const freshTxPayload = {
        ownerId: targetUid,
        type: 'admin_adjustment',
        delta: 3,
        balanceAfter: 3,
        label: isEs
          ? 'Reinicio completo de cuenta de prueba (3 créditos iniciales)'
          : 'Test account full reset (3 fresh starter credits)',
        createdAt: now,
      };
      const freshTxRef = await addDoc(collection(db, 'creditTransactions'), freshTxPayload);

      // 4. Update local CRM state immediately
      setAudits((prev) => prev.filter((a) => a.ownerId !== targetUid));
      setInquiries((prev) => prev.filter((i) => i.ownerId !== targetUid));
      setTransactions((prev) => [
        { id: freshTxRef.id, ...freshTxPayload },
        ...prev.filter((tx) => tx.ownerId !== targetUid),
      ]);
      setProfiles((prev) =>
        prev.map((p) => (p.id === selectedClient.id ? { id: selectedClient.id, ...cleanProfile } : p))
      );
      setConfirmResetOpen(false);
      showToast(
        isEs
          ? `Cuenta reiniciada: ${auditsToDelete.length} auditorías, ${txsToDelete.length} movimientos y ${inqsToDelete.length} solicitudes eliminadas.`
          : `Test account wiped clean: ${auditsToDelete.length} audits, ${txsToDelete.length} transactions, and ${inqsToDelete.length} inquiries deleted.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset test account data.');
    } finally {
      setSavingAction(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-2xl py-12 text-center">
        <div className="apple-card p-10">
          <Sliders className="mx-auto h-8 w-8 text-[#0071E3]" />
          <h1 className="mt-4 text-[24px] font-semibold text-[#1D1D1F]">
            {isEs ? 'CRM de Clientes y Master Suite' : 'Client CRM & Master Suite'}
          </h1>
          <p className="mt-2 text-[14px] text-[#6E6E73]">
            {isEs
              ? 'Inicia sesión con tu cuenta de administrador para gestionar clientes, créditos, planes y anulaciones de errores.'
              : 'Sign in with your administrator Google account to manage Client Hub analytics, credits, plans, and error overrides.'}
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="apple-btn-primary mt-6 px-6 py-2.5 text-[14px]"
          >
            {isEs ? 'Iniciar sesión como administrador' : 'Sign in as Administrator'}
          </button>
        </div>
      </div>
    );
  }

  if (!isAdminUser) {
    return (
      <div className="mx-auto max-w-xl py-12 text-center">
        <div className="apple-card p-10">
          <ShieldAlert className="mx-auto h-8 w-8 text-[#D70015]" />
          <h2 className="mt-4 text-[20px] font-semibold text-[#1D1D1F]">
            {isEs ? 'Acceso restringido al administrador' : 'Administrator Access Only'}
          </h2>
          <p className="mt-2 text-[14px] text-[#6E6E73]">
            {isEs
              ? `Esta cuenta (${userEmail}) no tiene permisos de Master Suite.`
              : `Signed-in account (${userEmail}) does not have Master Suite permissions.`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1160px] space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
            {isEs ? 'CRM de Clientes y Master Suite' : 'Client CRM & Master Suite'}
          </h1>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            {isEs
              ? 'Control centralizado de clientes del Hub público, consumo de créditos, planes, contexto de negocio y corrección de errores.'
              : 'Centralized control over all public Client Hub accounts, token balances, acquired plans, business profiles, and automated error overrides.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={PUBLIC_HUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="apple-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-[13px]"
          >
            {isEs ? 'Abrir Hub Público' : 'Open Public Hub'}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadCrmData()}
            className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-[13px] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {isEs ? 'Actualizar datos' : 'Refresh CRM'}
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-2xl bg-[#34C759]/14 px-4 py-3 text-[13px] font-medium text-[#1D7A34]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-[#FF3B30]/10 px-4 py-3 text-[13px] font-medium text-[#C81E1E]">
          {error}
        </div>
      )}

      {/* 6 Global CRM KPI Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-6">
        {[
          {
            label: isEs ? 'Clientes Hub' : 'Hub Clients',
            value: String(profiles.length),
            sub: isEs ? 'Cuentas activas' : 'Registered',
          },
          {
            label: isEs ? 'Planes de pago' : 'Paid Plans',
            value: String(kpis.paidCount),
            sub: `~$${kpis.estMrr}/mo MRR`,
          },
          {
            label: isEs ? 'Auditorías totales' : 'Total Audits',
            value: String(kpis.totalAuditsCount),
            sub: isEs ? 'Ejecutadas' : 'Completed runs',
          },
          {
            label: isEs ? 'Tokens activos' : 'Tokens Left',
            value: String(kpis.totalCredits),
            sub: isEs ? 'Saldo global' : 'Across all users',
          },
          {
            label: isEs ? 'Leads consultoría' : 'DFY Leads',
            value: String(kpis.openLeads),
            sub: isEs ? 'Abiertos' : 'Open inquiries',
          },
          {
            label: isEs ? 'Alertas error' : 'Error Alerts',
            value: String(kpis.activeErrors),
            sub: isEs ? 'Requieren revisión' : 'Needs override',
            alert: kpis.activeErrors > 0,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`apple-card p-4 ${kpi.alert ? 'ring-2 ring-[#FF3B30]/30' : ''}`}
          >
            <p className="text-[11px] font-medium text-[#86868B]">{kpi.label}</p>
            <p
              className={`mt-1 text-[26px] font-semibold tracking-tight tabular-nums ${
                kpi.alert ? 'text-[#C81E1E]' : 'text-[#1D1D1F]'
              }`}
            >
              {kpi.value}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6E6E73]">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Filter & Search Bar */}
      <div className="apple-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              isEs
                ? 'Buscar por marca, correo, dominio o ID…'
                : 'Search by brand, email, domain, or UID…'
            }
            className="apple-input py-2.5 pl-10 pr-4 text-[13px]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', isEs ? 'Todos' : 'All'],
              ['starter_free', isEs ? 'Inicial' : 'Starter'],
              ['growth', isEs ? 'Crecimiento' : 'Growth'],
              ['pro', 'Pro'],
              ['test', isEs ? 'Pruebas' : 'Test'],
              ['errors', isEs ? 'Con errores' : 'Errors'],
              ['leads', isEs ? 'Leads' : 'Leads'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilterMode(mode)}
              className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition ${
                filterMode === mode
                  ? 'bg-[#1D1D1F] text-white'
                  : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Master-Detail Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Directory */}
        <div className="apple-card p-4 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between px-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1D1D1F]">
              <Users className="h-4 w-4 text-[#0071E3]" />
              {isEs ? 'Directorio de clientes' : 'Client Directory'} ({filteredProfiles.length})
            </span>
          </div>

          {loading && profiles.length === 0 ? (
            <div className="py-12 text-center">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#0071E3]" />
            </div>
          ) : filteredProfiles.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[#86868B]">
              {isEs ? 'No hay clientes en este filtro.' : 'No clients match this filter.'}
            </p>
          ) : (
            <div className="max-h-[680px] space-y-2 overflow-y-auto pr-1 soft-scroll">
              {filteredProfiles.map((client) => {
                const selected = client.id === selectedClientId;
                const hasErr =
                  client.overrideStatus === 'error_flagged' || Boolean(client.lastError);
                const planMeta = PLAN_LABELS[client.planTier];
                return (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => setSelectedClientId(client.id)}
                    className={`w-full rounded-2xl p-3.5 text-left transition ${
                      selected
                        ? 'bg-[#0071E3]/[0.07] ring-2 ring-[#0071E3]/40'
                        : 'bg-[#FAFAFC] ring-1 ring-black/[0.05] hover:bg-[#F5F5F7]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-[#1D1D1F]">
                          {client.brandName || client.displayName || client.email || client.id.slice(0, 10)}
                        </p>
                        <p className="truncate text-[11px] text-[#6E6E73]">
                          {client.email || client.websiteUrl || client.ownerId}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${planMeta.badge}`}
                      >
                        {isEs ? planMeta.es : planMeta.en}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E6E73] tabular-nums">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#0071E3]">
                        <Coins className="h-3 w-3" />
                        {client.creditsBalance} {isEs ? 'créditos' : 'credits'}
                      </span>
                      <span>
                        {client.totalAuditsRun} {isEs ? 'auditorías' : 'audits'}
                        {client.lastAuditScore !== undefined
                          ? ` · ${client.lastAuditScore.toFixed(1)}/100`
                          : ''}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {client.isTestAccount && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FF9F0A]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#9A4E00]">
                          <FlaskConical className="h-3 w-3" />
                          {isEs ? 'Cuenta de prueba' : 'Test Account'}
                        </span>
                      )}
                      {hasErr && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FF3B30]/12 px-2.5 py-0.5 text-[10px] font-semibold text-[#C81E1E]">
                          <AlertTriangle className="h-3 w-3" />
                          {isEs ? 'Error automático detectado' : 'Automated error flagged'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail & Master Suite Controls */}
        <div className="space-y-6 lg:col-span-8">
          {!selectedClient ? (
            <div className="apple-card p-12 text-center text-[14px] text-[#86868B]">
              {isEs
                ? 'Selecciona un cliente a la izquierda para ver sus analíticas y controles del Master Suite.'
                : 'Select a client from the directory to inspect analytics and Master Suite overrides.'}
            </div>
          ) : (
            <>
              {/* Client Summary Card */}
              <section className="apple-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[22px] font-semibold text-[#1D1D1F]">
                        {selectedClient.brandName || selectedClient.displayName || 'Unnamed Client'}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          PLAN_LABELS[selectedClient.planTier].badge
                        }`}
                      >
                        {isEs
                          ? PLAN_LABELS[selectedClient.planTier].es
                          : PLAN_LABELS[selectedClient.planTier].en}{' '}
                        · {selectedClient.billingCycle}
                      </span>
                      {selectedClient.isTestAccount && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FF9F0A]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#9A4E00]">
                          <FlaskConical className="h-3 w-3" />
                          {isEs ? 'Cuenta de prueba' : 'Test Account'}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[12px] text-[#6E6E73]">
                      {selectedClient.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5" />
                          {selectedClient.email}
                        </span>
                      )}
                      {selectedClient.websiteUrl && (
                        <a
                          href={selectedClient.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0071E3] hover:underline"
                        >
                          <Globe className="h-3.5 w-3.5" />
                          {selectedClient.websiteUrl.replace(/^https?:\/\//, '')}
                        </a>
                      )}
                      <span>
                        {selectedClient.marketGeo || 'US'} · {selectedClient.language.toUpperCase()}
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px] text-[#86868B]">UID: {selectedClient.ownerId}</span>
                </div>

                {/* Client Analytics Strip */}
                <div className="mt-5 grid gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl bg-[#F5F5F7] p-3.5">
                    <p className="text-[11px] text-[#6E6E73]">
                      {isEs ? 'Tokens restantes' : 'Tokens Left'}
                    </p>
                    <p className="mt-1 text-[24px] font-semibold text-[#0071E3] tabular-nums">
                      {selectedClient.creditsBalance}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F5F5F7] p-3.5">
                    <p className="text-[11px] text-[#6E6E73]">
                      {isEs ? 'Último puntaje IA' : 'Latest AI Score'}
                    </p>
                    <p className="mt-1 text-[24px] font-semibold text-[#1D1D1F] tabular-nums">
                      {selectedClient.lastAuditScore !== undefined
                        ? `${selectedClient.lastAuditScore.toFixed(1)}`
                        : '—'}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F5F5F7] p-3.5">
                    <p className="text-[11px] text-[#6E6E73]">
                      {isEs ? 'Preparación técnica' : 'Tech Readiness'}
                    </p>
                    <p className="mt-1 text-[24px] font-semibold text-[#1D1D1F] tabular-nums">
                      {selectedClient.lastTechnicalScore !== undefined
                        ? `${selectedClient.lastTechnicalScore}%`
                        : '—'}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F5F5F7] p-3.5">
                    <p className="text-[11px] text-[#6E6E73]">
                      {isEs ? 'Tareas completadas' : 'Checklist Done'}
                    </p>
                    <p className="mt-1 text-[24px] font-semibold text-[#1D7A34] tabular-nums">
                      {Object.values(selectedClient.checklistState || {}).filter(Boolean).length}
                    </p>
                  </div>
                </div>
              </section>

              {/* MASTER SUITE: Token Reset, Plan Override & Automated Error Recovery */}
              <section className="apple-card p-6 space-y-6">
                <div className="flex items-center gap-2">
                  <Sliders className="h-5 w-5 text-[#0071E3]" />
                  <div>
                    <h3 className="text-[17px] font-semibold text-[#1D1D1F]">
                      {isEs ? 'Master Suite — Controles de Anulación' : 'Master Suite — Override Controls'}
                    </h3>
                    <p className="text-[12px] text-[#6E6E73]">
                      {isEs
                        ? 'Reinicia tokens, ajusta planes adquiridos o limpia errores automáticos en tiempo real.'
                        : 'Reset token counts, override acquired plans, or clear automated pipeline errors immediately.'}
                    </p>
                  </div>
                </div>

                {/* 1. Token / Credit Reset & Adjustment */}
                <div className="rounded-2xl bg-[#FAFAFC] p-4 ring-1 ring-black/[0.05]">
                  <p className="text-[13px] font-semibold text-[#1D1D1F]">
                    {isEs ? 'Control de Tokens / Créditos' : 'Token / Credit Reset & Adjustment'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[
                      { label: isEs ? 'Reiniciar a 3' : 'Reset to 3', val: 3 },
                      { label: isEs ? 'Reiniciar a 10' : 'Reset to 10', val: 10 },
                      { label: isEs ? 'Reiniciar a 40' : 'Reset to 40', val: 40 },
                      {
                        label: isEs ? '+2 (Reembolso)' : '+2 (Refund)',
                        val: selectedClient.creditsBalance + 2,
                      },
                      {
                        label: '+10',
                        val: selectedClient.creditsBalance + 10,
                      },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={savingAction}
                        onClick={() =>
                          void handleSetExactCredits(
                            preset.val,
                            `Master Suite quick action: ${preset.label}`
                          )
                        }
                        className="apple-btn-secondary bg-white px-3.5 py-1.5 text-[12px] disabled:opacity-50"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 grid gap-2.5 sm:grid-cols-12">
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={customCredits}
                      onChange={(e) => setCustomCredits(e.target.value)}
                      className="apple-input bg-white px-3.5 py-2 text-[13px] ring-1 ring-black/[0.06] sm:col-span-3"
                      placeholder="Exact tokens"
                    />
                    <input
                      type="text"
                      value={creditReason}
                      onChange={(e) => setCreditReason(e.target.value)}
                      placeholder={
                        isEs
                          ? 'Motivo del ajuste (ej. reposición por error)…'
                          : 'Adjustment reason (e.g. refund for crawl timeout)…'
                      }
                      className="apple-input bg-white px-3.5 py-2 text-[13px] ring-1 ring-black/[0.06] sm:col-span-6"
                    />
                    <button
                      type="button"
                      disabled={savingAction || customCredits === ''}
                      onClick={() =>
                        void handleSetExactCredits(Number(customCredits), creditReason)
                      }
                      className="apple-btn-primary py-2 text-[13px] disabled:opacity-50 sm:col-span-3"
                    >
                      {isEs ? 'Aplicar saldo' : 'Set Balance'}
                    </button>
                  </div>
                </div>

                {/* 2. Plan Override */}
                <div className="rounded-2xl bg-[#FAFAFC] p-4 ring-1 ring-black/[0.05]">
                  <p className="text-[13px] font-semibold text-[#1D1D1F]">
                    {isEs ? 'Plan Adquirido y Ciclo' : 'Acquired Plan & Billing Override'}
                  </p>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                    <select
                      value={planDraft}
                      onChange={(e) => setPlanDraft(e.target.value as PlanTier)}
                      className="apple-input bg-white px-3.5 py-2 text-[13px] ring-1 ring-black/[0.06]"
                    >
                      <option value="starter_free">
                        {isEs ? 'Inicial Gratis ($0)' : 'Starter Free ($0)'}
                      </option>
                      <option value="growth">
                        {isEs ? 'Crecimiento ($39/mes)' : 'Growth ($39/mo)'}
                      </option>
                      <option value="pro">{isEs ? 'Pro ($99/mes)' : 'Pro ($99/mo)'}</option>
                    </select>
                    <select
                      value={cycleDraft}
                      onChange={(e) => setCycleDraft(e.target.value as BillingCycle)}
                      className="apple-input bg-white px-3.5 py-2 text-[13px] ring-1 ring-black/[0.06]"
                    >
                      <option value="monthly">{isEs ? 'Mensual' : 'Monthly'}</option>
                      <option value="annual">{isEs ? 'Anual' : 'Annual'}</option>
                    </select>
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => void handleOverridePlan()}
                      className="apple-btn-secondary bg-white py-2 text-[13px] font-semibold disabled:opacity-50"
                    >
                      {isEs ? 'Guardar plan' : 'Update Plan'}
                    </button>
                  </div>
                </div>

                {/* 3. Automated Error Override */}
                <div
                  className={`rounded-2xl p-4 ring-1 ${
                    selectedClient.lastError || selectedClient.overrideStatus === 'error_flagged'
                      ? 'bg-[#FF3B30]/[0.06] ring-[#FF3B30]/25'
                      : 'bg-[#34C759]/[0.06] ring-[#34C759]/20'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {selectedClient.lastError ||
                      selectedClient.overrideStatus === 'error_flagged' ? (
                        <AlertTriangle className="h-4 w-4 text-[#C81E1E]" />
                      ) : (
                        <ShieldCheck className="h-4 w-4 text-[#1D7A34]" />
                      )}
                      <p className="text-[13px] font-semibold text-[#1D1D1F]">
                        {isEs
                          ? 'Anulación de Errores Automáticos'
                          : 'Automated Error Override & Recovery'}
                      </p>
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#6E6E73]">
                      {selectedClient.overrideStatus || 'normal'}
                    </span>
                  </div>

                  <p className="mt-2 text-[13px] text-[#424245]">
                    {selectedClient.lastError
                      ? selectedClient.lastError
                      : isEs
                        ? 'Sin errores automatizados activos para esta cuenta.'
                        : 'No active automated errors recorded for this account.'}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => void handleClearErrorOverride(0)}
                      className="apple-btn-secondary inline-flex items-center gap-1.5 bg-white px-4 py-2 text-[12px]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {isEs ? 'Limpiar error y restablecer' : 'Clear Error & Restore'}
                    </button>
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => void handleClearErrorOverride(2)}
                      className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-[12px]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {isEs
                        ? 'Limpiar error + Reembolsar 2 créditos'
                        : 'Clear Error + Refund 2 Credits'}
                    </button>
                  </div>
                </div>

                {/* 4. Test Account Flag & Full Client Hub Data Reset */}
                <div
                  className={`rounded-2xl p-4 ring-1 ${
                    selectedClient.isTestAccount
                      ? 'bg-[#FF9F0A]/[0.08] ring-[#FF9F0A]/30'
                      : 'bg-[#FAFAFC] ring-black/[0.06]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FlaskConical
                        className={`h-4 w-4 ${
                          selectedClient.isTestAccount ? 'text-[#9A4E00]' : 'text-[#6E6E73]'
                        }`}
                      />
                      <p className="text-[13px] font-semibold text-[#1D1D1F]">
                        {isEs
                          ? 'Cuenta de Prueba y Reinicio Total del Client Hub'
                          : 'Test Account Flag & Full Client Hub Reset'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => void handleToggleTestAccount()}
                      className={`rounded-full px-3.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                        selectedClient.isTestAccount
                          ? 'bg-[#FF9F0A]/20 text-[#9A4E00] hover:bg-[#FF9F0A]/30'
                          : 'bg-white text-[#1D1D1F] ring-1 ring-black/[0.08] hover:bg-[#F5F5F7]'
                      }`}
                    >
                      {selectedClient.isTestAccount
                        ? isEs
                          ? 'Quitar marca de prueba'
                          : 'Unflag Test Account'
                        : isEs
                          ? 'Marcar como cuenta de prueba'
                          : 'Flag as Test Account'}
                    </button>
                  </div>

                  <p className="mt-2 text-[12px] leading-relaxed text-[#6E6E73]">
                    {selectedClient.isTestAccount
                      ? isEs
                        ? 'Esta cuenta está marcada como cuenta de prueba. Puedes borrar todas sus auditorías, movimientos de créditos, solicitudes, perfil de negocio y checklist para volverla al estado inicial (Inicial Gratis · 3 créditos).'
                        : 'This account is flagged as a Test Account. You can wipe all of its Client Hub audits, credit ledger history, consulting inquiries, business profile, and checklist back to a brand-new state (Starter Free · 3 credits).'
                      : isEs
                        ? 'Marca esta cuenta como cuenta de prueba para habilitar el reinicio total de datos del Client Hub (bloqueado por seguridad en clientes reales).'
                        : 'Flag this account as a Test Account to enable full Client Hub data resets (locked by default to protect real client records).'}
                  </p>

                  {selectedClient.isTestAccount && (
                    <div className="mt-3">
                      {!confirmResetOpen ? (
                        <button
                          type="button"
                          disabled={savingAction}
                          onClick={() => setConfirmResetOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#FF3B30] px-4 py-2 text-[12px] font-semibold text-white shadow-xs transition hover:bg-[#D70015] disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {isEs
                            ? 'Reiniciar todos los datos del Client Hub'
                            : 'Reset All Client Hub Data'}
                        </button>
                      ) : (
                        <div className="rounded-xl bg-white p-3.5 ring-1 ring-[#FF3B30]/30">
                          <p className="text-[12px] font-medium text-[#1D1D1F]">
                            {isEs
                              ? `¿Confirmas borrar ${selectedAudits.length} auditoría(s), ${selectedTransactions.length} movimiento(s) de crédito, ${selectedInquiries.length} solicitud(es), checklist e información de negocio de ${selectedClient.email || selectedClient.brandName || 'esta cuenta'}? Se restaurará a Inicial Gratis con 3 créditos.`
                              : `Confirm wiping ${selectedAudits.length} audit(s), ${selectedTransactions.length} credit transaction(s), ${selectedInquiries.length} inquiry(ies), checklist, and business info for ${selectedClient.email || selectedClient.brandName || 'this account'}? Plan will reset to Starter Free with 3 credits.`}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={savingAction}
                              onClick={() => void handleResetTestAccountData()}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#FF3B30] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#D70015] disabled:opacity-50"
                            >
                              {savingAction ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              {isEs ? 'Sí, borrar y reiniciar todo' : 'Yes, Wipe & Reset Everything'}
                            </button>
                            <button
                              type="button"
                              disabled={savingAction}
                              onClick={() => setConfirmResetOpen(false)}
                              className="apple-btn-secondary px-4 py-1.5 text-[12px]"
                            >
                              {isEs ? 'Cancelar' : 'Cancel'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* Business Profile Captured from Onboarding + Internal Admin Notes */}
              <div className="grid gap-6 md:grid-cols-2">
                <section className="apple-card p-6">
                  <h3 className="text-[15px] font-semibold text-[#1D1D1F]">
                    {isEs ? 'Información del Negocio' : 'Client Business Information'}
                  </h3>
                  {selectedClient.businessContext ? (
                    <dl className="mt-3 space-y-2.5 text-[12px]">
                      {(
                        [
                          [
                            isEs ? 'Productos / Servicios' : 'Products / Services',
                            selectedClient.businessContext.productsServices,
                          ],
                          [
                            isEs ? 'Audiencia objetivo' : 'Target Audience',
                            selectedClient.businessContext.targetAudience,
                          ],
                          [
                            isEs ? 'Ubicación' : 'Geography',
                            selectedClient.businessContext.geography,
                          ],
                          [
                            isEs ? 'Diferenciador' : 'Differentiator',
                            selectedClient.businessContext.differentiator,
                          ],
                          [
                            isEs ? 'Objetivos' : 'Business Goals',
                            selectedClient.businessContext.businessGoals,
                          ],
                        ] as const
                      ).map(([label, val]) => (
                        <div key={label} className="rounded-xl bg-[#F5F5F7] p-3">
                          <dt className="font-semibold text-[#6E6E73]">{label}</dt>
                          <dd className="mt-0.5 text-[#1D1D1F]">{val || '—'}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="mt-3 text-[13px] text-[#86868B]">
                      {isEs
                        ? 'El cliente aún no ha completado su cuestionario de negocio.'
                        : 'Client has not completed the business discovery questionnaire yet.'}
                    </p>
                  )}
                </section>

                <section className="apple-card flex flex-col justify-between p-6">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#1D1D1F]">
                      {isEs ? 'Notas Privadas de CRM' : 'Private Admin CRM Notes'}
                    </h3>
                    <p className="mt-1 text-[12px] text-[#86868B]">
                      {isEs
                        ? 'Solo visibles para ti en el Master Suite.'
                        : 'Only visible to you inside the Master Suite.'}
                    </p>
                    <textarea
                      rows={6}
                      value={adminNotesDraft}
                      onChange={(e) => setAdminNotesDraft(e.target.value)}
                      placeholder={
                        isEs
                          ? 'Registra seguimiento comercial, acuerdos de retainer o incidencias…'
                          : 'Track sales outreach, retainer potential, or support resolutions…'
                      }
                      className="apple-input mt-3 px-4 py-3 text-[13px]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() => void handleSaveAdminNotes()}
                    className="apple-btn-secondary mt-3 w-full py-2.5 text-[13px]"
                  >
                    {isEs ? 'Guardar notas CRM' : 'Save CRM Notes'}
                  </button>
                </section>
              </div>

              {/* Client Audits, Credit Ledger & Consulting Inquiries */}
              <div className="grid gap-6 md:grid-cols-2">
                <section className="apple-card p-6">
                  <h3 className="text-[15px] font-semibold text-[#1D1D1F]">
                    {isEs ? 'Auditorías del cliente' : 'Client Audits'} ({selectedAudits.length})
                  </h3>
                  {selectedAudits.length === 0 ? (
                    <p className="mt-3 text-[13px] text-[#86868B]">
                      {isEs ? 'Sin auditorías aún.' : 'No audits run yet.'}
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {selectedAudits.slice(0, 6).map((a) => {
                        const score =
                          a.authorityScores.find((s) => s.isClient)?.authorityIndex ?? 0;
                        return (
                          <div
                            key={a.id}
                            className="rounded-xl bg-[#FAFAFC] p-3 text-[12px] ring-1 ring-black/[0.05]"
                          >
                            <div className="flex items-center justify-between font-semibold text-[#1D1D1F]">
                              <span>{a.clientBrand}</span>
                              <span className="tabular-nums text-[#0071E3]">
                                {score.toFixed(1)}/100
                              </span>
                            </div>
                            <p className="mt-0.5 text-[#6E6E73]">
                              {new Date(a.generatedAt).toLocaleString()} · {a.totalKeywords}{' '}
                              keywords · -{a.creditsSpent} cr
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="apple-card p-6">
                  <h3 className="text-[15px] font-semibold text-[#1D1D1F]">
                    {isEs ? 'Historial de tokens' : 'Credit Ledger'} ({selectedTransactions.length})
                  </h3>
                  {selectedTransactions.length === 0 ? (
                    <p className="mt-3 text-[13px] text-[#86868B]">
                      {isEs ? 'Sin movimientos.' : 'No transactions yet.'}
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {selectedTransactions.slice(0, 8).map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-[#FAFAFC] px-3 py-2.5 text-[12px]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#1D1D1F]">{tx.label}</p>
                            <p className="text-[11px] text-[#86868B]">
                              {new Date(tx.createdAt).toLocaleDateString()} · bal {tx.balanceAfter}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 font-semibold tabular-nums ${
                              tx.delta >= 0 ? 'text-[#1D7A34]' : 'text-[#6E6E73]'
                            }`}
                          >
                            {tx.delta >= 0 ? `+${tx.delta}` : tx.delta}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Consulting Inquiries Pipeline for this Client (or Global) */}
              {(selectedInquiries.length > 0 || inquiries.length > 0) && (
                <section className="apple-card p-6">
                  <h3 className="text-[15px] font-semibold text-[#1D1D1F]">
                    {isEs
                      ? 'Solicitudes de Consultoría (Done-For-You)'
                      : 'Done-For-You Consulting Requests'}{' '}
                    ({inquiries.length})
                  </h3>
                  <div className="mt-3 space-y-2.5">
                    {inquiries.map((inq) => (
                      <div
                        key={inq.id}
                        className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-[#FAFAFC] p-4 ring-1 ring-black/[0.05]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold text-[#1D1D1F]">
                            {inq.brandName}{' '}
                            <span className="font-normal text-[#6E6E73]">· {inq.contactEmail}</span>
                          </p>
                          <p className="mt-1 text-[12px] text-[#6E6E73]">
                            {inq.focusAreas.join(' · ')}
                          </p>
                          {inq.notes && (
                            <p className="mt-1 text-[12px] text-[#1D1D1F]">“{inq.notes}”</p>
                          )}
                        </div>
                        <select
                          value={inq.status}
                          disabled={savingAction}
                          onChange={(e) =>
                            void handleUpdateInquiryStatus(inq.id, e.target.value as InquiryStatus)
                          }
                          className="apple-input w-auto bg-white px-3 py-1.5 text-[12px] font-medium ring-1 ring-black/[0.08]"
                        >
                          <option value="submitted">{isEs ? 'Recibido' : 'Submitted'}</option>
                          <option value="contacted">{isEs ? 'Contactado' : 'Contacted'}</option>
                          <option value="in_progress">{isEs ? 'En progreso' : 'In Progress'}</option>
                          <option value="closed">{isEs ? 'Cerrado' : 'Closed'}</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
