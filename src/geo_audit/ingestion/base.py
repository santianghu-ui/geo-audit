"""Abstract base classes and ingestion pipeline orchestration."""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Sequence
from dataclasses import dataclass

from geo_audit.config import AuditConfig
from geo_audit.models import (
    GscMetric,
    KeywordRecord,
    LLMEngine,
    LLMProbeResult,
    SerpResult,
)


class IngestionError(RuntimeError):
    """Raised when a data ingestion provider fails to retrieve or parse audit inputs."""


class KeywordDataSource(ABC):
    """Abstract provider for seed keywords to evaluate in a GEO audit."""

    @abstractmethod
    def load_keywords(self) -> Sequence[KeywordRecord]:
        """Return canonical keyword records for auditing."""


class SearchPerformanceIngestor(ABC):
    """Abstract interface for Google Search Console (GSC) performance data."""

    @abstractmethod
    def fetch_metrics(
        self,
        keywords: Sequence[KeywordRecord],
        brand: str,
    ) -> Sequence[GscMetric]:
        """Fetch GSC clicks, impressions, CTR, and average position for a brand."""


class SerpIngestor(ABC):
    """Abstract interface for organic SERP and AI Overview snapshot providers."""

    @abstractmethod
    def fetch_serp(
        self,
        keywords: Sequence[KeywordRecord],
        brands: Sequence[str],
    ) -> Sequence[SerpResult]:
        """Fetch organic rankings and AI Overview citations for tracked brands."""


class LLMProbeIngestor(ABC):
    """Abstract interface for prompting generative engines and parsing brand mentions."""

    @abstractmethod
    def probe_engines(
        self,
        keywords: Sequence[KeywordRecord],
        brands: Sequence[str],
        engines: Sequence[LLMEngine],
        prompt_templates: Sequence[str],
    ) -> Sequence[LLMProbeResult]:
        """Execute prompt probes across generative engines and return parsed mentions."""


@dataclass(frozen=True, slots=True)
class IngestedAuditBundle:
    """Immutable snapshot of all raw signals collected during the ingestion stage."""

    keywords: tuple[KeywordRecord, ...]
    gsc_metrics: tuple[GscMetric, ...]
    serp_results: tuple[SerpResult, ...]
    llm_probes: tuple[LLMProbeResult, ...]


class AuditIngestionPipeline:
    """Coordinates modular ingestion providers into a normalized audit bundle."""

    def __init__(
        self,
        keyword_source: KeywordDataSource,
        gsc_ingestor: SearchPerformanceIngestor,
        serp_ingestor: SerpIngestor,
        llm_ingestor: LLMProbeIngestor,
    ) -> None:
        self._keyword_source = keyword_source
        self._gsc_ingestor = gsc_ingestor
        self._serp_ingestor = serp_ingestor
        self._llm_ingestor = llm_ingestor

    def run(self, config: AuditConfig) -> IngestedAuditBundle:
        """Execute all configured ingestors and return a deduplicated audit bundle."""
        raw_keywords = self._keyword_source.load_keywords()
        keywords = self._deduplicate_keywords(raw_keywords)
        if not keywords:
            raise IngestionError("No valid keywords were loaded from the keyword data source.")

        gsc_metrics = tuple(
            self._gsc_ingestor.fetch_metrics(keywords=keywords, brand=config.client_brand)
        )
        serp_results = tuple(
            self._serp_ingestor.fetch_serp(keywords=keywords, brands=config.all_brands)
        )
        llm_probes = tuple(
            self._llm_ingestor.probe_engines(
                keywords=keywords,
                brands=config.all_brands,
                engines=config.engines,
                prompt_templates=config.prompt_templates,
            )
        )
        return IngestedAuditBundle(
            keywords=keywords,
            gsc_metrics=gsc_metrics,
            serp_results=serp_results,
            llm_probes=llm_probes,
        )

    @staticmethod
    def _deduplicate_keywords(records: Sequence[KeywordRecord]) -> tuple[KeywordRecord, ...]:
        """Preserve first-seen order while deduplicating case-insensitively."""
        seen: set[str] = set()
        unique: list[KeywordRecord] = []
        for record in records:
            normalized = record.keyword.lower()
            if normalized not in seen:
                seen.add(normalized)
                unique.append(record)
        return tuple(unique)
