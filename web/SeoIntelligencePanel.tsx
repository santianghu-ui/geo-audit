import { useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Globe,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type { TranslationDict } from './i18n';
import type {
  SeoEnrichmentResponse,
  TechnicalGeoAuditItem,
  WikidataEntityInfo,
} from './types';

interface SeoIntelligencePanelProps {
  seoData: SeoEnrichmentResponse;
  t: TranslationDict;
}

interface RemediationCard {
  id: string;
  priority: 'high' | 'medium' | 'quick';
  title: string;
  why: string;
  steps: readonly string[];
  snippet?: string;
}

function buildClientGuide(
  site: TechnicalGeoAuditItem,
  entity: WikidataEntityInfo | undefined,
  t: TranslationDict
): RemediationCard[] {
  const g = t.seoPanel.guide.items;
  const brand = site.brand || 'Client Brand';
  const cleanUrl = (site.url || 'https://clientdomain.com').replace(/\/+$/, '');

  if (!site.reachable) {
    return [
      {
        id: 'unreachable',
        priority: 'high',
        title: g.unreachable.title,
        why: g.unreachable.why,
        steps: g.unreachable.steps,
      },
    ];
  }

  const cards: RemediationCard[] = [];

  const blockedBots = Object.entries(site.aiBots)
    .filter(([, status]) => status === 'blocked')
    .map(([bot]) => bot);

  if (blockedBots.length > 0) {
    cards.push({
      id: 'ai-bots',
      priority: 'high',
      title: g.aiBots.title,
      why: g.aiBots.why,
      steps: g.aiBots.steps,
      snippet: [
        'User-agent: GPTBot',
        'Allow: /',
        '',
        'User-agent: OAI-SearchBot',
        'Allow: /',
        '',
        'User-agent: PerplexityBot',
        'Allow: /',
        '',
        'User-agent: ClaudeBot',
        'Allow: /',
        '',
        'User-agent: Google-Extended',
        'Allow: /',
      ].join('\n'),
    });
  }

  if (site.schemaTypes.length === 0) {
    cards.push({
      id: 'schema',
      priority: 'high',
      title: g.schema.title,
      why: g.schema.why,
      steps: g.schema.steps,
      snippet: `<script type="application/ld+json">\n${JSON.stringify(
        {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: brand,
          url: cleanUrl,
          sameAs: [
            'https://www.instagram.com/clienthandle',
            'https://www.linkedin.com/company/clientcompany',
          ],
        },
        null,
        2
      )}\n</script>`,
    });
  }

  if (!site.hasLlmsTxt) {
    cards.push({
      id: 'llms-txt',
      priority: 'medium',
      title: g.llmsTxt.title,
      why: g.llmsTxt.why,
      steps: g.llmsTxt.steps,
      snippet: [
        `# ${brand}`,
        '',
        `> Official overview of ${brand}'s core services, plans, and customer resources.`,
        '',
        '## Key Pages',
        `- [Home](${cleanUrl}/)`,
        `- [Services & Plans](${cleanUrl}/services/)`,
        `- [Pricing](${cleanUrl}/pricing/)`,
        `- [About](${cleanUrl}/about/)`,
      ].join('\n'),
    });
  }

  if (!entity?.found) {
    cards.push({
      id: 'wikidata',
      priority: 'medium',
      title: g.wikidata.title,
      why: g.wikidata.why,
      steps: g.wikidata.steps,
    });
  }

  if (!site.hasSitemap) {
    cards.push({
      id: 'sitemap',
      priority: 'quick',
      title: g.sitemap.title,
      why: g.sitemap.why,
      steps: g.sitemap.steps,
      snippet: `Sitemap: ${cleanUrl}/sitemap.xml`,
    });
  }

  if (!site.hasMetaDescription || site.h1Count === 0 || !site.hasCanonical) {
    cards.push({
      id: 'on-page',
      priority: 'quick',
      title: g.onPage.title,
      why: g.onPage.why,
      steps: g.onPage.steps,
      snippet: [
        `<link rel="canonical" href="${cleanUrl}/" />`,
        `<meta name="description" content="${brand} — concise summary of the client’s core offering and target audience." />`,
      ].join('\n'),
    });
  }

  return cards;
}

export function SeoIntelligencePanel({ seoData, t }: SeoIntelligencePanelProps) {
  const { trends, knowledgeGraph, technicalAudit } = seoData;
  const [guideOpen, setGuideOpen] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopySnippet = async (id: string, snippet: string) => {
    await navigator.clipboard.writeText(snippet);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Google Trends & Live Search Demand */}
      <section className="apple-card p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#0071E3]" />
              <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                {t.seoPanel.trendsTitle}
              </h2>
            </div>
            <p className="mt-0.5 text-[12px] text-[#86868B]">
              {t.seoPanel.trendsSubtitle(trends.geo)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={trends.compareKeywordsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="apple-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px]"
            >
              {t.seoPanel.compareKeywords}
              <ExternalLink className="h-3 w-3 text-[#6E6E73]" />
            </a>
            {trends.compareBrandsUrl && (
              <a
                href={trends.compareBrandsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="apple-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px]"
              >
                {t.seoPanel.compareBrands}
                <ExternalLink className="h-3 w-3 text-[#6E6E73]" />
              </a>
            )}
          </div>
        </div>

        {trends.keywordSignals.length > 0 && (
          <div className="space-y-2.5">
            {trends.keywordSignals.map((sig) => {
              const tierStyle =
                sig.demandTier === 'High'
                  ? 'bg-[#34C759]/12 text-[#1D7A34]'
                  : sig.demandTier === 'Moderate'
                    ? 'bg-[#0071E3]/10 text-[#005BB5]'
                    : 'bg-black/[0.06] text-[#6E6E73]';
              return (
                <div
                  key={sig.keyword}
                  className="rounded-2xl bg-[#FAFAFC] p-4 ring-1 ring-black/[0.05]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[14px] font-medium text-[#1D1D1F]">{sig.keyword}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${tierStyle}`}
                      >
                        {t.seoPanel.demandLabel(sig.demandTier)}
                      </span>
                    </div>
                    <a
                      href={sig.trendsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0071E3] hover:underline"
                    >
                      {t.seoPanel.viewTrend}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  {sig.relatedQueries.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {sig.relatedQueries.map((rq) => (
                        <span
                          key={rq}
                          className="rounded-full bg-white px-2.5 py-0.5 text-[11px] text-[#424245] ring-1 ring-black/[0.06]"
                        >
                          {rq}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {trends.regionalTrending.length > 0 && (
          <div className="mt-4 border-t border-black/[0.06] pt-4">
            <p className="mb-2 text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
              {t.seoPanel.trendingToday(trends.geo)}
            </p>
            <div className="flex flex-wrap gap-2">
              {trends.regionalTrending.map((item) => (
                <span
                  key={item.topic}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1 text-[12px] text-[#1D1D1F]"
                >
                  <span>{item.topic}</span>
                  <span className="tabular-nums text-[11px] text-[#86868B]">
                    {item.approxTraffic}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Open-Source SEO, Knowledge Graph & AI Crawler Readiness */}
      <section className="apple-card overflow-hidden">
        <div className="border-b border-black/[0.06] px-6 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#0071E3]" />
            <h2 className="text-[16px] font-semibold text-[#1D1D1F]">{t.seoPanel.techTitle}</h2>
          </div>
          <p className="mt-0.5 text-[12px] text-[#86868B]">{t.seoPanel.techSubtitle}</p>
        </div>

        <div className="divide-y divide-black/[0.05]">
          {technicalAudit.map((site) => {
            const entity = knowledgeGraph.find(
              (kg) => kg.brand.toLowerCase() === site.brand.toLowerCase()
            );
            const blockedBots = Object.entries(site.aiBots)
              .filter(([, status]) => status === 'blocked')
              .map(([bot]) => bot);

            const guideCards = site.isClient ? buildClientGuide(site, entity, t) : [];

            return (
              <div
                key={site.brand}
                className={`p-6 ${site.isClient ? 'bg-[#0071E3]/[0.025]' : ''}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-[#1D1D1F]">{site.brand}</h3>
                      {site.isClient && (
                        <span className="rounded-full bg-[#0071E3]/12 px-2 py-0.5 text-[11px] font-medium text-[#0071E3]">
                          {t.report.youBadge}
                        </span>
                      )}
                      {entity?.found && entity.wikidataUrl ? (
                        <a
                          href={entity.wikidataUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#1D7A34] hover:underline"
                        >
                          Wikidata {entity.qid}
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ) : (
                        <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] text-[#86868B]">
                          {t.seoPanel.noEntity}
                        </span>
                      )}
                    </div>
                    {site.url && (
                      <p className="mt-0.5 flex items-center gap-1 text-[12px] text-[#86868B]">
                        <Globe className="h-3 w-3" />
                        {site.url}
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <span className="tabular-nums text-[22px] font-semibold text-[#1D1D1F]">
                      {site.reachable ? site.geoReadinessScore : '—'}
                    </span>
                    <span className="text-[12px] text-[#86868B]"> / 100</span>
                    <p className="text-[11px] text-[#86868B]">{t.seoPanel.techReadiness}</p>
                  </div>
                </div>

                {site.reachable ? (
                  <div className="mt-4 flex flex-wrap gap-2 text-[12px]">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        blockedBots.length === 0
                          ? 'bg-[#34C759]/12 text-[#1D7A34]'
                          : 'bg-[#FF3B30]/10 text-[#C81E1E]'
                      }`}
                    >
                      {blockedBots.length === 0 ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t.seoPanel.aiCrawlersAllowed}
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3.5 w-3.5" />
                          {t.seoPanel.blockingBots} {blockedBots.join(', ')}
                        </>
                      )}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        site.schemaTypes.length > 0
                          ? 'bg-[#34C759]/12 text-[#1D7A34]'
                          : 'bg-[#FF9F0A]/15 text-[#9A4E00]'
                      }`}
                    >
                      {site.schemaTypes.length > 0
                        ? `${t.seoPanel.schemaPrefix} ${site.schemaTypes.slice(0, 3).join(', ')}`
                        : t.seoPanel.noSchema}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        site.hasSitemap
                          ? 'bg-[#F5F5F7] text-[#424245]'
                          : 'bg-[#FF9F0A]/15 text-[#9A4E00]'
                      }`}
                    >
                      {site.hasSitemap ? t.seoPanel.sitemapFound : t.seoPanel.noSitemap}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        site.hasLlmsTxt
                          ? 'bg-[#0071E3]/10 text-[#005BB5]'
                          : 'bg-[#F5F5F7] text-[#86868B]'
                      }`}
                    >
                      {site.hasLlmsTxt ? t.seoPanel.llmsPresent : t.seoPanel.noLlms}
                    </span>
                  </div>
                ) : (
                  <p className="mt-3 text-[12px] text-[#86868B]">{t.seoPanel.unreachable}</p>
                )}

                {/* Actionable Mini Guide for Client's Missing Pieces */}
                {site.isClient && (
                  <div className="mt-5 border-t border-black/[0.06] pt-4">
                    {guideCards.length === 0 ? (
                      <p className="inline-flex items-center gap-2 rounded-full bg-[#34C759]/12 px-3.5 py-1.5 text-[12px] font-medium text-[#1D7A34]">
                        <CheckCircle2 className="h-4 w-4" />
                        {t.seoPanel.guide.allGood}
                      </p>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setGuideOpen((prev) => !prev)}
                          className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#0071E3] shadow-2xs ring-1 ring-black/[0.07] transition hover:bg-[#F5F5F7]"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>
                            {guideOpen
                              ? t.seoPanel.guide.toggleHide
                              : t.seoPanel.guide.toggleShow(guideCards.length)}
                          </span>
                          {guideOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>

                        {guideOpen && (
                          <div className="mt-4 space-y-3">
                            {guideCards.map((card, index) => {
                              const priorityStyle =
                                card.priority === 'high'
                                  ? {
                                      label: t.seoPanel.guide.priorityHigh,
                                      cls: 'bg-[#FF3B30]/10 text-[#C81E1E]',
                                    }
                                  : card.priority === 'medium'
                                    ? {
                                        label: t.seoPanel.guide.priorityMedium,
                                        cls: 'bg-[#0071E3]/10 text-[#005BB5]',
                                      }
                                    : {
                                        label: t.seoPanel.guide.priorityQuick,
                                        cls: 'bg-[#FF9F0A]/15 text-[#9A4E00]',
                                      };
                              const isCopied = copiedId === card.id;
                              return (
                                <div
                                  key={card.id}
                                  className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.06]"
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="flex items-center gap-2.5">
                                      <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1D1D1F] text-[11px] font-semibold text-white">
                                        {index + 1}
                                      </span>
                                      <h4 className="text-[14px] font-semibold text-[#1D1D1F]">
                                        {card.title}
                                      </h4>
                                    </div>
                                    <span
                                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${priorityStyle.cls}`}
                                    >
                                      {priorityStyle.label}
                                    </span>
                                  </div>

                                  <p className="mt-2 text-[13px] leading-relaxed text-[#6E6E73]">
                                    {card.why}
                                  </p>

                                  <ol className="mt-2.5 space-y-1.5 pl-4 text-[13px] leading-relaxed text-[#1D1D1F] list-decimal">
                                    {card.steps.map((stepText, stepIdx) => (
                                      <li key={stepIdx}>{stepText}</li>
                                    ))}
                                  </ol>

                                  {card.snippet && (
                                    <div className="mt-3 overflow-hidden rounded-xl bg-[#F5F5F7] ring-1 ring-black/[0.05]">
                                      <div className="flex items-center justify-between border-b border-black/[0.05] px-3 py-1.5">
                                        <span className="text-[11px] font-medium text-[#86868B]">
                                          {card.id === 'schema'
                                            ? 'JSON-LD'
                                            : card.id === 'llms-txt'
                                              ? '/llms.txt'
                                              : card.id === 'ai-bots' || card.id === 'sitemap'
                                                ? '/robots.txt'
                                                : 'HTML <head>'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleCopySnippet(card.id, card.snippet!)
                                          }
                                          className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#1D1D1F] shadow-2xs ring-1 ring-black/[0.06] transition hover:bg-[#FAFAFC]"
                                        >
                                          {isCopied ? (
                                            <>
                                              <Check className="h-3 w-3 text-[#248A3D]" />
                                              {t.seoPanel.guide.copiedSnippet}
                                            </>
                                          ) : (
                                            <>
                                              <Copy className="h-3 w-3 text-[#6E6E73]" />
                                              {t.seoPanel.guide.copySnippet}
                                            </>
                                          )}
                                        </button>
                                      </div>
                                      <pre className="soft-scroll overflow-x-auto p-3 text-[11px] leading-relaxed text-[#424245]">
                                        <code>{card.snippet}</code>
                                      </pre>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
