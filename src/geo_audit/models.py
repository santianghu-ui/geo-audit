"""Strictly typed domain models for the GEO audit pipeline."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum


class SearchIntent(StrEnum):
    """Commercial and informational intent classification for a search query."""

    INFORMATIONAL = "informational"
    COMMERCIAL = "commercial"
    TRANSACTIONAL = "transactional"
    NAVIGATIONAL = "navigational"


class LLMEngine(StrEnum):
    """Supported generative answer engines."""

    CHATGPT = "chatgpt"
    PERPLEXITY = "perplexity"
    GEMINI = "gemini"
    CLAUDE = "claude"


class Sentiment(StrEnum):
    """Polarity of a brand mention inside a generative engine response."""

    POSITIVE = "positive"
    NEUTRAL = "neutral"
    NEGATIVE = "negative"


class SwotCategory(StrEnum):
    """Strategic SWOT classification for keyword-level competitive positioning."""

    STRENGTH = "strength"
    WEAKNESS = "weakness"
    OPPORTUNITY = "opportunity"
    THREAT = "threat"


@dataclass(frozen=True, slots=True)
class KeywordRecord:
    """Canonical keyword entry ingested for auditing."""

    keyword: str
    intent: SearchIntent = SearchIntent.COMMERCIAL
    monthly_search_volume: int = 0
    topic_cluster: str = "general"

    def __post_init__(self) -> None:
        cleaned = " ".join(self.keyword.strip().split())
        if not cleaned:
            raise ValueError("keyword must be a non-empty string")
        object.__setattr__(self, "keyword", cleaned)
        if self.monthly_search_volume < 0:
            raise ValueError("monthly_search_volume must be non-negative")
        cluster = self.topic_cluster.strip() or "general"
        object.__setattr__(self, "topic_cluster", cluster)


@dataclass(frozen=True, slots=True)
class GscMetric:
    """Google Search Console performance telemetry for a brand/keyword pair."""

    keyword: str
    brand: str
    clicks: int
    impressions: int
    ctr: float
    average_position: float

    def __post_init__(self) -> None:
        if self.clicks < 0 or self.impressions < 0:
            raise ValueError("clicks and impressions must be non-negative")
        if not 0.0 <= self.ctr <= 1.0:
            raise ValueError("ctr must be between 0.0 and 1.0")
        if self.average_position < 1.0:
            raise ValueError("average_position must be >= 1.0")


@dataclass(frozen=True, slots=True)
class SerpResult:
    """Single organic SERP ranking entry with AI Overview citation telemetry."""

    keyword: str
    rank: int
    brand: str
    url: str
    has_ai_overview: bool
    cited_in_ai_overview: bool

    def __post_init__(self) -> None:
        if self.rank < 1:
            raise ValueError("rank must be >= 1")
        if self.cited_in_ai_overview and not self.has_ai_overview:
            raise ValueError("cited_in_ai_overview cannot be True when has_ai_overview is False")


@dataclass(frozen=True, slots=True)
class BrandMention:
    """Brand presence, citation, prominence, and sentiment within an LLM response."""

    brand: str
    mentioned: bool
    cited_with_link: bool
    prominence_rank: int | None
    sentiment: Sentiment
    sentiment_score: float

    def __post_init__(self) -> None:
        if self.cited_with_link and not self.mentioned:
            raise ValueError("cited_with_link cannot be True when mentioned is False")
        if self.prominence_rank is not None and self.prominence_rank < 1:
            raise ValueError("prominence_rank must be >= 1 when specified")
        if not -1.0 <= self.sentiment_score <= 1.0:
            raise ValueError("sentiment_score must be between -1.0 and 1.0")


@dataclass(frozen=True, slots=True)
class LLMProbeResult:
    """Result of executing a generative engine prompt probe for a keyword."""

    keyword: str
    prompt_template: str
    rendered_prompt: str
    engine: LLMEngine
    mentions: tuple[BrandMention, ...]
    response_excerpt: str = ""


@dataclass(frozen=True, slots=True)
class BrandAuthorityScore:
    """Composite brand authority benchmark across generative and traditional search."""

    brand: str
    is_client: bool
    authority_index: float
    citation_rate: float
    mention_rate: float
    avg_prominence_score: float
    avg_sentiment_score: float
    serp_visibility_score: float
    ai_overview_citation_rate: float


@dataclass(frozen=True, slots=True)
class CompetitorPosition:
    """Keyword-level visibility summary for a single competitor."""

    brand: str
    serp_rank: int | None
    llm_visibility_score: float
    cited_count: int
    probe_count: int


@dataclass(frozen=True, slots=True)
class KeywordPositioning:
    """Comparative client vs. competitor keyword audit and SWOT assignment."""

    keyword: str
    intent: SearchIntent
    topic_cluster: str
    monthly_search_volume: int
    client_serp_rank: int | None
    client_gsc_clicks: int
    client_gsc_impressions: int
    client_llm_visibility: float
    top_competitor: str | None
    top_competitor_serp_rank: int | None
    top_competitor_llm_visibility: float
    visibility_gap: float
    competitor_positions: tuple[CompetitorPosition, ...]
    swot_category: SwotCategory
    rationale: str
    recommended_action: str


@dataclass(frozen=True, slots=True)
class AuditReport:
    """Complete GEO audit output ready for rendering into JSON or Markdown."""

    schema_version: str
    generated_at: str
    client_brand: str
    competitors: tuple[str, ...]
    engines_probed: tuple[LLMEngine, ...]
    total_keywords: int
    authority_scores: tuple[BrandAuthorityScore, ...]
    keyword_positions: tuple[KeywordPositioning, ...]
    swot_summary: dict[SwotCategory, int] = field(default_factory=dict)
    key_insights: tuple[str, ...] = ()
