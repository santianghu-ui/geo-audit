import { useRef, useState } from 'react';
import {
  CheckSquare,
  FileText,
  Globe,
  Loader2,
  Sparkles,
  Square,
  Upload,
  Wand2,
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
        setExtractError(`"${file.name}" exceeds the 500 KB per-asset limit.`);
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
        throw new Error(payload.error || 'Unable to extract keywords from the provided sources.');
      }
      setResult(payload);
      setSelectedKeys(new Set(payload.keywords.map((k) => k.keyword)));
      setShowCrawledPages(false);
    } catch (err: unknown) {
      setExtractError(err instanceof Error ? err.message : 'Keyword extraction failed.');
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
    <section className="rounded-2xl border border-indigo-500/30 bg-gradient-to-b from-indigo-950/30 to-slate-900/70 p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-white">Extract from Website &amp; Assets</h2>
        </div>
        <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
          Full-Site BFS
        </span>
      </div>

      <p className="mb-3.5 text-xs text-slate-400">
        Crawl internal pages &amp; sitemaps and analyze brand documents (English &amp; Spanish) to
        discover GEO keywords, intents, and topic clusters.
      </p>

      <div className="space-y-3">
        {/* Website URL */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Client Website URL
          </label>
          <div className="relative">
            <Globe className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://example.com"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pr-3 pl-8 text-xs text-white outline-none focus:border-indigo-500"
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-400">
              <input
                type="checkbox"
                checked={crawlInternalPages}
                onChange={(e) => setCrawlInternalPages(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950 accent-indigo-500"
              />
              Full-site BFS + sitemap crawl
            </label>
            {crawlInternalPages && (
              <select
                value={maxPages}
                onChange={(e) => setMaxPages(Number(e.target.value))}
                aria-label="Maximum pages to crawl"
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 outline-none"
              >
                <option value={5}>Up to 5 pages</option>
                <option value={15}>Up to 15 pages</option>
                <option value={25}>Up to 25 pages</option>
              </select>
            )}
          </div>
        </div>

        {/* Client Assets Upload */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">
              Client Assets ({assets.length}/10)
            </label>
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
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-indigo-500/60 hover:text-white"
            >
              <Upload className="h-3 w-3" />
              Upload Files
            </button>
          </div>
          {assets.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {assets.map((asset, idx) => (
                <span
                  key={`${asset.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-300"
                >
                  <FileText className="h-3 w-3 text-indigo-400" />
                  <span className="max-w-[140px] truncate">{asset.name}</span>
                  <button
                    type="button"
                    onClick={() => setAssets((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`Remove ${asset.name}`}
                    className="text-slate-500 hover:text-rose-400"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <textarea
            rows={2}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Or paste product brief, pitch deck copy, landing page text, or feature list..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-xs text-white outline-none focus:border-indigo-500"
          />
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2">
          <select
            value={maxKeywords}
            onChange={(e) => setMaxKeywords(Number(e.target.value))}
            aria-label="Maximum keywords to extract"
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 outline-none"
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
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-500/90 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
          >
            {isExtracting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Crawling &amp; Extracting...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Extract Keywords
              </>
            )}
          </button>
        </div>

        {extractError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            {extractError}
          </div>
        )}

        {/* Extraction Results Review */}
        {result && (
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                Found <strong className="text-white">{result.keywords.length}</strong> keywords
                {result.crawledPages.length > 0 && (
                  <>
                    {' '}
                    · <strong className="text-slate-200">{result.crawledPages.length}</strong>{' '}
                    page(s)
                    {typeof result.discoveredLinksCount === 'number' &&
                      result.discoveredLinksCount > result.crawledPages.length && (
                        <> ({result.discoveredLinksCount} links found)</>
                      )}
                  </>
                )}
                {result.analyzedAssets.length > 0 && (
                  <> · {result.analyzedAssets.length} asset(s)</>
                )}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedKeys(new Set(result.keywords.map((k) => k.keyword)))}
                  className="text-indigo-300 hover:text-indigo-200"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedKeys(new Set())}
                  className="text-slate-400 hover:text-slate-200"
                >
                  None
                </button>
              </div>
            </div>

            {result.detectedBrand &&
              result.detectedBrand.toLowerCase() !== clientBrand.trim().toLowerCase() && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] text-indigo-200">
                  <span>
                    Detected brand: <strong>{result.detectedBrand}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onUseDetectedBrand(result.detectedBrand!)}
                    className="rounded bg-indigo-500 px-2 py-0.5 font-semibold text-white hover:bg-indigo-400"
                  >
                    Use Brand
                  </button>
                </div>
              )}

            {result.crawledPages.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowCrawledPages((prev) => !prev)}
                  className="text-[11px] font-medium text-indigo-300 hover:text-indigo-200"
                >
                  {showCrawledPages
                    ? `Hide ${result.crawledPages.length} crawled pages`
                    : `View all ${result.crawledPages.length} crawled pages`}
                  {result.sitemapUrlsCount ? ` (${result.sitemapUrlsCount} via sitemap)` : ''}
                </button>
                {showCrawledPages && (
                  <div className="mt-1.5 max-h-32 space-y-1 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900/60 p-2">
                    {result.crawledPages.map((p) => (
                      <p key={p.url} className="truncate text-[10px] text-slate-400">
                        <span className="text-slate-200">{p.title}</span> — {p.url}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {result.keywords.map((item) => {
                const checked = selectedKeys.has(item.keyword);
                return (
                  <button
                    key={item.keyword}
                    type="button"
                    onClick={() => toggleCandidate(item.keyword)}
                    className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                      checked
                        ? 'border-indigo-500/40 bg-indigo-500/10 text-white'
                        : 'border-slate-800 bg-slate-900/50 text-slate-400'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    ) : (
                      <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{item.keyword}</span>
                        <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                          {item.relevanceScore}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[10px] text-slate-400">
                        {item.intent} · {item.topicCluster} · ~
                        {item.monthlySearchVolume.toLocaleString('en-US')}/mo
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={selectedKeys.size === 0}
                onClick={() => onAppendKeywords(selectedInputs())}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
              >
                Append ({selectedKeys.size})
              </button>
              <button
                type="button"
                disabled={selectedKeys.size === 0}
                onClick={() => onReplaceAndRun(selectedInputs(), result.detectedBrand)}
                className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
              >
                Replace &amp; Audit
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
