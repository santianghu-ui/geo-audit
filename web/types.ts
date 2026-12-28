export type SearchIntent = 'commercial' | 'informational' | 'transactional' | 'navigational';
export type LLMEngine = 'chatgpt' | 'perplexity' | 'gemini' | 'claude';
export type SwotCategory = 'strength' | 'weakness' | 'opportunity' | 'threat';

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

export interface ExtractedKeyword extends KeywordInput {
  relevanceScore: number;
  occurrences: number;
  sources: string[];
  sampleContext: string;
}

export interface CrawledPage {
  url: string;
  title: string;
}

export interface KeywordExtractionResponse {
  detectedBrand: string | null;
  crawledPages: CrawledPage[];
  discoveredLinksCount?: number;
  sitemapUrlsCount?: number;
  analyzedAssets: string[];
  warnings: string[];
  keywords: ExtractedKeyword[];
}
