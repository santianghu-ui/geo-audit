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
  Info,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { TranslationDict } from './i18n';
import type {
  AuditedKeyword,
  BusinessContext,
  CompetitorProfile,
  CompetitorRelationship,
  HighLevelAuditResponse,
  LLMEngine,
  SearchIntent,
  UploadedAsset,
  ValidationCategory,
} from './types';

export type WizardStep = 1 | 2 | 3 | 4 | 5;

function formatCompactUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes('google.com') && u.pathname === '/search') {
      return 'Google Suggest';
    }
    const path = u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '');
    const display = `${u.hostname.replace(/^www\./, '')}${path}`;
    return display.length > 42 ? `${display.slice(0, 39)}…` : display;
  } catch {
    return rawUrl.slice(0, 36);
  }
}

const ALL_ENGINES: { id: LLMEngine; label: string }[] = [
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'perplexity', label: 'Perplexity' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'claude', label: 'Claude' },
];

const ACCEPTED_ASSET_TYPES = '.txt,.md,.markdown,.html,.htm,.csv,.json,.xml';

export function WizardStepper({
  currentStep,
  maxReachedStep,
  onSelectStep,
  t,
}: {
  currentStep: WizardStep;
  maxReachedStep: WizardStep;
  onSelectStep: (step: WizardStep) => void;
  t: TranslationDict;
}) {
  const steps: { step: WizardStep; title: string }[] = [
    { step: 1, title: t.stepper[1] },
    { step: 2, title: t.stepper[2] },
    { step: 3, title: t.stepper[3] },
    { step: 4, title: t.stepper[4] },
    { step: 5, title: t.stepper[5] },
  ];

  return (
    <div className="mb-8 flex items-center justify-center">
      <ol className="flex flex-wrap items-center gap-1.5 rounded-full bg-white px-2.5 py-1.5 shadow-xs ring-1 ring-black/[0.06] sm:gap-2">
        {steps.map((item, index) => {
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
              {index < steps.length - 1 && (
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
  t: TranslationDict;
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
  t,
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
        setFileError(t.step1.fileLimitError(file.name));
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
          {t.step1.kicker}
        </p>
        <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[34px]">
          {t.step1.title}
        </h1>
        <p className="mt-2 text-[15px] text-[#6E6E73]">{t.step1.subtitle}</p>
      </div>

      <div className="apple-card space-y-5 p-7 sm:p-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="step1-brand"
              className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]"
            >
              {t.step1.brandLabel}
            </label>
            <input
              id="step1-brand"
              type="text"
              maxLength={100}
              value={clientBrand}
              onChange={(e) => setClientBrand(e.target.value)}
              placeholder={t.step1.brandPlaceholder}
              className="apple-input px-4 py-3 text-[15px]"
            />
          </div>

          <div>
            <label
              htmlFor="step1-url"
              className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]"
            >
              {t.step1.urlLabel}
            </label>
            <div className="relative">
              <Globe className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
              <input
                id="step1-url"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder={t.step1.urlPlaceholder}
                className="apple-input py-3 pr-4 pl-10 text-[15px]"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]">
              {t.step1.marketLabel}
            </label>
            <select
              value={geo}
              onChange={(e) => setGeo(e.target.value)}
              className="apple-input px-3.5 py-2.5 text-[14px]"
            >
              <option value="CO">Colombia (CO)</option>
              <option value="US">United States (US)</option>
              <option value="MX">México (MX)</option>
              <option value="ES">España (ES)</option>
              <option value="AR">Argentina (AR)</option>
              <option value="CL">Chile (CL)</option>
              <option value="GB">United Kingdom (GB)</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]">
              {t.step1.languageLabel}
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="apple-input px-3.5 py-2.5 text-[14px]"
            >
              <option value="es">{t.step1.langSpanish}</option>
              <option value="en">{t.step1.langEnglish}</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]">
              {t.step1.depthLabel}
            </label>
            <select
              value={maxPages}
              onChange={(e) => setMaxPages(Number(e.target.value))}
              className="apple-input px-3.5 py-2.5 text-[14px]"
            >
              <option value={5}>{t.step1.depthQuick}</option>
              <option value={15}>{t.step1.depthStandard}</option>
              <option value={25}>{t.step1.depthDeep}</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]">
            {t.step1.extraLinksLabel}
          </label>
          <input
            type="text"
            value={extraLinksText}
            onChange={(e) => setExtraLinksText(e.target.value)}
            placeholder={t.step1.extraLinksPlaceholder}
            className="apple-input px-3.5 py-2.5 text-[13px]"
          />
        </div>

        {/* Client Assets */}
        <div className="border-t border-black/[0.06] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-medium text-[#1D1D1F]">{t.step1.assetsTitle}</p>
              <p className="text-[12px] text-[#86868B]">{t.step1.assetsSubtitle}</p>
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
                {t.step1.uploadFiles}
              </button>
              <button
                type="button"
                onClick={() => setShowCopyBox((prev) => !prev)}
                className="rounded-full px-3 py-1.5 text-[12px] font-medium text-[#0071E3] hover:bg-[#0071E3]/8"
              >
                {showCopyBox ? t.step1.hideCopy : t.step1.pasteCopy}
              </button>
            </div>
          </div>

          {fileError && <p className="mt-2 text-[12px] text-[#C81E1E]">{fileError}</p>}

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
              placeholder={t.step1.copyPlaceholder}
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
            {t.step1.loadSample}
          </button>
          <button
            type="button"
            disabled={!canContinue}
            onClick={onNext}
            className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 text-[14px] disabled:opacity-40"
          >
            {t.step1.continueBtn}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* =================== STEP 2: COMPETITORS & LINK DISCOVERY =================== */

interface Step2CompetitorsProps {
  t: TranslationDict;
  competitors: CompetitorProfile[];
  setCompetitors: React.Dispatch<React.SetStateAction<CompetitorProfile[]>>;
  suggestedCategories?: string[];
  onDiscoverCompetitors: (names: { name: string; url: string }[]) => Promise<void>;
  onBack: () => void;
  onNext: () => void;
}

export function Step2Competitors({
  t,
  competitors,
  setCompetitors,
  suggestedCategories = [],
  onDiscoverCompetitors,
  onBack,
  onNext,
}: Step2CompetitorsProps) {
  const [newCompInput, setNewCompInput] = useState('');

  const handleAddCompetitors = () => {
    const rawNames = newCompInput
      .split(/[,;\n]+/)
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
          relationship: 'direct',
          category: '',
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

  const handleMetaChange = (
    index: number,
    patch: Partial<Pick<CompetitorProfile, 'relationship' | 'category'>>
  ) => {
    setCompetitors((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
  };

  const canContinue = competitors.length > 0;
  const anyUnverified = competitors.some((c) => !c.verified);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-7 text-center">
        <p className="text-[12px] font-semibold tracking-wide text-[#0071E3] uppercase">
          {t.step2.kicker}
        </p>
        <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[34px]">
          {t.step2.title}
        </h1>
        <p className="mt-2 text-[15px] text-[#6E6E73]">{t.step2.subtitle}</p>
      </div>

      <div className="apple-card space-y-5 p-7 sm:p-8">
        <div>
          <label
            htmlFor="add-competitor-input"
            className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]"
          >
            {t.step2.addLabel}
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
              placeholder={t.step2.addPlaceholder}
              className="apple-input flex-1 px-4 py-2.5 text-[14px]"
            />
            <button
              type="button"
              onClick={handleAddCompetitors}
              className="apple-btn-secondary inline-flex shrink-0 items-center gap-1.5 px-4 py-2.5 text-[13px]"
            >
              <Plus className="h-4 w-4" />
              {t.step2.addBtn}
            </button>
          </div>
        </div>

        {competitors.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F5F5F7] px-4 py-3">
            <div className="text-[13px] text-[#424245]">
              {t.step2.listedCount(competitors.length, anyUnverified)}
            </div>
            <button
              type="button"
              onClick={() =>
                void onDiscoverCompetitors(competitors.map((c) => ({ name: c.name, url: c.url })))
              }
              className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-[12px]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {anyUnverified ? t.step2.extractBtn : t.step2.rescanBtn}
            </button>
          </div>
        )}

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
                        {t.step2.verifiedBadge}
                      </span>
                    ) : (
                      <span className="rounded-full bg-black/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#6E6E73]">
                        {t.step2.pendingBadge}
                      </span>
                    )}
                    {comp.wikidataQid && comp.wikidataUrl && (
                      <a
                        href={comp.wikidataUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-[#0071E3]/10 px-2 py-0.5 text-[11px] font-medium text-[#0071E3] hover:underline"
                      >
                        {t.step2.entityPrefix} {comp.wikidataQid}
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
                    placeholder={t.step2.urlPlaceholder}
                    className="w-full rounded-xl bg-white py-2 pr-3 pl-9 text-[13px] text-[#1D1D1F] ring-1 ring-black/[0.07] outline-none focus:ring-2 focus:ring-[#0071E3]/40"
                  />
                </div>

                {/* Direct / Indirect Pill Selector + Category Tag */}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-0.5 rounded-full bg-white p-0.5 ring-1 ring-black/[0.07]">
                    {(['direct', 'indirect'] as CompetitorRelationship[]).map((rel) => {
                      const active = (comp.relationship ?? 'direct') === rel;
                      return (
                        <button
                          key={rel}
                          type="button"
                          onClick={() => handleMetaChange(idx, { relationship: rel })}
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                            active
                              ? rel === 'direct'
                                ? 'bg-[#0071E3] text-white'
                                : 'bg-[#1D1D1F] text-white'
                              : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                          }`}
                        >
                          {rel === 'direct' ? t.step2.directLabel : t.step2.indirectLabel}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex min-w-[200px] flex-1 items-center gap-1.5 rounded-full bg-white px-3 py-1 ring-1 ring-black/[0.07]">
                    <Tag className="h-3.5 w-3.5 shrink-0 text-[#86868B]" />
                    <input
                      type="text"
                      maxLength={60}
                      value={comp.category ?? ''}
                      onChange={(e) => handleMetaChange(idx, { category: e.target.value })}
                      placeholder={t.step2.categoryPlaceholder}
                      className="w-full bg-transparent text-[12px] text-[#1D1D1F] outline-none placeholder:text-[#86868B]"
                    />
                  </div>
                </div>

                {suggestedCategories.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#86868B]">{t.step2.quickCategories}</span>
                    {suggestedCategories.map((cat) => {
                      const chosen = (comp.category ?? '').toLowerCase() === cat.toLowerCase();
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleMetaChange(idx, { category: cat })}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                            chosen
                              ? 'bg-[#0071E3]/12 text-[#005BB5] ring-1 ring-[#0071E3]/30'
                              : 'bg-white text-[#6E6E73] ring-1 ring-black/[0.06] hover:text-[#1D1D1F]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                )}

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
              {t.step2.emptyState}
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
            {t.step2.backBtn}
          </button>
          <button
            type="button"
            disabled={!canContinue}
            onClick={onNext}
            className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 text-[14px] disabled:opacity-40"
          >
            {t.step2.continueBtn}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==================== STEP 3: BUSINESS DISCOVERY QUESTIONS ==================== */

interface Step3BusinessProps {
  t: TranslationDict;
  clientBrand: string;
  businessContext: BusinessContext;
  setBusinessContext: React.Dispatch<React.SetStateAction<BusinessContext>>;
  selectedEngines: LLMEngine[];
  toggleEngine: (engine: LLMEngine) => void;
  onBack: () => void;
  onRunHighLevelAudit: () => void;
}

export function Step3Business({
  t,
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
          {t.step3.kicker}
        </p>
        <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[34px]">
          {t.step3.title}
        </h1>
        <p className="mt-2 text-[15px] text-[#6E6E73]">{t.step3.subtitle(clientBrand)}</p>
      </div>

      <div className="apple-card space-y-5 p-7 sm:p-8">
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]">
            {t.step3.q1}
          </label>
          <textarea
            rows={2}
            value={businessContext.productsServices}
            onChange={(e) => updateField('productsServices', e.target.value)}
            placeholder={t.step3.q1Placeholder}
            className="apple-input p-3.5 text-[14px]"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]">
              {t.step3.q2}
            </label>
            <input
              type="text"
              value={businessContext.targetAudience}
              onChange={(e) => updateField('targetAudience', e.target.value)}
              placeholder={t.step3.q2Placeholder}
              className="apple-input px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]">
              {t.step3.q3}
            </label>
            <input
              type="text"
              value={businessContext.geography}
              onChange={(e) => updateField('geography', e.target.value)}
              placeholder={t.step3.q3Placeholder}
              className="apple-input px-3.5 py-2.5 text-[14px]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]">
            {t.step3.q4(clientBrand)}
          </label>
          <input
            type="text"
            value={businessContext.differentiators}
            onChange={(e) => updateField('differentiators', e.target.value)}
            placeholder={t.step3.q4Placeholder}
            className="apple-input px-3.5 py-2.5 text-[14px]"
          />
        </div>

        <div>
          <span className="mb-2 block text-[13px] font-medium text-[#1D1D1F]">{t.step3.q5}</span>
          <div className="flex flex-wrap gap-2">
            {t.step3.goals.map((goal) => {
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

        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]">
            {t.step3.q6}
          </label>
          <input
            type="text"
            value={businessContext.industryVertical ?? ''}
            onChange={(e) => updateField('industryVertical', e.target.value)}
            placeholder={t.step3.q6Placeholder}
            className="apple-input px-3.5 py-2.5 text-[14px]"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-[#1D1D1F]">
            {t.step3.q7}
          </label>
          <textarea
            rows={2}
            value={businessContext.customerQuestions ?? ''}
            onChange={(e) => updateField('customerQuestions', e.target.value)}
            placeholder={t.step3.q7Placeholder}
            className="apple-input p-3.5 text-[14px]"
          />
          <p className="mt-1.5 text-[12px] text-[#6E6E73]">{t.step3.q7Hint}</p>
        </div>

        <div className="border-t border-black/[0.06] pt-4">
          <span className="mb-2 block text-[12px] font-medium text-[#6E6E73]">
            {t.step3.enginesLabel}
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
            {t.step3.backBtn}
          </button>
          <button
            type="button"
            onClick={onRunHighLevelAudit}
            className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 text-[14px]"
          >
            {t.step3.runAuditBtn}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============= STEP 4: TWO-PART KEYWORD VALIDATION (4A INDUSTRY -> 4B WEBSITE GAP) ============= */

interface Step4ValidateProps {
  t: TranslationDict;
  auditResult: HighLevelAuditResponse | null;
  candidates: AuditedKeyword[];
  setCandidates: React.Dispatch<React.SetStateAction<AuditedKeyword[]>>;
  selectedKeywords: Set<string>;
  setSelectedKeywords: React.Dispatch<React.SetStateAction<Set<string>>>;
  onImportCsv: (file: File) => Promise<void>;
  onBack: () => void;
  onGenerateFinalReport: () => void;
}

export function Step4ValidateKeywords({
  t,
  auditResult,
  candidates,
  setCandidates,
  selectedKeywords,
  setSelectedKeywords,
  onImportCsv,
  onBack,
  onGenerateFinalReport,
}: Step4ValidateProps) {
  const [subStep, setSubStep] = useState<'industry' | 'website'>('industry');
  const [industryFilter, setIndustryFilter] = useState<'all' | 'covered' | 'missing'>('all');
  const [bucketTab, setBucketTab] = useState<ValidationCategory | 'all'>('core_service');
  const [searchFilter, setSearchFilter] = useState('');
  const [showPages, setShowPages] = useState(false);
  const [newKw, setNewKw] = useState('');
  const [newIntent, setNewIntent] = useState<SearchIntent>('commercial');
  const csvRef = useRef<HTMLInputElement | null>(null);

  const tabOrder: (ValidationCategory | 'all')[] = [
    'core_service',
    'proprietary',
    'off_topic',
    'all',
  ];

  const isIndustryItem = (c: AuditedKeyword) =>
    c.keywordGroup === 'industry_recommended' || (!c.keywordGroup && c.recommendedKeep);

  const industryCandidates = candidates.filter(isIndustryItem);
  const siteCandidates = candidates.filter((c) => !isIndustryItem(c));

  const coveredIndustry = industryCandidates.filter((c) => c.coveredOnSite === true);
  const missingIndustry = industryCandidates.filter((c) => !c.coveredOnSite);

  const selectedIndustryCount = industryCandidates.filter((c) =>
    selectedKeywords.has(c.keyword)
  ).length;
  const selectedSiteCount = siteCandidates.filter((c) => selectedKeywords.has(c.keyword)).length;

  const computedAlignment =
    auditResult?.gapAnalysis?.alignmentScore ??
    (industryCandidates.length > 0
      ? Math.round((coveredIndustry.length / industryCandidates.length) * 100)
      : 0);
  const siteNoiseCount =
    auditResult?.gapAnalysis?.siteNoiseCount ??
    siteCandidates.filter((c) => c.validationCategory !== 'core_service').length;

  const siteCounts = {
    core_service: siteCandidates.filter((c) => c.validationCategory === 'core_service').length,
    proprietary: siteCandidates.filter((c) => c.validationCategory === 'proprietary').length,
    off_topic: siteCandidates.filter((c) => c.validationCategory === 'off_topic').length,
    all: siteCandidates.length,
  };

  const siteActiveCounts = {
    core_service: siteCandidates.filter(
      (c) => c.validationCategory === 'core_service' && selectedKeywords.has(c.keyword)
    ).length,
    proprietary: siteCandidates.filter(
      (c) => c.validationCategory === 'proprietary' && selectedKeywords.has(c.keyword)
    ).length,
    off_topic: siteCandidates.filter(
      (c) => c.validationCategory === 'off_topic' && selectedKeywords.has(c.keyword)
    ).length,
    all: selectedSiteCount,
  };

  const visibleIndustryCandidates = industryCandidates.filter((item) => {
    if (industryFilter === 'covered' && !item.coveredOnSite) return false;
    if (industryFilter === 'missing' && item.coveredOnSite) return false;
    if (searchFilter.trim()) {
      return item.keyword.toLowerCase().includes(searchFilter.trim().toLowerCase());
    }
    return true;
  });

  const visibleSiteCandidates = siteCandidates.filter((item) => {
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

  const moveKeywordBucket = (keyword: string, nextCategory: ValidationCategory) => {
    setCandidates((prev) =>
      prev.map((item) =>
        item.keyword === keyword ? { ...item, validationCategory: nextCategory } : item
      )
    );
  };

  const bulkSetIndustry = (select: boolean) => {
    setSelectedKeywords((prev) => {
      const next = new Set(prev);
      for (const item of industryCandidates) {
        if (select) next.add(item.keyword);
        else next.delete(item.keyword);
      }
      return next;
    });
  };

  const bulkSetSiteCategory = (category: ValidationCategory | 'all', select: boolean) => {
    setSelectedKeywords((prev) => {
      const next = new Set(prev);
      for (const item of siteCandidates) {
        if (category === 'all' || item.validationCategory === category) {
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
        keywordGroup: 'industry_recommended',
        coveredOnSite: false,
        matchedPageUrl: null,
        intent: newIntent,
        monthlySearchVolume: 2000,
        topicCluster: 'core-product',
        relevanceScore: 95,
        occurrences: 1,
        sources: ['manual'],
        sourceUrl: null,
        onSite: false,
        isGap: true,
        sampleContext: 'Added manually',
        sourceType: 'client_asset',
        validationCategory: 'core_service',
        recommendedKeep: true,
        validationReason: t.step4.part4ABanner,
        bucketReason: t.step4.part4ABanner,
      };
      setCandidates((prev) => [manual, ...prev]);
    }
    setSelectedKeywords((prev) => new Set([...prev, cleaned]));
    setNewKw('');
  };

  const activeTabInfo = t.step4.tabs[bucketTab];
  const alignmentColor =
    computedAlignment >= 65
      ? { bar: 'bg-[#34C759]', badge: 'bg-[#34C759]/14 text-[#1D7A34]' }
      : computedAlignment >= 35
        ? { bar: 'bg-[#FF9F0A]', badge: 'bg-[#FF9F0A]/15 text-[#9A4E00]' }
        : { bar: 'bg-[#FF3B30]', badge: 'bg-[#FF3B30]/12 text-[#C81E1E]' };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-7 text-center">
        <p className="text-[12px] font-semibold tracking-wide text-[#0071E3] uppercase">
          {t.step4.kicker}
        </p>
        <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[34px]">
          {t.step4.title}
        </h1>
        <p className="mt-2 text-[15px] text-[#6E6E73]">{t.step4.subtitle}</p>
      </div>

      {/* 1-Sentence Clarity Explainer Banner */}
      <div className="mb-4 flex items-start gap-2.5 rounded-2xl bg-[#0071E3]/[0.06] px-4 py-3 text-[13px] leading-relaxed text-[#1D1D1F] ring-1 ring-[#0071E3]/15">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0071E3]" />
        <span>{t.step4.explainerBanner}</span>
      </div>

      {/* Two-Part Sub-Step Switcher: 4A Industry AI Keywords -> 4B Website Reality & Gap */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            setSubStep('industry');
            setSearchFilter('');
          }}
          className={`rounded-2xl bg-white p-4 text-left shadow-xs transition ${
            subStep === 'industry'
              ? 'ring-2 ring-[#0071E3]'
              : 'ring-1 ring-black/[0.06] hover:bg-[#FAFAFC]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-semibold text-[#1D1D1F]">
              {t.step4.substep4ATitle}
            </span>
            <span className="tabular-nums rounded-full bg-[#0071E3]/12 px-2.5 py-0.5 text-[12px] font-semibold text-[#005BB5]">
              {selectedIndustryCount}/{industryCandidates.length}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[#6E6E73]">{t.step4.substep4ASub}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubStep('website');
            setSearchFilter('');
          }}
          className={`rounded-2xl bg-white p-4 text-left shadow-xs transition ${
            subStep === 'website'
              ? 'ring-2 ring-[#1D1D1F]'
              : 'ring-1 ring-black/[0.06] hover:bg-[#FAFAFC]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-semibold text-[#1D1D1F]">
              {t.step4.substep4BTitle}
            </span>
            <span className="tabular-nums rounded-full bg-black/[0.06] px-2.5 py-0.5 text-[12px] font-semibold text-[#424245]">
              {selectedSiteCount}/{siteCandidates.length}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[#6E6E73]">{t.step4.substep4BSub}</p>
        </button>
      </div>

      {subStep === 'industry' ? (
        /* ==================== PART 4A: RECOMMENDED INDUSTRY AI KEYWORDS ==================== */
        <div className="apple-card overflow-hidden">
          <div className="border-b border-black/[0.06] bg-[#F5F9FF] px-6 py-3.5 text-[12px] text-[#1D1D1F]">
            <span className="font-semibold text-[#005BB5]">{t.step4.substep4ATitle}:</span>{' '}
            {t.step4.part4ABanner}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-6 py-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: t.step4.filterAllIndustry, count: industryCandidates.length },
                  { id: 'covered', label: t.step4.filterCovered, count: coveredIndustry.length },
                  { id: 'missing', label: t.step4.filterMissing, count: missingIndustry.length },
                ] as const
              ).map((pill) => {
                const active = industryFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setIndustryFilter(pill.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition ${
                      active
                        ? 'bg-[#0071E3] text-white'
                        : 'bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E8E8ED] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {pill.label}
                    <span
                      className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? 'bg-white/20 text-white' : 'bg-black/[0.06] text-[#6E6E73]'
                      }`}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5 text-[12px] font-medium">
                <button
                  type="button"
                  onClick={() => bulkSetIndustry(true)}
                  className="text-[#0071E3] hover:underline"
                >
                  {t.step4.selectAllIndustry}
                </button>
                <button
                  type="button"
                  onClick={() => bulkSetIndustry(false)}
                  className="text-[#86868B] hover:text-[#1D1D1F]"
                >
                  {t.step4.clearAllIndustry}
                </button>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder={t.step4.filterPlaceholder}
                  className="rounded-full bg-[#F5F5F7] py-1.5 pr-3 pl-8 text-[12px] text-[#1D1D1F] outline-none focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30"
                />
              </div>
            </div>
          </div>

          <div className="soft-scroll max-h-[430px] divide-y divide-black/[0.05] overflow-y-auto">
            {visibleIndustryCandidates.map((item) => {
              const checked = selectedKeywords.has(item.keyword);
              const covered = Boolean(item.coveredOnSite);
              const linkUrl = item.matchedPageUrl || item.sourceUrl;
              return (
                <div
                  key={item.keyword}
                  className={`flex w-full items-start gap-3.5 px-6 py-3.5 text-left transition ${
                    checked
                      ? 'bg-white hover:bg-[#FAFAFC]'
                      : 'bg-[#FAFAFC]/60 opacity-75 hover:opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleKeyword(item.keyword)}
                    aria-label={item.keyword}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                      checked
                        ? 'border-[#0071E3] bg-[#0071E3] text-white'
                        : 'border-black/20 bg-white'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3 stroke-[3]" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleKeyword(item.keyword)}
                        className="text-left text-[14px] font-medium text-[#1D1D1F] hover:text-[#0071E3]"
                      >
                        {item.keyword}
                      </button>
                      {covered ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/14 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D7A34]">
                          <CheckCircle2 className="h-3 w-3" />
                          {t.step4.coveredOnSiteBadge}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#0071E3]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#005BB5]">
                          <Sparkles className="h-3 w-3" />
                          {t.step4.missingFromSiteBadge}
                        </span>
                      )}
                      {item.sourceType === 'search_suggest' && (
                        <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73]">
                          {t.step4.badges.searchSuggest}
                        </span>
                      )}
                      {item.sourceType === 'competitor_gap' && (
                        <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73]">
                          {t.step4.badges.competitorGap}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[12px] text-[#6E6E73]">
                      {item.bucketReason || item.validationReason}
                    </p>
                    {linkUrl && (
                      <div className="mt-1.5">
                        <a
                          href={linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[#0071E3] hover:bg-[#E8E8ED]"
                        >
                          <span>{covered ? t.step4.matchedPageLabel : t.step4.sourceLabel}:</span>
                          <span className="max-w-[220px] truncate">
                            {formatCompactUrl(linkUrl)}
                          </span>
                          <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                        </a>
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tabular-nums text-[12px] font-semibold text-[#1D1D1F]">
                      {item.relevanceScore}
                    </p>
                    <p className="text-[10px] text-[#86868B]">{t.step4.intents[item.intent]}</p>
                  </div>
                </div>
              );
            })}
            {visibleIndustryCandidates.length === 0 && (
              <div className="px-6 py-10 text-center text-[13px] text-[#86868B]">
                {t.step4.emptyBucket}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-black/[0.06] bg-[#FAFAFC] px-6 py-3.5">
            <input
              type="text"
              value={newKw}
              onChange={(e) => setNewKw(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddManual();
              }}
              placeholder={t.step4.manualPlaceholder}
              className="min-w-[200px] flex-1 rounded-full bg-white px-4 py-2 text-[13px] text-[#1D1D1F] ring-1 ring-black/[0.07] outline-none focus:ring-2 focus:ring-[#0071E3]/40"
            />
            <select
              value={newIntent}
              onChange={(e) => setNewIntent(e.target.value as SearchIntent)}
              className="rounded-full bg-white px-3 py-2 text-[12px] text-[#1D1D1F] ring-1 ring-black/[0.07] outline-none"
            >
              <option value="commercial">{t.step4.intents.commercial}</option>
              <option value="transactional">{t.step4.intents.transactional}</option>
              <option value="informational">{t.step4.intents.informational}</option>
              <option value="navigational">{t.step4.intents.navigational}</option>
            </select>
            <button
              type="button"
              onClick={handleAddManual}
              className="apple-btn-secondary inline-flex items-center gap-1 px-3.5 py-2 text-[12px]"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.step4.addBtn}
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
              {t.step4.importCsv}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] px-6 py-4">
            <button
              type="button"
              onClick={onBack}
              className="apple-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px]"
            >
              <ArrowLeft className="h-4 w-4" />
              {t.step4.backBtn}
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="tabular-nums text-[12px] text-[#6E6E73]">
                <strong className="font-semibold text-[#1D1D1F]">{selectedIndustryCount}</strong>{' '}
                {t.step4.industrySelectedLabel}
                {selectedSiteCount > 0 && (
                  <>
                    {' + '}
                    <strong className="font-semibold text-[#1D1D1F]">{selectedSiteCount}</strong>{' '}
                    {t.step4.siteOptionalSelectedLabel}
                  </>
                )}{' '}
                ·{' '}
                <strong className="font-semibold text-[#1D1D1F]">{selectedKeywords.size}</strong>{' '}
                {t.step4.approvedLabel}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSubStep('website');
                  setSearchFilter('');
                }}
                className="apple-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px]"
              >
                {t.step4.continueTo4BBtn}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={selectedKeywords.size === 0}
                onClick={onGenerateFinalReport}
                className="apple-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-[13px] disabled:opacity-40"
              >
                {t.step4.generateBtn}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== PART 4B: WEBSITE REALITY & GAP (OPTIONAL) ==================== */
        <div className="space-y-4">
          {/* Website-to-AI Reality Gap Card */}
          <div className="apple-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                  {t.step4.gapCardTitle}
                </h2>
                <p className="mt-0.5 text-[12px] text-[#6E6E73]">{t.step4.gapCardSub}</p>
              </div>
              <div className="text-right">
                <span
                  className={`tabular-nums inline-flex items-center rounded-full px-3 py-1 text-[13px] font-semibold ${alignmentColor.badge}`}
                >
                  {computedAlignment}% {t.step4.alignmentLabel}
                </span>
              </div>
            </div>

            <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-black/[0.06]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${alignmentColor.bar}`}
                style={{ width: `${Math.max(4, Math.min(100, computedAlignment))}%` }}
              />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-[#FAFAFC] p-4 ring-1 ring-black/[0.05]">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#005BB5]">
                  {t.step4.industryDemandCol}
                </p>
                <div className="mt-2 flex items-baseline gap-4">
                  <div>
                    <span className="tabular-nums text-[22px] font-semibold text-[#1D7A34]">
                      {coveredIndustry.length}
                    </span>{' '}
                    <span className="text-[12px] text-[#6E6E73]">{t.step4.coveredOnSiteBadge}</span>
                  </div>
                  <div>
                    <span className="tabular-nums text-[22px] font-semibold text-[#0071E3]">
                      {missingIndustry.length}
                    </span>{' '}
                    <span className="text-[12px] text-[#6E6E73]">{t.step4.filterMissing}</span>
                  </div>
                </div>
                {missingIndustry.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {missingIndustry.slice(0, 5).map((gap) => (
                      <span
                        key={gap.keyword}
                        className="rounded-full bg-[#0071E3]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#005BB5]"
                      >
                        {gap.keyword}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-[#FAFAFC] p-4 ring-1 ring-black/[0.05]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73]">
                    {t.step4.websiteRealityCol}
                  </p>
                  {auditResult && auditResult.crawledPages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowPages((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0071E3] hover:underline"
                    >
                      {showPages ? t.step4.hidePages : t.step4.viewPages}
                      {showPages ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-4">
                  <div>
                    <span className="tabular-nums text-[22px] font-semibold text-[#1D1D1F]">
                      {siteCandidates.length}
                    </span>{' '}
                    <span className="text-[12px] text-[#6E6E73]">
                      ({auditResult?.crawledPages.length ?? 0} {t.step4.pagesScanned})
                    </span>
                  </div>
                  <div>
                    <span className="tabular-nums text-[18px] font-semibold text-[#9A4E00]">
                      {siteNoiseCount}
                    </span>{' '}
                    <span className="text-[12px] text-[#6E6E73]">
                      {t.step4.proprietaryStat} / {t.step4.offTopicStat}
                    </span>
                  </div>
                </div>
                {showPages && auditResult && (
                  <div className="soft-scroll mt-3 max-h-28 space-y-1 overflow-y-auto rounded-xl bg-white p-2.5 text-[11px] text-[#6E6E73] ring-1 ring-black/[0.06]">
                    {auditResult.crawledPages.map((p) => (
                      <p key={p.url} className="truncate">
                        <a
                          href={p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-[#1D1D1F] hover:text-[#0071E3]"
                        >
                          {p.title}
                        </a>{' '}
                        — {p.url}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="apple-card overflow-hidden">
            <div className="border-b border-black/[0.06] bg-[#FFFBF2] px-6 py-3.5 text-[12px] text-[#6E4500]">
              <span className="font-semibold text-[#9A4E00]">{t.step4.optionalExcludedBadge}:</span>{' '}
              {t.step4.part4BBanner}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-6 py-4">
              <div className="flex flex-wrap gap-1.5">
                {tabOrder.map((tabId) => {
                  const active = bucketTab === tabId;
                  return (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => setBucketTab(tabId)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition ${
                        active
                          ? 'bg-[#1D1D1F] text-white'
                          : 'bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E8E8ED] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {t.step4.tabs[tabId].label}
                      <span
                        className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
                          active ? 'bg-white/20 text-white' : 'bg-black/[0.06] text-[#6E6E73]'
                        }`}
                      >
                        {siteActiveCounts[tabId]}/{siteCounts[tabId]}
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
                  placeholder={t.step4.filterPlaceholder}
                  className="rounded-full bg-[#F5F5F7] py-1.5 pr-3 pl-8 text-[12px] text-[#1D1D1F] outline-none focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.05] bg-[#FAFAFC] px-6 py-3 text-[12px] text-[#6E6E73]">
              <span>{activeTabInfo.helper}</span>
              <div className="flex items-center gap-3 font-medium">
                <button
                  type="button"
                  onClick={() => bulkSetSiteCategory(bucketTab, true)}
                  className="text-[#0071E3] hover:underline"
                >
                  {t.step4.includeAll}
                </button>
                <button
                  type="button"
                  onClick={() => bulkSetSiteCategory(bucketTab, false)}
                  className="text-[#86868B] hover:text-[#1D1D1F]"
                >
                  {t.step4.excludeAll}
                </button>
              </div>
            </div>

            <div className="soft-scroll max-h-[380px] divide-y divide-black/[0.05] overflow-y-auto">
              {visibleSiteCandidates.map((item) => {
                const checked = selectedKeywords.has(item.keyword);
                const badge =
                  item.validationCategory === 'proprietary'
                    ? {
                        label: t.step4.badges.proprietary,
                        cls: 'bg-[#0071E3]/10 text-[#005BB5]',
                        icon: Tag,
                      }
                    : item.validationCategory === 'off_topic'
                      ? {
                          label: t.step4.badges.off_topic,
                          cls: 'bg-[#FF9F0A]/15 text-[#9A4E00]',
                          icon: AlertCircle,
                        }
                      : {
                          label: t.step4.badges.core_service,
                          cls: 'bg-[#34C759]/12 text-[#1D7A34]',
                          icon: CheckCircle2,
                        };
                const BadgeIcon = badge.icon;
                return (
                  <div
                    key={item.keyword}
                    className={`flex w-full items-start gap-3.5 px-6 py-3.5 text-left transition ${
                      checked
                        ? 'bg-white hover:bg-[#FAFAFC]'
                        : 'bg-[#FAFAFC]/60 opacity-85 hover:opacity-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleKeyword(item.keyword)}
                      aria-label={item.keyword}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                        checked
                          ? 'border-[#0071E3] bg-[#0071E3] text-white'
                          : 'border-black/20 bg-white'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleKeyword(item.keyword)}
                          className="text-left text-[14px] font-medium text-[#1D1D1F] hover:text-[#0071E3]"
                        >
                          {item.keyword}
                        </button>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}
                        >
                          <BadgeIcon className="h-3 w-3" />
                          {badge.label}
                        </span>
                        {item.alignedWithIndustry ? (
                          <span className="rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[10px] font-semibold text-[#1D7A34]">
                            {t.step4.alignedTermBadge}
                          </span>
                        ) : (
                          <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73]">
                            {t.step4.siteOnlyBadge}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleKeyword(item.keyword)}
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition ${
                            checked
                              ? 'bg-[#0071E3] text-white'
                              : 'bg-black/[0.06] text-[#424245] hover:bg-[#0071E3]/12 hover:text-[#005BB5]'
                          }`}
                        >
                          {checked ? t.step4.includedInAuditBtn : t.step4.includeInAuditBtn}
                        </button>
                      </div>
                      <p className="mt-1 text-[12px] text-[#6E6E73]">
                        {item.bucketReason || item.validationReason}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          {item.sourceUrl && (
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[#0071E3] hover:bg-[#E8E8ED]"
                            >
                              <span>{t.step4.sourceLabel}:</span>
                              <span className="max-w-[200px] truncate">
                                {formatCompactUrl(item.sourceUrl)}
                              </span>
                              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            </a>
                          )}
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-[#86868B]">
                          <span>{t.step4.moveBucketLabel}</span>
                          <select
                            value={item.validationCategory}
                            onChange={(e) =>
                              moveKeywordBucket(item.keyword, e.target.value as ValidationCategory)
                            }
                            className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[#1D1D1F] outline-none hover:bg-[#E8E8ED]"
                          >
                            <option value="core_service">{t.step4.badges.core_service}</option>
                            <option value="proprietary">{t.step4.badges.proprietary}</option>
                            <option value="off_topic">{t.step4.badges.off_topic}</option>
                          </select>
                        </label>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="tabular-nums text-[12px] font-semibold text-[#1D1D1F]">
                        {item.relevanceScore}
                      </p>
                      <p className="text-[10px] text-[#86868B]">{t.step4.intents[item.intent]}</p>
                    </div>
                  </div>
                );
              })}
              {visibleSiteCandidates.length === 0 && (
                <div className="px-6 py-10 text-center text-[13px] text-[#86868B]">
                  {t.step4.emptyBucket}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  setSubStep('industry');
                  setSearchFilter('');
                }}
                className="apple-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-[13px]"
              >
                <ArrowLeft className="h-4 w-4" />
                {t.step4.backTo4ABtn}
              </button>
              <div className="flex flex-wrap items-center gap-4">
                <span className="tabular-nums text-[12px] text-[#6E6E73]">
                  <strong className="font-semibold text-[#1D1D1F]">{selectedIndustryCount}</strong>{' '}
                  {t.step4.industrySelectedLabel}
                  {selectedSiteCount > 0 && (
                    <>
                      {' + '}
                      <strong className="font-semibold text-[#1D1D1F]">{selectedSiteCount}</strong>{' '}
                      {t.step4.siteOptionalSelectedLabel}
                    </>
                  )}{' '}
                  ·{' '}
                  <strong className="font-semibold text-[#1D1D1F]">{selectedKeywords.size}</strong>{' '}
                  {t.step4.approvedLabel}
                </span>
                <button
                  type="button"
                  disabled={selectedKeywords.size === 0}
                  onClick={onGenerateFinalReport}
                  className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 text-[14px] disabled:opacity-40"
                >
                  {t.step4.generateBtn}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
