import { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  Loader2,
  Paperclip,
  Sparkles,
  X,
} from 'lucide-react';
import type { ExtractedKeyword, KeywordExtractionResponse, KeywordInput } from './types';

interface UploadedAsset {
  name: string;
  content: string;
  sizeBytes: number;
}

interface KeywordExtractorPanelProps {
  clientBrand: string;
  onUseDetectedBrand: (brand: string) => void;
  onAppendKeywords: (items: KeywordInput[]) => void;
  onReplaceAndRun: (items: KeywordInput[], detectedBrand?: string | null) => void;
}

const ACCEPTED_EXTENSIONS = '.txt,.md,.markdown,.html,.htm,.csv,.json,.xml';

export function KeywordExtractorPanel({
  clientBrand,
  onUseDetectedBrand,
  onAppendKeywords,
  onReplaceAndRun,
}: KeywordExtractorPanelProps) {
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [crawlInternalPages, setCrawlInternalPages] = useState(true);
  const [maxPages, setMaxPages] = useState(15);
  const [assets, setAssets] = useState<UploadedAsset[]>([]);
  const [pastedText, setPastedText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [maxKeywords, setMaxKeywords] = useState(15);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [result, setResult] = useState<KeywordExtractionResponse | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [showCrawledPages, setShowCrawledPages] = useState(false);

  const assetInputRef = useRef<HTMLInputElement | null>(null);

  const handleAssetFiles = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    setExtractError(null);
    const loaded: UploadedAsset[] = [];
    for (const file of Array.from(fileList).slice(0, 10)) {
      if (file.size > 500_000) {
        setExtractError(`"${file.name}" exceeds the 500 KB per-file limit.`);
        continue;
      }
      const content = await file.text();
      loaded.push({ name: file.name, content, sizeBytes: file.size });
    }
    setAssets((prev) => [...prev, ...loaded].slice(0, 10));
  };

  const handleExtract = async () => {
    setExtractError(null);
    setIsExtracting(true);
    try {
      const response = await fetch('/api/keywords/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          websiteUrl: websiteUrl.trim(),
          crawlInternalPages,
          maxPages,
          assets: assets.map((a) => ({ name: a.name, content: a.content })),
          pastedText: pastedText.trim(),
          clientBrand: clientBrand.trim(),
          maxKeywords,
        }),
      });
      const payload = (await response.json()) as KeywordExtractionResponse & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || 'Unable to discover keywords from the provided sources.');
      }
      setResult(payload);
      setSelectedKeys(new Set(payload.keywords.map((k) => k.keyword)));
      setShowCrawledPages(false);
    } catch (err: unknown) {
      setExtractError(err instanceof Error ? err.message : 'Keyword discovery failed.');
    } finally {
      setIsExtracting(false);
    }
  };

  const toggleCandidate = (keyword: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(keyword)) next.delete(keyword);
      else next.add(keyword);
      return next;
    });
  };

  const selectedInputs = (): KeywordInput[] => {
    if (!result) return [];
    return result.keywords
      .filter((item) => selectedKeys.has(item.keyword))
      .map(({ keyword, intent, monthlySearchVolume, topicCluster }: ExtractedKeyword) => ({
        keyword,
        intent,
        monthlySearchVolume,
        topicCluster,
      }));
  };

  const hasInput = Boolean(websiteUrl.trim() || assets.length > 0 || pastedText.trim());

  return (
    <section className="apple-card p-6">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="text-[16px] font-semibold text-[#1D1D1F]">Discover Keywords</h2>
        <span className="text-[12px] font-medium text-[#86868B]">Website &amp; Files</span>
      </div>

      <p className="mb-4 text-[13px] leading-relaxed text-[#6E6E73]">
        Scan a website or attach brand documents to pull topic keywords automatically.
      </p>

      <div className="space-y-3.5">
        {/* Website URL */}
        <div>
          <label
            htmlFor="discover-website-url"
            className="mb-1.5 block text-[12px] font-medium text-[#6E6E73]"
          >
            Website address
          </label>
          <div className="relative">
            <Globe className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
            <input
              id="discover-website-url"
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://yourbrand.com"
              className="apple-input py-2.5 pr-3.5 pl-10 text-[14px]"
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#6E6E73]">
              <input
                type="checkbox"
                checked={crawlInternalPages}
                onChange={(e) => setCrawlInternalPages(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#0071E3]"
              />
              Include internal pages
            </label>
            {crawlInternalPages && (
              <select
                value={maxPages}
                onChange={(e) => setMaxPages(Number(e.target.value))}
                aria-label="Maximum pages to scan"
                className="rounded-lg bg-[#F5F5F7] px-2.5 py-1 text-[12px] font-medium text-[#1D1D1F] outline-none hover:bg-[#E8E8ED]"
              >
                <option value={5}>Up to 5 pages</option>
                <option value={15}>Up to 15 pages</option>
                <option value={25}>Up to 25 pages</option>
              </select>
            )}
          </div>
        </div>

        {/* Client Assets */}
        <div className="border-t border-black/[0.06] pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#6E6E73]">
              Brand assets {assets.length > 0 ? `(${assets.length})` : ''}
            </span>
            <div className="flex items-center gap-1.5">
              <input
                ref={assetInputRef}
                type="file"
                multiple
                accept={ACCEPTED_EXTENSIONS}
                className="hidden"
                onChange={(e) => {
                  void handleAssetFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => assetInputRef.current?.click()}
                className="apple-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
              >
                <Paperclip className="h-3.5 w-3.5 text-[#6E6E73]" />
                Attach files
              </button>
              <button
                type="button"
                onClick={() => setShowPasteBox((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-medium text-[#0071E3] transition hover:bg-[#0071E3]/8"
              >
                {showPasteBox ? 'Hide text' : 'Paste copy'}
              </button>
            </div>
          </div>

          {assets.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {assets.map((asset, idx) => (
                <span
                  key={`${asset.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1 text-[12px] text-[#1D1D1F]"
                >
                  <FileText className="h-3.5 w-3.5 text-[#0071E3]" />
                  <span className="max-w-[150px] truncate">{asset.name}</span>
                  <button
                    type="button"
                    onClick={() => setAssets((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`Remove ${asset.name}`}
                    className="rounded-full p-0.5 text-[#86868B] hover:bg-black/5 hover:text-[#1D1D1F]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {(showPasteBox || pastedText.trim().length > 0) && (
            <textarea
              rows={3}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste product messaging, pitch deck notes, or page copy..."
              className="apple-input mt-2.5 p-3 text-[13px] leading-relaxed"
            />
          )}
        </div>

        {/* Action Row */}
        <div className="flex items-center gap-2 pt-1">
          <select
            value={maxKeywords}
            onChange={(e) => setMaxKeywords(Number(e.target.value))}
            aria-label="Number of keywords to discover"
            className="rounded-full bg-[#F5F5F7] px-3.5 py-2.5 text-[13px] font-medium text-[#1D1D1F] outline-none hover:bg-[#E8E8ED]"
          >
            <option value={10}>Top 10</option>
            <option value={15}>Top 15</option>
            <option value={25}>Top 25</option>
            <option value={40}>Top 40</option>
          </select>
          <button
            type="button"
            disabled={isExtracting || !hasInput}
            onClick={() => void handleExtract()}
            className="apple-btn-primary flex flex-1 items-center justify-center gap-2 px-4 py-2.5 text-[13px] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isExtracting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Scanning…
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Discover Keywords
              </>
            )}
          </button>
        </div>

        {extractError && (
          <div
            role="alert"
            className="rounded-xl bg-[#FF3B30]/10 px-3.5 py-2.5 text-[13px] text-[#D70015]"
          >
            {extractError}
          </div>
        )}

        {/* Discovery Results */}
        {result && (
          <div className="space-y-3 border-t border-black/[0.06] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6E6E73]">
              <span>
                <strong className="font-semibold text-[#1D1D1F]">{result.keywords.length}</strong>{' '}
                keywords found
                {result.crawledPages.length > 0 && (
                  <>
                    {' '}
                    across <strong className="font-semibold text-[#1D1D1F]">{result.crawledPages.length}</strong>{' '}
                    page{result.crawledPages.length === 1 ? '' : 's'}
                  </>
                )}
              </span>
              <div className="flex items-center gap-2.5 font-medium">
                <button
                  type="button"
                  onClick={() => setSelectedKeys(new Set(result.keywords.map((k) => k.keyword)))}
                  className="text-[#0071E3] hover:underline"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedKeys(new Set())}
                  className="text-[#86868B] hover:text-[#1D1D1F]"
                >
                  Clear
                </button>
              </div>
            </div>

            {result.detectedBrand &&
              result.detectedBrand.toLowerCase() !== clientBrand.trim().toLowerCase() && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0071E3]/[0.07] px-3 py-2 text-[12px] text-[#1D1D1F]">
                  <span>
                    Brand detected: <strong className="font-semibold">{result.detectedBrand}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onUseDetectedBrand(result.detectedBrand!)}
                    className="rounded-full bg-[#0071E3] px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-[#0077ED]"
                  >
                    Apply
                  </button>
                </div>
              )}

            {result.crawledPages.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowCrawledPages((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0071E3] hover:underline"
                >
                  {showCrawledPages ? (
                    <>
                      Hide scanned pages
                      <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      View {result.crawledPages.length} scanned pages
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
                {showCrawledPages && (
                  <div className="soft-scroll mt-2 max-h-32 space-y-1 overflow-y-auto rounded-xl bg-[#F5F5F7] p-2.5">
                    {result.crawledPages.map((p) => (
                      <p key={p.url} className="truncate text-[11px] text-[#6E6E73]">
                        <span className="font-medium text-[#1D1D1F]">{p.title}</span> · {p.url}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="soft-scroll max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {result.keywords.map((item) => {
                const checked = selectedKeys.has(item.keyword);
                return (
                  <button
                    key={item.keyword}
                    type="button"
                    onClick={() => toggleCandidate(item.keyword)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
                      checked
                        ? 'bg-[#0071E3]/[0.07] text-[#1D1D1F]'
                        : 'bg-[#F5F5F7]/70 text-[#6E6E73] hover:bg-[#F5F5F7]'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                        checked
                          ? 'border-[#0071E3] bg-[#0071E3] text-white'
                          : 'border-black/20 bg-white'
                      }`}
                    >
                      {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{item.keyword}</p>
                      <p className="truncate text-[11px] capitalize text-[#86868B]">
                        {item.intent} · {item.topicCluster.replace(/-/g, ' ')}
                      </p>
                    </div>
                    <span className="tabular-nums shrink-0 text-[12px] font-medium text-[#6E6E73]">
                      {item.relevanceScore}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={selectedKeys.size === 0}
                onClick={() => onAppendKeywords(selectedInputs())}
                className="apple-btn-secondary px-3 py-2 text-[12px] disabled:opacity-40"
              >
                Add ({selectedKeys.size})
              </button>
              <button
                type="button"
                disabled={selectedKeys.size === 0}
                onClick={() => onReplaceAndRun(selectedInputs(), result.detectedBrand)}
                className="apple-btn-primary px-3 py-2 text-[12px] disabled:opacity-40"
              >
                Use &amp; Run Audit
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
