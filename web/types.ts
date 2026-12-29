export type SearchIntent = 'commercial' | 'informational' | 'transactional' | 'navigational';
export type LLMEngine = 'chatgpt' | 'perplexity' | 'gemini' | 'claude';
export type SwotCategory = 'strength' | 'weakness' | 'opportunity' | 'threat';
export type ValidationCategory = 'core_service' | 'proprietary' | 'off_topic';

export interface KeywordInput {
  keyword: string;
  intent: SearchIntent;
  monthlySearchVolume: number;
  topicCluster: string;
}

export interface BrandAuthorityScore {
  brand: string;
  isClient: boolean;
  authorityIndex: number;
  citationRate: number;
  mentionRate: number;
  avgProminenceScore: number;
  avgSentimentScore: number;
  serpVisibilityScore: number;
  aiOverviewCitationRate: number;
}

export interface CompetitorPosition {
  brand: string;
  serpRank: number | null;
  llmVisibilityScore: number;
  citedCount: number;
  probeCount: number;
}

export interface KeywordPositioning {
  keyword: string;
  intent: SearchIntent;
  topicCluster: string;
  monthlySearchVolume: number;
  clientSerpRank: number | null;
  clientGscClicks: number;
  clientGscImpressions: number;
  clientLlmVisibility: number;
  topCompetitor: string | null;
  topCompetitorSerpRank: number | null;
  topCompetitorLlmVisibility: number;
  visibilityGap: number;
  competitorPositions: CompetitorPosition[];
  swotCategory: SwotCategory;
  rationale: string;
  recommendedAction: string;
}

export interface SwotSummary {
  strength: number;
  weakness: number;
  opportunity: number;
  threat: number;
}

export interface AuditReportData {
  schemaVersion: string;
  generatedAt: string;
  updatedAt: string;
  clientBrand: string;
  competitors: string[];
  enginesProbed: LLMEngine[];
  totalKeywords: number;
  seed: number;
  swotSummary: SwotSummary;
  authorityScores: BrandAuthorityScore[];
  keywordPositions: KeywordPositioning[];
  keyInsights: string[];
}

export interface AuditWorkspaceDoc {
  id: string;
  ownerId: string;
  name: string;
  clientBrand: string;
  competitors: string[];
  engines: LLMEngine[];
  strongThreshold: number;
  weakThreshold: number;
  keywords: KeywordInput[];
  createdAt: string;
  updatedAt: string;
}

export interface AuditRunDoc extends AuditReportData {
  id: string;
  ownerId: string;
  workspaceId?: string;
  title: string;
  notes?: string;
}

export interface UploadedAsset {
  name: string;
  content: string;
  sizeBytes: number;
}

export interface CompetitorProfile {
  name: string;
  url: string;
  verified: boolean;
  title: string;
  description: string;
  keyLinks: string[];
  wikidataQid: string | null;
  wikidataUrl: string | null;
}

export interface BusinessContext {
  productsServices: string;
  targetAudience: string;
  geography: string;
  differentiators: string;
  primaryGoal: string;
}

export interface CrawledPage {
  url: string;
  title: string;
}

export interface AuditedKeyword extends KeywordInput {
  relevanceScore: number;
  occurrences: number;
  sources: string[];
  sampleContext: string;
  sourceType: 'client_site' | 'client_asset' | 'competitor_gap' | 'search_suggest';
  validationCategory: ValidationCategory;
  recommendedKeep: boolean;
  validationReason: string;
}

export interface HighLevelAuditResponse {
  detectedBrand: string | null;
  crawledPages: CrawledPage[];
  discoveredLinksCount: number;
  sitemapUrlsCount: number;
  analyzedAssets: string[];
  warnings: string[];
  summary: {
    coreService: number;
    proprietary: number;
    offTopic: number;
  };
  keywords: AuditedKeyword[];
}

export interface TrendsKeywordSignal {
  keyword: string;
  suggestionCount: number;
  demandTier: 'High' | 'Moderate' | 'Niche';
  relatedQueries: string[];
  trendsUrl: string;
}

export interface WikidataEntityInfo {
  brand: string;
  isClient: boolean;
  found: boolean;
  qid: string | null;
  label: string | null;
  description: string | null;
  officialWebsite: string | null;
  wikidataUrl: string | null;
}

export interface TechnicalGeoAuditItem {
  brand: string;
  isClient: boolean;
  url: string | null;
  reachable: boolean;
  geoReadinessScore: number;
  https: boolean;
  hasLlmsTxt: boolean;
  hasSitemap: boolean;
  hasMetaDescription: boolean;
  hasCanonical: boolean;
  h1Count: number;
  schemaTypes: string[];
  aiBots: Record<string, string>;
}

export interface SeoEnrichmentResponse {
  generatedAt: string;
  sources: string[];
  trends: {
    geo: string;
    status: string;
    compareKeywordsUrl: string;
    compareBrandsUrl: string | null;
    keywordSignals: TrendsKeywordSignal[];
    regionalTrending: { topic: string; approxTraffic: string }[];
  };
  knowledgeGraph: WikidataEntityInfo[];
  technicalAudit: TechnicalGeoAuditItem[];
}
