import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Globe,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AuditedKeyword,
  BusinessContext,
  CompetitorProfile,
  HighLevelAuditResponse,
  LLMEngine,
  SearchIntent,
  UploadedAsset,
  ValidationCategory,
} from './types';

export type WizardStep = 1 | 2 | 3 | 4 | 5;

const STEP_LABELS: { step: WizardStep; title: string }[] = [
  { step: 1, title: 'Client' },
  { step: 2, title: 'Competitors' },
  { step: 3, title: 'Business' },
  { step: 4, title: 'Validate' },
  { step: 5, title: 'Report' },
];

const ALL_ENGINES: { id: LLMEngine; label: string }[] = [
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'perplexity', label: 'Perplexity' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'claude', label: 'Claude' },
];

const GOALS = [
  'Win non-branded AI discovery',
  'Outrank key competitors',
  'Expand into new service topics',
  'Protect brand authority',
];

const ACCEPTED_ASSET_TYPES = '.txt,.md,.markdown,.html,.htm,.csv,.json,.xml';

export function WizardStepper({
  currentStep,
  maxReachedStep,
  onSelectStep,
}: {
  currentStep: WizardStep;
  maxReachedStep: WizardStep;
  onSelectStep: (step: WizardStep) => void;
}) {
  return (
    <div className="mb-8 flex items-center justify-center">
      <ol className="flex flex-wrap items-center gap-1.5 rounded-full bg-white px-2.5 py-1.5 shadow-xs ring-1 ring-black/[0.06] sm:gap-2">
        {STEP_LABELS.map((item, index) => {
          const isCurrent = item.step === currentStep;
          const isCompleted = item.step < currentStep;
          const isClickable = item.step <= maxReachedStep && item.step !== currentStep;
          return (
            <li key={item.step} className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onSelectStep(item.step)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium transition ${
                  isCurrent
                    ? 'bg-[#1D1D1F] text-white'
                    : isCompleted
                      ? 'text-[#1D1D1F] hover:bg-[#F5F5F7]'
                      : 'cursor-default text-[#AEAEB2]'
                }`}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold ${
                    isCurrent
                      ? 'bg-white/20 text-white'
                      : isCompleted
                        ? 'bg-[#34C759] text-white'
                        : 'bg-[#E8E8ED] text-[#86868B]'
                  }`}
                >
                  {isCompleted ? <Check className="h-2.5 w-2.5 stroke-[3]" /> : item.step}
                </span>
                <span>{item.title}</span>
              </button>
              {index < STEP_LABELS.length - 1 && (
                <span className="hidden h-px w-3 bg-black/10 sm:inline-block" />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ========================= STEP 1: CLIENT & LINKS ========================= */

interface Step1ClientProps {
  clientBrand: string;
  setClientBrand: (v: string) => void;
  websiteUrl: string;
  setWebsiteUrl: (v: string) => void;
  extraLinksText: string;
  setExtraLinksText: (v: string) => void;
  geo: string;
  setGeo: (v: string) => void;
  language: string;
  setLanguage: (v: string) => void;
  maxPages: number;
  setMaxPages: (v: number) => void;
  assets: UploadedAsset[];
  setAssets: React.Dispatch<React.SetStateAction<UploadedAsset[]>>;
  pastedText: string;
  setPastedText: (v: string) => void;
  onLoadSample: () => void;
  onNext: () => void;
}

export function Step1Client({
  clientBrand,
  setClientBrand,
  websiteUrl,
  setWebsiteUrl,
  extraLinksText,
  setExtraLinksText,
  geo,
  setGeo,
  language,
  setLanguage,
  maxPages,
  setMaxPages,
  assets,
  setAssets,
  pastedText,
  setPastedText,
  onLoadSample,
  onNext,
}: Step1ClientProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [showCopyBox, setShowCopyBox] = useState(Boolean(pastedText.trim()));
  const [fileError, setFileError] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setFileError(null);
    const loaded: UploadedAsset[] = [];
    for (const file of Array.from(files).slice(0, 10)) {
      if (file.size > 500_000) {
        setFileError(`"${file.name}" exceeds the 500 KB file limit.`);
        continue;
      }
      const content = await file.text();
      loaded.push({ name: file.name, content, sizeBytes: file.size });
    }
    setAssets((prev) => [...prev, ...loaded].slice(0, 10));
  };

  const canContinue = clientBrand.trim().length > 0;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-7 text-center">
        <p className="text-[12px] font-semibold tracking-wide text-[#0071E3] uppercase">
          Step 1 of 5
        </p>
        <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[34px]">
          Tell us about the client
        </h1>
        <p className="mt-2 text-[15px] text-[#6E6E73]">
          Start with the brand name, primary website, and any brand assets you want analyzed.
        </p>
      </div>

      <div className="apple-card space-y-5 p-7 sm:p-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="step1-brand"
              className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]"
            >
              Client brand name
            </label>
            <input
              id="step1-brand"
              type="text"
              maxLength={100}
              value={clientBrand}
              onChange={(e) => setClientBrand(e.target.value)}
              placeholder="e.g. Nidho"
              className="apple-input px-4 py-3 text-[15px]"
            />
          </div>

          <div>
            <label
              htmlFor="step1-url"
              className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]"
            >
              Official website URL
            </label>
            <div className="relative">
              <Globe className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
              <input
                id="step1-url"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://nidhoplayground.com"
                className="apple-input py-3 pr-4 pl-10 text-[15px]"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]">
              Target market
            </label>
            <select
              value={geo}
              onChange={(e) => setGeo(e.target.value)}
              className="apple-input px-3.5 py-2.5 text-[14px]"
            >
              <option value="CO">Colombia (CO)</option>
              <option value="US">United States (US)</option>
              <option value="MX">Mexico (MX)</option>
              <option value="ES">Spain (ES)</option>
              <option value="AR">Argentina (AR)</option>
              <option value="CL">Chile (CL)</option>
              <option value="GB">United Kingdom (GB)</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]">
              Primary language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="apple-input px-3.5 py-2.5 text-[14px]"
            >
              <option value="es">Spanish</option>
              <option value="en">English</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]">
              Site scan depth
            </label>
            <select
              value={maxPages}
              onChange={(e) => setMaxPages(Number(e.target.value))}
              className="apple-input px-3.5 py-2.5 text-[14px]"
            >
              <option value={5}>Quick (up to 5 pages)</option>
              <option value={15}>Standard (up to 15 pages)</option>
              <option value={25}>Deep (up to 25 pages)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]">
            Additional client links (optional — Instagram, LinkedIn, press, landing pages)
          </label>
          <input
            type="text"
            value={extraLinksText}
            onChange={(e) => setExtraLinksText(e.target.value)}
            placeholder="https://instagram.com/brand, https://linkedin.com/company/brand"
            className="apple-input px-3.5 py-2.5 text-[13px]"
          />
        </div>

        {/* Client Assets */}
        <div className="border-t border-black/[0.06] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-medium text-[#1D1D1F]">
                Brand assets &amp; documents
              </p>
              <p className="text-[12px] text-[#86868B]">
                Optional pitch decks, product sheets, or messaging copy (.md, .txt, .html, .csv, .json)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                multiple
                accept={ACCEPTED_ASSET_TYPES}
                className="hidden"
                onChange={(e) => {
                  void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="apple-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px]"
              >
                <Paperclip className="h-3.5 w-3.5 text-[#6E6E73]" />
                Upload files
              </button>
              <button
                type="button"
                onClick={() => setShowCopyBox((prev) => !prev)}
                className="rounded-full px-3 py-1.5 text-[12px] font-medium text-[#0071E3] hover:bg-[#0071E3]/8"
              >
                {showCopyBox ? 'Hide copy' : 'Paste copy'}
              </button>
            </div>
          </div>

          {fileError && (
            <p className="mt-2 text-[12px] text-[#C81E1E]">{fileError}</p>
          )}

          {assets.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {assets.map((asset, idx) => (
                <span
                  key={`${asset.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1 text-[12px] text-[#1D1D1F]"
                >
                  <FileText className="h-3.5 w-3.5 text-[#0071E3]" />
                  <span className="max-w-[180px] truncate">{asset.name}</span>
                  <button
                    type="button"
                    onClick={() => setAssets((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-full p-0.5 text-[#86868B] hover:text-[#1D1D1F]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {showCopyBox && (
            <textarea
              rows={3}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste brochure text, brand positioning, or service descriptions…"
              className="apple-input mt-3 p-3.5 text-[13px] leading-relaxed"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-5">
          <button
            type="button"
            onClick={onLoadSample}
            className="text-[13px] font-medium text-[#6E6E73] transition hover:text-[#1D1D1F]"
          >
            Load sample client (Nidho Playground)
          </button>
          <button
            type="button"
            disabled={!canContinue}
            onClick={onNext}
            className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 text-[14px] disabled:opacity-40"
          >
            Continue to Competitors
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* =================== STEP 2: COMPETITORS & LINK DISCOVERY =================== */

interface Step2CompetitorsProps {
  competitors: CompetitorProfile[];
  setCompetitors: React.Dispatch<React.SetStateAction<CompetitorProfile[]>>;
  onDiscoverCompetitors: (names: { name: string; url: string }[]) => Promise<void>;
  onBack: () => void;
  onNext: () => void;
}

export function Step2Competitors({
  competitors,
  setCompetitors,
  onDiscoverCompetitors,
  onBack,
  onNext,
}: Step2CompetitorsProps) {
  const [newCompInput, setNewCompInput] = useState('');

  const handleAddCompetitors = () => {
    const rawNames = newCompInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!rawNames.length) return;
    setCompetitors((prev) => {
      const existing = new Set(prev.map((c) => c.name.toLowerCase()));
      const additions: CompetitorProfile[] = rawNames
        .filter((name) => !existing.has(name.toLowerCase()))
        .map((name) => ({
          name,
          url: '',
          verified: false,
          title: name,
          description: '',
          keyLinks: [],
          wikidataQid: null,
          wikidataUrl: null,
        }));
      return [...prev, ...additions].slice(0, 8);
    });
    setNewCompInput('');
  };

  const handleUrlChange = (index: number, url: string) => {
    setCompetitors((prev) =>
      prev.map((item, i) => (i === index ? { ...item, url, verified: false } : item))
    );
  };

  const canContinue = competitors.length > 0;
  const anyUnverified = competitors.some((c) => !c.verified);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-7 text-center">
        <p className="text-[12px] font-semibold tracking-wide text-[#0071E3] uppercase">
          Step 2 of 5
        </p>
        <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[34px]">
          Map your competitors
        </h1>
        <p className="mt-2 text-[15px] text-[#6E6E73]">
          Add competitor names and let us extract and verify their websites and key pages from the web.
        </p>
      </div>

      <div className="apple-card space-y-5 p-7 sm:p-8">
        <div>
          <label
            htmlFor="add-competitor-input"
            className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]"
          >
            Add competitors (comma-separated)
          </label>
          <div className="flex gap-2">
            <input
              id="add-competitor-input"
              type="text"
              value={newCompInput}
              onChange={(e) => setNewCompInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCompetitors();
                }
              }}
              placeholder="e.g. Compensar, Divercity, Mundo Aventura"
              className="apple-input flex-1 px-4 py-2.5 text-[14px]"
            />
            <button
              type="button"
              onClick={handleAddCompetitors}
              className="apple-btn-secondary inline-flex shrink-0 items-center gap-1.5 px-4 py-2.5 text-[13px]"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>
        </div>

        {/* Auto-discover button */}
        {competitors.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F5F5F7] px-4 py-3">
            <div className="text-[13px] text-[#424245]">
              <strong className="font-semibold text-[#1D1D1F]">{competitors.length}</strong>{' '}
              competitor{competitors.length === 1 ? '' : 's'} listed
              {anyUnverified
                ? ' — extract their official links automatically.'
                : ' — websites verified.'}
            </div>
            <button
              type="button"
              onClick={() =>
                void onDiscoverCompetitors(competitors.map((c) => ({ name: c.name, url: c.url })))
              }
              className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {anyUnverified ? 'Extract Websites from Web' : 'Re-scan Websites'}
            </button>
          </div>
        )}

        {/* Competitor Cards */}
        <div className="space-y-3">
          {competitors.map((comp, idx) => (
            <div
              key={`${comp.name}-${idx}`}
              className="rounded-2xl border border-black/[0.06] bg-[#FAFAFC] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-semibold text-[#1D1D1F]">{comp.name}</h3>
                    {comp.verified ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#1D7A34]">
                        <CheckCircle2 className="h-3 w-3" />
                        Verified site
                      </span>
                    ) : (
                      <span className="rounded-full bg-black/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#6E6E73]">
                        Pending lookup
                      </span>
                    )}
                    {comp.wikidataQid && comp.wikidataUrl && (
                      <a
                        href={comp.wikidataUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-[#0071E3]/10 px-2 py-0.5 text-[11px] font-medium text-[#0071E3] hover:underline"
                      >
                        Entity {comp.wikidataQid}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </div>
                  {comp.description && (
                    <p className="mt-1 line-clamp-2 text-[12px] text-[#6E6E73]">
                      {comp.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setCompetitors((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove ${comp.name}`}
                  className="rounded-full p-1.5 text-[#86868B] hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3">
                <div className="relative">
                  <Globe className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                  <input
                    type="url"
                    value={comp.url}
                    onChange={(e) => handleUrlChange(idx, e.target.value)}
                    placeholder="Official website URL (auto-filled or enter manually)"
                    className="w-full rounded-xl bg-white py-2 pr-3 pl-9 text-[13px] text-[#1D1D1F] ring-1 ring-black/[0.07] outline-none focus:ring-2 focus:ring-[#0071E3]/40"
                  />
                </div>
                {comp.keyLinks.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {comp.keyLinks.map((link) => {
                      let pathLabel = link;
                      try {
                        pathLabel = new URL(link).pathname;
                      } catch {
                        // keep raw
                      }
                      return (
                        <a
                          key={link}
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] text-[#6E6E73] ring-1 ring-black/[0.06] hover:text-[#0071E3]"
                        >
                          {pathLabel}
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}

          {competitors.length === 0 && (
            <div className="rounded-2xl border border-dashed border-black/15 p-8 text-center text-[13px] text-[#86868B]">
              Add at least one competitor above to compare brand authority.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-black/[0.06] pt-5">
          <button
            type="button"
            onClick={onBack}
            className="apple-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <button
            type="button"
            disabled={!canContinue}
            onClick={onNext}
            className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 text-[14px] disabled:opacity-40"
          >
            Continue to Business Context
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== STEP 3: BUSINESS DISCOVERY QUESTIONS ==================== */

interface Step3BusinessProps {
  clientBrand: string;
  businessContext: BusinessContext;
  setBusinessContext: React.Dispatch<React.SetStateAction<BusinessContext>>;
  selectedEngines: LLMEngine[];
  toggleEngine: (engine: LLMEngine) => void;
  onBack: () => void;
  onRunHighLevelAudit: () => void;
}

export function Step3Business({
  clientBrand,
  businessContext,
  setBusinessContext,
  selectedEngines,
  toggleEngine,
  onBack,
  onRunHighLevelAudit,
}: Step3BusinessProps) {
  const updateField = (field: keyof BusinessContext, value: string) => {
    setBusinessContext((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-7 text-center">
        <p className="text-[12px] font-semibold tracking-wide text-[#0071E3] uppercase">
          Step 3 of 5
        </p>
        <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[34px]">
          Understand the business
        </h1>
        <p className="mt-2 text-[15px] text-[#6E6E73]">
          A few quick questions about <strong className="font-medium text-[#1D1D1F]">{clientBrand || 'your client'}</strong> so we can separate core commercial topics from off-topic or proprietary terms.
        </p>
      </div>

      <div className="apple-card space-y-5 p-7 sm:p-8">
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]">
            1. What core products or services do customers actually buy?
          </label>
          <textarea
            rows={2}
            value={businessContext.productsServices}
            onChange={(e) => updateField('productsServices', e.target.value)}
            placeholder="e.g. Fiestas infantiles, playground por horas, cafetería familiar, talleres para niños"
            className="apple-input p-3.5 text-[14px]"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]">
              2. Who is the ideal customer?
            </label>
            <input
              type="text"
              value={businessContext.targetAudience}
              onChange={(e) => updateField('targetAudience', e.target.value)}
              placeholder="e.g. Familias con niños de 1 a 8 años"
              className="apple-input px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]">
              3. Primary city, region, or market
            </label>
            <input
              type="text"
              value={businessContext.geography}
              onChange={(e) => updateField('geography', e.target.value)}
              placeholder="e.g. Bogotá, Colombia"
              className="apple-input px-3.5 py-2.5 text-[14px]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]">
            4. What differentiates {clientBrand || 'the brand'} from competitors?
          </label>
          <input
            type="text"
            value={businessContext.differentiators}
            onChange={(e) => updateField('differentiators', e.target.value)}
            placeholder="e.g. Espacios diseñados para crianza respetuosa, salones privados, café de especialidad"
            className="apple-input px-3.5 py-2.5 text-[14px]"
          />
        </div>

        <div>
          <span className="mb-2 block text-[13px] font-medium text-[#1D1D1F]">
            5. Priority goal for AI search
          </span>
          <div className="flex flex-wrap gap-2">
            {GOALS.map((goal) => {
              const active = businessContext.primaryGoal === goal;
              return (
                <button
                  key={goal}
                  type="button"
                  onClick={() => updateField('primaryGoal', goal)}
                  className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition ${
                    active
                      ? 'bg-[#0071E3] text-white'
                      : 'bg-[#F5F5F7] text-[#424245] hover:bg-[#E8E8ED]'
                  }`}
                >
                  {goal}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-black/[0.06] pt-4">
          <span className="mb-2 block text-[12px] font-medium text-[#6E6E73]">
            AI answer engines to benchmark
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
                      : 'bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E8E8ED]'
                  }`}
                >
                  {engine.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-black/[0.06] pt-5">
          <button
            type="button"
            onClick={onBack}
            className="apple-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <button
            type="button"
            onClick={onRunHighLevelAudit}
            className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 text-[14px]"
          >
            Run High-Level Keyword Audit
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============= STEP 4: HIGH-LEVEL KEYWORD AUDIT & VALIDATION ============= */

interface Step4ValidateProps {
  auditResult: HighLevelAuditResponse | null;
  candidates: AuditedKeyword[];
  setCandidates: React.Dispatch<React.SetStateAction<AuditedKeyword[]>>;
  selectedKeywords: Set<string>;
  setSelectedKeywords: React.Dispatch<React.SetStateAction<Set<string>>>;
  onImportCsv: (file: File) => Promise<void>;
  onBack: () => void;
  onGenerateFinalReport: () => void;
}

const VALIDATION_TABS: {
  id: ValidationCategory | 'all';
  label: string;
  helper: string;
}[] = [
  {
    id: 'core_service',
    label: 'Core Service & Product',
    helper: 'Aligned with what your client sells and how customers search.',
  },
  {
    id: 'proprietary',
    label: 'Proprietary Terms',
    helper: 'Client-specific brand or room/product names — exclude for a non-branded category audit, or keep for branded monitoring.',
  },
  {
    id: 'off_topic',
    label: 'Off-Topic / Editorial',
    helper: 'Terms from blog articles or non-service copy — review and confirm if any belong in your audit.',
  },
  {
    id: 'all',
    label: 'All',
    helper: 'View every discovered keyword across all validation groups.',
  },
];

export function Step4ValidateKeywords({
  auditResult,
  candidates,
  setCandidates,
  selectedKeywords,
  setSelectedKeywords,
  onImportCsv,
  onBack,
  onGenerateFinalReport,
}: Step4ValidateProps) {
  const [bucketTab, setBucketTab] = useState<ValidationCategory | 'all'>('core_service');
  const [searchFilter, setSearchFilter] = useState('');
  const [showPages, setShowPages] = useState(false);
  const [newKw, setNewKw] = useState('');
  const [newIntent, setNewIntent] = useState<SearchIntent>('commercial');
  const csvRef = useRef<HTMLInputElement | null>(null);

  const counts = {
    core_service: candidates.filter((c) => c.validationCategory === 'core_service').length,
    proprietary: candidates.filter((c) => c.validationCategory === 'proprietary').length,
    off_topic: candidates.filter((c) => c.validationCategory === 'off_topic').length,
    all: candidates.length,
  };

  const visibleCandidates = candidates.filter((item) => {
    if (bucketTab !== 'all' && item.validationCategory !== bucketTab) return false;
    if (searchFilter.trim()) {
      return item.keyword.toLowerCase().includes(searchFilter.trim().toLowerCase());
    }
    return true;
  });

  const toggleKeyword = (keyword: string) => {
    setSelectedKeywords((prev) => {
      const next = new Set(prev);
      if (next.has(keyword)) next.delete(keyword);
      else next.add(keyword);
      return next;
    });
  };

  const bulkSetCategory = (category: ValidationCategory, select: boolean) => {
    setSelectedKeywords((prev) => {
      const next = new Set(prev);
      for (const item of candidates) {
        if (item.validationCategory === category) {
          if (select) next.add(item.keyword);
          else next.delete(item.keyword);
        }
      }
      return next;
    });
  };

  const handleAddManual = () => {
    const cleaned = newKw.trim().replace(/\s+/g, ' ');
    if (!cleaned) return;
    if (!candidates.some((c) => c.keyword.toLowerCase() === cleaned.toLowerCase())) {
      const manual: AuditedKeyword = {
        keyword: cleaned,
        intent: newIntent,
        monthlySearchVolume: 2000,
        topicCluster: 'core-product',
        relevanceScore: 95,
        occurrences: 1,
        sources: ['manual'],
        sampleContext: 'Added manually during validation',
        sourceType: 'client_asset',
        validationCategory: 'core_service',
        recommendedKeep: true,
        validationReason: 'Manually validated and added by you.',
      };
      setCandidates((prev) => [manual, ...prev]);
    }
    setSelectedKeywords((prev) => new Set([...prev, cleaned]));
    setNewKw('');
  };

  const activeTabInfo = VALIDATION_TABS.find((t) => t.id === bucketTab)!;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-7 text-center">
        <p className="text-[12px] font-semibold tracking-wide text-[#0071E3] uppercase">
          Step 4 of 5
        </p>
        <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[34px]">
          Validate extracted keywords
        </h1>
        <p className="mt-2 text-[15px] text-[#6E6E73]">
          We flagged proprietary brand terms and off-topic editorial phrases separately. Confirm which terms should enter your final competitive audit.
        </p>
      </div>

      {/* Crawl Telemetry Strip */}
      {auditResult && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-3.5 text-[13px] shadow-xs ring-1 ring-black/[0.06]">
          <div className="flex flex-wrap items-center gap-3 text-[#424245]">
            <span>
              <strong className="font-semibold text-[#1D1D1F]">
                {auditResult.crawledPages.length}
              </strong>{' '}
              pages scanned
            </span>
            <span className="text-[#D2D2D7]">•</span>
            <span>
              <strong className="font-semibold text-[#1D1D1F]">{counts.core_service}</strong> core
              service
            </span>
            <span className="text-[#D2D2D7]">•</span>
            <span className="text-[#005BB5]">
              <strong className="font-semibold">{counts.proprietary}</strong> proprietary flagged
            </span>
            <span className="text-[#D2D2D7]">•</span>
            <span className="text-[#9A4E00]">
              <strong className="font-semibold">{counts.off_topic}</strong> off-topic flagged
            </span>
          </div>
          {auditResult.crawledPages.length > 0 && (
            <button
              type="button"
              onClick={() => setShowPages((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0071E3] hover:underline"
            >
              {showPages ? 'Hide pages' : 'View scanned pages'}
              {showPages ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      )}

      {showPages && auditResult && (
        <div className="soft-scroll mb-5 max-h-36 space-y-1 overflow-y-auto rounded-2xl bg-white p-4 text-[12px] text-[#6E6E73] ring-1 ring-black/[0.06]">
          {auditResult.crawledPages.map((p) => (
            <p key={p.url} className="truncate">
              <span className="font-medium text-[#1D1D1F]">{p.title}</span> — {p.url}
            </p>
          ))}
        </div>
      )}

      <div className="apple-card overflow-hidden">
        {/* Validation Category Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-6 py-4">
          <div className="flex flex-wrap gap-1.5">
            {VALIDATION_TABS.map((tab) => {
              const active = bucketTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBucketTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition ${
                    active
                      ? 'bg-[#1D1D1F] text-white'
                      : 'bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E8E8ED] hover:text-[#1D1D1F]'
                  }`}
                >
                  {tab.label}
                  <span
                    className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-black/[0.06] text-[#6E6E73]'
                    }`}
                  >
                    {counts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter terms"
              className="rounded-full bg-[#F5F5F7] py-1.5 pr-3 pl-8 text-[12px] text-[#1D1D1F] outline-none focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30"
            />
          </div>
        </div>

        {/* Category Context & Quick Bulk Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] bg-[#FAFAFC] px-6 py-3 text-[12px] text-[#6E6E73]">
          <span>{activeTabInfo.helper}</span>
          {bucketTab !== 'all' && (
            <div className="flex items-center gap-3 font-medium">
              <button
                type="button"
                onClick={() => bulkSetCategory(bucketTab, true)}
                className="text-[#0071E3] hover:underline"
              >
                Include all
              </button>
              <button
                type="button"
                onClick={() => bulkSetCategory(bucketTab, false)}
                className="text-[#86868B] hover:text-[#1D1D1F]"
              >
                Exclude all
              </button>
            </div>
          )}
        </div>

        {/* Keyword Validation List */}
        <div className="soft-scroll max-h-[380px] divide-y divide-black/[0.05] overflow-y-auto">
          {visibleCandidates.map((item) => {
            const checked = selectedKeywords.has(item.keyword);
            const badge =
              item.validationCategory === 'proprietary'
                ? { label: 'Proprietary', cls: 'bg-[#0071E3]/10 text-[#005BB5]', icon: Tag }
                : item.validationCategory === 'off_topic'
                  ? { label: 'Off-topic', cls: 'bg-[#FF9F0A]/15 text-[#9A4E00]', icon: AlertCircle }
                  : { label: 'Core service', cls: 'bg-[#34C759]/12 text-[#1D7A34]', icon: CheckCircle2 };
            const BadgeIcon = badge.icon;
            return (
              <button
                key={item.keyword}
                type="button"
                onClick={() => toggleKeyword(item.keyword)}
                className={`flex w-full items-start gap-3.5 px-6 py-3.5 text-left transition ${
                  checked ? 'bg-white hover:bg-[#FAFAFC]' : 'bg-[#FAFAFC]/60 opacity-75 hover:opacity-100'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                    checked
                      ? 'border-[#0071E3] bg-[#0071E3] text-white'
                      : 'border-black/20 bg-white'
                  }`}
                >
                  {checked && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-medium text-[#1D1D1F]">{item.keyword}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}
                    >
                      <BadgeIcon className="h-3 w-3" />
                      {badge.label}
                    </span>
                    {item.sourceType === 'search_suggest' && (
                      <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73]">
                        Search Suggest
                      </span>
                    )}
                    {item.sourceType === 'competitor_gap' && (
                      <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73]">
                        Competitor Gap
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[12px] text-[#6E6E73]">{item.validationReason}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="tabular-nums text-[12px] font-semibold text-[#1D1D1F]">
                    {item.relevanceScore}
                  </p>
                  <p className="text-[10px] capitalize text-[#86868B]">{item.intent}</p>
                </div>
              </button>
            );
          })}
          {visibleCandidates.length === 0 && (
            <div className="px-6 py-10 text-center text-[13px] text-[#86868B]">
              No terms in this category.
            </div>
          )}
        </div>

        {/* Manual Add & CSV Upload Bar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-black/[0.06] bg-[#FAFAFC] px-6 py-3.5">
          <input
            type="text"
            value={newKw}
            onChange={(e) => setNewKw(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddManual();
            }}
            placeholder="Add a custom keyword to validate…"
            className="min-w-[200px] flex-1 rounded-full bg-white px-4 py-2 text-[13px] text-[#1D1D1F] ring-1 ring-black/[0.07] outline-none focus:ring-2 focus:ring-[#0071E3]/40"
          />
          <select
            value={newIntent}
            onChange={(e) => setNewIntent(e.target.value as SearchIntent)}
            className="rounded-full bg-white px-3 py-2 text-[12px] text-[#1D1D1F] ring-1 ring-black/[0.07] outline-none"
          >
            <option value="commercial">Commercial</option>
            <option value="transactional">Transactional</option>
            <option value="informational">Informational</option>
            <option value="navigational">Navigational</option>
          </select>
          <button
            type="button"
            onClick={handleAddManual}
            className="apple-btn-secondary inline-flex items-center gap-1 px-3.5 py-2 text-[12px]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
          <input
            ref={csvRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onImportCsv(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => csvRef.current?.click()}
            className="apple-btn-secondary inline-flex items-center gap-1 px-3.5 py-2 text-[12px]"
          >
            <Upload className="h-3.5 w-3.5 text-[#6E6E73]" />
            Import CSV
          </button>
        </div>

        {/* Footer CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] px-6 py-4">
          <button
            type="button"
            onClick={onBack}
            className="apple-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <div className="flex items-center gap-4">
            <span className="tabular-nums text-[13px] text-[#6E6E73]">
              <strong className="font-semibold text-[#1D1D1F]">{selectedKeywords.size}</strong>{' '}
              keywords approved
            </span>
            <button
              type="button"
              disabled={selectedKeywords.size === 0}
              onClick={onGenerateFinalReport}
              className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 text-[14px] disabled:opacity-40"
            >
              Generate Full Report
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
