"""Ingestion layer interfaces, data sources, and deterministic mock providers."""

from geo_audit.ingestion.base import (
    AuditIngestionPipeline,
    IngestedAuditBundle,
    IngestionError,
    KeywordDataSource,
    LLMProbeIngestor,
    SearchPerformanceIngestor,
    SerpIngestor,
)
from geo_audit.ingestion.mocks import (
    MockGscIngestor,
    MockLLMProbeIngestor,
    MockSerpIngestor,
)
from geo_audit.ingestion.sources import (
    CsvKeywordSource,
    InMemoryKeywordSource,
    JsonKeywordSource,
    load_keyword_source,
)

__all__ = [
    "AuditIngestionPipeline",
    "CsvKeywordSource",
    "InMemoryKeywordSource",
    "IngestedAuditBundle",
    "IngestionError",
    "JsonKeywordSource",
    "KeywordDataSource",
    "LLMProbeIngestor",
    "MockGscIngestor",
    "MockLLMProbeIngestor",
    "MockSerpIngestor",
    "SearchPerformanceIngestor",
    "SerpIngestor",
    "load_keyword_source",
]
