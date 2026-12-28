"""Validated configuration models for the GEO audit engine."""

from __future__ import annotations

import math
from dataclasses import dataclass, field

from geo_audit.models import LLMEngine


@dataclass(frozen=True, slots=True)
class AuthorityWeights:
    """Weights controlling the composite 0-100 Brand Authority Index."""

    citation_rate: float = 0.30
    mention_rate: float = 0.20
    prominence: float = 0.20
    sentiment: float = 0.10
    serp_visibility: float = 0.10
    ai_overview_citation: float = 0.10

    def __post_init__(self) -> None:
        values = (
            self.citation_rate,
            self.mention_rate,
            self.prominence,
            self.sentiment,
            self.serp_visibility,
            self.ai_overview_citation,
        )
        if any(v < 0.0 for v in values):
            raise ValueError("All authority weights must be non-negative")
        total = sum(values)
        if not math.isclose(total, 1.0, rel_tol=1e-6, abs_tol=1e-6):
            raise ValueError(f"Authority weights must sum to 1.0 (got {total:.4f})")


@dataclass(frozen=True, slots=True)
class SwotThresholds:
    """Deterministic thresholds for SWOT keyword classification."""

    strong_visibility: float = 60.0
    weak_visibility: float = 35.0
    threat_deficit_margin: float = 10.0
    contested_tolerance: float = 5.0
    strong_serp_rank_cutoff: int = 5

    def __post_init__(self) -> None:
        if not 0.0 <= self.weak_visibility < self.strong_visibility <= 100.0:
            raise ValueError(
                "Thresholds must satisfy 0 <= weak_visibility < strong_visibility <= 100"
            )
        if self.threat_deficit_margin <= 0.0:
            raise ValueError("threat_deficit_margin must be > 0")
        if self.contested_tolerance < 0.0:
            raise ValueError("contested_tolerance must be >= 0")
        if self.strong_serp_rank_cutoff < 1:
            raise ValueError("strong_serp_rank_cutoff must be >= 1")


@dataclass(frozen=True, slots=True)
class AuditConfig:
    """Top-level configuration for a GEO audit run."""

    client_brand: str
    competitors: tuple[str, ...]
    engines: tuple[LLMEngine, ...] = (
        LLMEngine.CHATGPT,
        LLMEngine.PERPLEXITY,
        LLMEngine.GEMINI,
        LLMEngine.CLAUDE,
    )
    prompt_templates: tuple[str, ...] = (
        "What are the best solutions for {keyword}?",
        "Compare the leading providers for {keyword} and cite authoritative sources.",
    )
    weights: AuthorityWeights = field(default_factory=AuthorityWeights)
    thresholds: SwotThresholds = field(default_factory=SwotThresholds)
    schema_version: str = "1.0.0"

    def __post_init__(self) -> None:
        client = self.client_brand.strip()
        if not client:
            raise ValueError("client_brand must be non-empty")
        object.__setattr__(self, "client_brand", client)

        normalized_competitors: list[str] = []
        seen = {client.lower()}
        for comp in self.competitors:
            cleaned = comp.strip()
            if not cleaned:
                continue
            key = cleaned.lower()
            if key not in seen:
                seen.add(key)
                normalized_competitors.append(cleaned)
        if not normalized_competitors:
            raise ValueError("At least one distinct competitor brand must be provided")
        object.__setattr__(self, "competitors", tuple(normalized_competitors))

        if not self.engines:
            raise ValueError("At least one LLM engine must be configured")
        if not self.prompt_templates:
            raise ValueError("At least one prompt template must be configured")

    @property
    def all_brands(self) -> tuple[str, ...]:
        """Return client brand followed by all competitors."""
        return (self.client_brand, *self.competitors)
