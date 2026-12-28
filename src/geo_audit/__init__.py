"""Generative Engine Optimization (GEO) audit CLI package."""

from geo_audit.config import AuditConfig, AuthorityWeights, SwotThresholds
from geo_audit.models import (
    AuditReport,
    BrandAuthorityScore,
    BrandMention,
    CompetitorPosition,
    GscMetric,
    KeywordPositioning,
    KeywordRecord,
    LLMEngine,
    LLMProbeResult,
    SearchIntent,
    Sentiment,
    SerpResult,
    SwotCategory,
)

__all__ = [
    "AuditConfig",
    "AuditReport",
    "AuthorityWeights",
    "BrandAuthorityScore",
    "BrandMention",
    "CompetitorPosition",
    "GscMetric",
    "KeywordPositioning",
    "KeywordRecord",
    "LLMEngine",
    "LLMProbeResult",
    "SearchIntent",
    "Sentiment",
    "SerpResult",
    "SwotCategory",
    "SwotThresholds",
]

__version__ = "0.1.0"
