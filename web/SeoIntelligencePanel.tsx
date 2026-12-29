import { CheckCircle2, ExternalLink, Globe, ShieldCheck, TrendingUp, XCircle } from 'lucide-react';
import type { SeoEnrichmentResponse } from './types';

interface SeoIntelligencePanelProps {
  seoData: SeoEnrichmentResponse;
}

export function SeoIntelligencePanel({ seoData }: SeoIntelligencePanelProps) {
  const { trends, knowledgeGraph, technicalAudit } = seoData;

  return (
    <div className="space-y-6">
      {/* Google Trends & Live Search Demand */}
      <section className="apple-card p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#0071E3]" />
              <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                Google Trends &amp; Search Demand
              </h2>
            </div>
            <p className="mt-0.5 text-[12px] text-[#86868B]">
              Live market demand breadth and related searches for region {trends.geo}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={trends.compareKeywordsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="apple-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px]"
            >
              Compare Keywords in Trends
              <ExternalLink className="h-3 w-3 text-[#6E6E73]" />
            </a>
            {trends.compareBrandsUrl && (
              <a
                href={trends.compareBrandsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="apple-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px]"
              >
                Compare Brands in Trends
                <ExternalLink className="h-3 w-3 text-[#6E6E73]" />
              </a>
            )}
          </div>
        </div>

        {/* Keyword Demand Signals */}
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
                        {sig.demandTier} demand
                      </span>
                    </div>
                    <a
                      href={sig.trendsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0071E3] hover:underline"
                    >
                      View trend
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

        {/* Regional Trending Strip */}
        {trends.regionalTrending.length > 0 && (
          <div className="mt-4 border-t border-black/[0.06] pt-4">
            <p className="mb-2 text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
              Trending Today in {trends.geo} (Google Trends)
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
            <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
              Technical AI Readiness &amp; Open Knowledge Graph
            </h2>
          </div>
          <p className="mt-0.5 text-[12px] text-[#86868B]">
            Live inspection of AI crawler access, structured schema, llms.txt, and Wikidata entity presence
          </p>
        </div>

        <div className="divide-y divide-black/[0.05]">
          {technicalAudit.map((site) => {
            const entity = knowledgeGraph.find(
              (kg) => kg.brand.toLowerCase() === site.brand.toLowerCase()
            );
            const blockedBots = Object.entries(site.aiBots)
              .filter(([, status]) => status === 'blocked')
              .map(([bot]) => bot);

            return (
              <div
                key={site.brand}
                className={`p-6 ${site.isClient ? 'bg-[#0071E3]/[0.03]' : ''}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-[#1D1D1F]">{site.brand}</h3>
                      {site.isClient && (
                        <span className="rounded-full bg-[#0071E3]/12 px-2 py-0.5 text-[11px] font-medium text-[#0071E3]">
                          You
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
                          No Wikidata entity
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
                    <p className="text-[11px] text-[#86868B]">Technical Readiness</p>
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
                          AI crawlers allowed
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3.5 w-3.5" />
                          Blocking {blockedBots.join(', ')}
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
                        ? `Schema: ${site.schemaTypes.slice(0, 3).join(', ')}`
                        : 'No JSON-LD schema detected'}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        site.hasSitemap
                          ? 'bg-[#F5F5F7] text-[#424245]'
                          : 'bg-[#FF9F0A]/15 text-[#9A4E00]'
                      }`}
                    >
                      {site.hasSitemap ? 'Sitemap found' : 'No sitemap'}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        site.hasLlmsTxt
                          ? 'bg-[#0071E3]/10 text-[#005BB5]'
                          : 'bg-[#F5F5F7] text-[#86868B]'
                      }`}
                    >
                      {site.hasLlmsTxt ? 'llms.txt present' : 'No llms.txt'}
                    </span>
                  </div>
                ) : (
                  <p className="mt-3 text-[12px] text-[#86868B]">
                    Website URL not provided or unreachable for live technical inspection.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
