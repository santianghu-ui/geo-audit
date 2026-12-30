export type SearchIntent = 'commercial' | 'informational' | 'transactional' | 'navigational';
export type LLMEngine = 'chatgpt' | 'perplexity' | 'gemini' | 'claude';
export type SwotCategory = 'strength' | 'weakness' | 'opportunity' | 'threat';
export type ValidationCategory = 'core_service' | 'proprietary' | 'off_topic';
export type CompetitorRelationship = 'direct' | 'indirect';

export interface KeywordInput {
  keyword: string;
  intent: SearchIntent;
  monthlySearchVolume: number;
  topicCluster: string;
  sourceUrl?: string | null;
  onSite?: boolean;
}

export interface CompetitorProfileSummary {
  name: string;
  url?: string;
  relationship?: CompetitorRelationship;
  category?: string;
}

export interface BrandAuthorityScore {
  brand: string;
  isClient: boolean;
  relationship?: 'self' | CompetitorRelationship;
  category?: string;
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
  relationship?: CompetitorRelationship;
  category?: string;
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
  sourceUrl?: string | null;
  onSite?: boolean;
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

export interface CrawledPage {
  url: string;
  title: string;
  keywordCount?: number;
  wordCount?: number;
  anomaly?: 'placeholder_lorem' | 'thin_content' | null;
}

export interface FlaggedPageAnomaly {
  url: string;
  title: string;
  type: 'placeholder_lorem' | 'thin_content';
  wordCount: number;
  loremHits?: number;
}

export type KeywordGroup = 'industry_recommended' | 'site_extracted';

export interface GapAnalysisSummary {
  alignmentScore: number;
  totalIndustryKeywords: number;
  coveredOnSiteCount: number;
  missingFromSiteCount: number;
  siteExtractedCount: number;
  siteNoiseCount: number;
}

export interface IndustrySnapshot {
  primaryIndustry: string;
  subCategories: string[];
  topCrawledPages: CrawledPage[];
  flaggedAnomalies: FlaggedPageAnomaly[];
  siteKeywordCount: number;
  gapKeywordCount: number;
  alignmentScore?: number;
}

export interface AuditReportData {
  schemaVersion: string;
  generatedAt: string;
  updatedAt: string;
  clientBrand: string;
  competitors: string[];
  competitorProfiles?: CompetitorProfileSummary[];
  enginesProbed: LLMEngine[];
  totalKeywords: number;
  seed: number;
  swotSummary: SwotSummary;
  industrySnapshot?: IndustrySnapshot;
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
  relationship?: CompetitorRelationship;
  category?: string;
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
  industryVertical?: string;
  customerQuestions?: string;
}

export interface AuditedKeyword extends KeywordInput {
  keywordGroup?: KeywordGroup;
  coveredOnSite?: boolean;
  matchedPageUrl?: string | null;
  alignedWithIndustry?: boolean;
  relevanceScore: number;
  occurrences: number;
  sources: string[];
  sourceUrl?: string | null;
  onSite?: boolean;
  isGap?: boolean;
  bucketReason?: string;
  sampleContext: string;
  sourceType: 'client_site' | 'client_asset' | 'competitor_gap' | 'search_suggest';
  validationCategory: ValidationCategory;
  recommendedKeep: boolean;
  validationReason: string;
}

export interface HighLevelAuditResponse {
  detectedBrand: string | null;
  crawledPages: CrawledPage[];
  flaggedAnomalies?: FlaggedPageAnomaly[];
  industrySnapshot?: IndustrySnapshot;
  gapAnalysis?: GapAnalysisSummary;
  discoveredLinksCount: number;
  sitemapUrlsCount: number;
  analyzedAssets: string[];
  warnings: string[];
  summary: {
    coreService: number;
    proprietary: number;
    offTopic: number;
    onSiteCount?: number;
    gapCount?: number;
    industryRecommended?: number;
    industryCoveredOnSite?: number;
    industryMissingFromSite?: number;
    siteExtracted?: number;
    alignmentScore?: number;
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
