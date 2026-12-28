"""Deterministic mock ingestors for GSC, SERP, and LLM prompt probes.

These mocks satisfy the abstract ingestion interfaces so the full GEO audit
pipeline can be tested, demoed, and benchmarked prior to wiring production APIs
(Google Search Console, DataForSEO/SerpAPI, OpenAI, Perplexity, Gemini, Claude).
"""

from __future__ import annotations

import hashlib
import random
from collections.abc import Mapping, Sequence

from geo_audit.ingestion.base import (
    LLMProbeIngestor,
    SearchPerformanceIngestor,
    SerpIngestor,
)
from geo_audit.models import (
    BrandMention,
    GscMetric,
    KeywordRecord,
    LLMEngine,
    LLMProbeResult,
    Sentiment,
    SerpResult,
)


def _deterministic_rng(*parts: str | int) -> random.Random:
    """Create a reproducible RNG keyed by arbitrary domain attributes."""
    digest = hashlib.blake2b(
        "::".join(str(part).lower() for part in parts).encode("utf-8"),
        digest_size=16,
    ).digest()
    return random.Random(int.from_bytes(digest, "big"))


def _slugify(value: str) -> str:
    return "-".join(
        "".join(ch for ch in token.lower() if ch.isalnum())
        for token in value.split()
        if any(ch.isalnum() for ch in token)
    ) or "page"


class MockGscIngestor(SearchPerformanceIngestor):
    """Deterministic mock for Google Search Console performance telemetry."""

    def __init__(self, seed: int = 42) -> None:
        self._seed = seed

    def fetch_metrics(
        self,
        keywords: Sequence[KeywordRecord],
        brand: str,
    ) -> Sequence[GscMetric]:
        metrics: list[GscMetric] = []
        for record in keywords:
            rng = _deterministic_rng("gsc", self._seed, brand, record.keyword)
            base_volume = record.monthly_search_volume or rng.randint(300, 6000)
            average_position = round(rng.uniform(1.4, 24.0), 1)
            impressions = max(50, int(base_volume * rng.uniform(0.35, 1.15)))
            # Position-decay CTR curve
            expected_ctr = max(0.008, min(0.32, 0.34 / (average_position**0.85)))
            ctr = round(min(1.0, max(0.002, expected_ctr * rng.uniform(0.75, 1.25))), 4)
            clicks = min(impressions, round(impressions * ctr))
            actual_ctr = round(clicks / impressions, 4) if impressions > 0 else 0.0
            metrics.append(
                GscMetric(
                    keyword=record.keyword,
                    brand=brand,
                    clicks=clicks,
                    impressions=impressions,
                    ctr=actual_ctr,
                    average_position=average_position,
                )
            )
        return tuple(metrics)


class MockSerpIngestor(SerpIngestor):
    """Deterministic mock for SERP rankings and Google AI Overview citations."""

    def __init__(
        self,
        seed: int = 42,
        brand_strengths: Mapping[str, float] | None = None,
    ) -> None:
        self._seed = seed
        self._brand_strengths = {
            name.lower(): score for name, score in (brand_strengths or {}).items()
        }

    def fetch_serp(
        self,
        keywords: Sequence[KeywordRecord],
        brands: Sequence[str],
    ) -> Sequence[SerpResult]:
        results: list[SerpResult] = []
        for record in keywords:
            kw_rng = _deterministic_rng("serp_kw", self._seed, record.keyword)
            has_ai_overview = kw_rng.random() < 0.72
            used_ranks: set[int] = set()

            scored_brands: list[tuple[float, str]] = []
            for brand in brands:
                rng = _deterministic_rng("serp_brand", self._seed, record.keyword, brand)
                prior = self._brand_strengths.get(brand.lower(), 0.5)
                scored_brands.append((prior * 0.45 + rng.random() * 0.55, brand))
            scored_brands.sort(key=lambda item: item[0], reverse=True)

            for score, brand in scored_brands:
                rng = _deterministic_rng("serp_rank", self._seed, record.keyword, brand)
                # Higher score yields better organic rank
                candidate_rank = max(1, min(20, round((1.0 - score) * 18) + 1))
                while candidate_rank in used_ranks:
                    candidate_rank += 1
                used_ranks.add(candidate_rank)

                cited_in_aio = bool(
                    has_ai_overview
                    and (candidate_rank <= 5 or score > 0.68)
                    and rng.random() < (0.65 if candidate_rank <= 5 else 0.25)
                )
                domain = _slugify(brand).replace("-", "")
                url = f"https://www.{domain}.com/guides/{_slugify(record.keyword)}"
                results.append(
                    SerpResult(
                        keyword=record.keyword,
                        rank=candidate_rank,
                        brand=brand,
                        url=url,
                        has_ai_overview=has_ai_overview,
                        cited_in_ai_overview=cited_in_aio,
                    )
                )
        return tuple(results)


class MockLLMProbeIngestor(LLMProbeIngestor):
    """Deterministic mock simulating multi-engine LLM prompt responses and brand extraction."""

    def __init__(
        self,
        seed: int = 42,
        brand_strengths: Mapping[str, float] | None = None,
    ) -> None:
        self._seed = seed
        self._brand_strengths = {
            name.lower(): score for name, score in (brand_strengths or {}).items()
        }

    def probe_engines(
        self,
        keywords: Sequence[KeywordRecord],
        brands: Sequence[str],
        engines: Sequence[LLMEngine],
        prompt_templates: Sequence[str],
    ) -> Sequence[LLMProbeResult]:
        probes: list[LLMProbeResult] = []

        for record in keywords:
            # Assign a deterministic competitive regime per keyword so V0 audits
            # naturally exhibit Strengths, Weaknesses, Opportunities, and Threats.
            regime_rng = _deterministic_rng("llm_regime", self._seed, record.keyword)
            regime = regime_rng.choice(
                ("client_lead", "competitor_lead", "whitespace", "contested")
            )

            for engine in engines:
                for template in prompt_templates:
                    rendered = template.format(keyword=record.keyword)
                    mentions = self._simulate_mentions(
                        keyword=record.keyword,
                        brands=brands,
                        engine=engine,
                        template=template,
                        regime=regime,
                    )
                    cited_names = [m.brand for m in mentions if m.mentioned]
                    summary_brands = ", ".join(cited_names) if cited_names else "generic sources"
                    excerpt = (
                        f"[{engine.value}] For '{record.keyword}', notable references include "
                        f"{summary_brands}."
                    )
                    probes.append(
                        LLMProbeResult(
                            keyword=record.keyword,
                            prompt_template=template,
                            rendered_prompt=rendered,
                            engine=engine,
                            mentions=mentions,
                            response_excerpt=excerpt,
                        )
                    )
        return tuple(probes)

    def _simulate_mentions(
        self,
        keyword: str,
        brands: Sequence[str],
        engine: LLMEngine,
        template: str,
        regime: str,
    ) -> tuple[BrandMention, ...]:
        scored: list[tuple[float, str, bool]] = []
        for idx, brand in enumerate(brands):
            is_client = idx == 0
            rng = _deterministic_rng(
                "llm_probe", self._seed, keyword, engine.value, template, brand
            )
            override = self._brand_strengths.get(brand.lower())
            if override is not None:
                base_prob = override
            elif regime == "client_lead":
                base_prob = 0.85 if is_client else 0.30
            elif regime == "competitor_lead":
                base_prob = 0.24 if is_client else (0.84 if idx == 1 else 0.45)
            elif regime == "whitespace":
                base_prob = 0.25 if is_client else 0.22
            else:  # contested
                base_prob = 0.62 if is_client else 0.60

            noisy_score = max(0.0, min(1.0, base_prob + rng.uniform(-0.18, 0.18)))
            mentioned = rng.random() < noisy_score
            scored.append((noisy_score, brand, mentioned))

        # Assign prominence ranks to mentioned brands in descending order of score
        mentioned_order = [
            brand for _, brand, is_mentioned in sorted(scored, key=lambda x: x[0], reverse=True)
            if is_mentioned
        ]
        rank_map = {brand: rank for rank, brand in enumerate(mentioned_order, start=1)}

        mentions: list[BrandMention] = []
        for score, brand, mentioned in scored:
            rng = _deterministic_rng("llm_sent", self._seed, keyword, engine.value, template, brand)
            if not mentioned:
                mentions.append(
                    BrandMention(
                        brand=brand,
                        mentioned=False,
                        cited_with_link=False,
                        prominence_rank=None,
                        sentiment=Sentiment.NEUTRAL,
                        sentiment_score=0.0,
                    )
                )
                continue

            rank = rank_map[brand]
            cite_prob = 0.78 if rank == 1 else (0.55 if rank == 2 else 0.35)
            cited_with_link = rng.random() < cite_prob
            raw_sentiment = (score - 0.35) * 1.4 + rng.uniform(-0.2, 0.2)
            sentiment_score = round(max(-1.0, min(1.0, raw_sentiment)), 3)
            if sentiment_score >= 0.2:
                sentiment = Sentiment.POSITIVE
            elif sentiment_score <= -0.2:
                sentiment = Sentiment.NEGATIVE
            else:
                sentiment = Sentiment.NEUTRAL

            mentions.append(
                BrandMention(
                    brand=brand,
                    mentioned=True,
                    cited_with_link=cited_with_link,
                    prominence_rank=rank,
                    sentiment=sentiment,
                    sentiment_score=sentiment_score,
                )
            )
        return tuple(mentions)
