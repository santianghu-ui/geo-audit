"""Brand authority scoring and generative visibility calculations."""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Sequence

from geo_audit.config import AuditConfig, AuthorityWeights
from geo_audit.ingestion.base import IngestedAuditBundle
from geo_audit.models import BrandAuthorityScore, BrandMention, SerpResult


def prominence_to_score(rank: int | None) -> float:
    """Convert an LLM mention prominence rank (1 = primary) into a 0-100 score."""
    if rank is None:
        return 0.0
    if rank == 1:
        return 100.0
    if rank == 2:
        return 80.0
    if rank == 3:
        return 65.0
    return max(15.0, 100.0 - 15.0 * (rank - 1))


def serp_rank_to_score(rank: int | None, max_rank: int = 20) -> float:
    """Convert an organic SERP rank (1 = top) into a 0-100 visibility score."""
    if rank is None or rank > max_rank:
        return 0.0
    return round(((max_rank - rank + 1) / max_rank) * 100.0, 2)


def normalize_sentiment(sentiment_score: float) -> float:
    """Map sentiment polarity in [-1.0, 1.0] to a [0.0, 100.0] scale."""
    return max(0.0, min(100.0, (sentiment_score + 1.0) * 50.0))


def compute_llm_visibility_score(mentions: Sequence[BrandMention]) -> float:
    """Compute a 0-100 generative visibility score for one brand across a set of probes."""
    if not mentions:
        return 0.0

    probe_scores: list[float] = []
    for mention in mentions:
        if not mention.mentioned:
            probe_scores.append(0.0)
            continue
        mention_component = 100.0
        citation_component = 100.0 if mention.cited_with_link else 0.0
        prominence_component = prominence_to_score(mention.prominence_rank)
        sentiment_component = normalize_sentiment(mention.sentiment_score)
        score = (
            0.35 * mention_component
            + 0.35 * citation_component
            + 0.20 * prominence_component
            + 0.10 * sentiment_component
        )
        probe_scores.append(score)

    return round(sum(probe_scores) / len(probe_scores), 2)


class BrandAuthorityCalculator:
    """Computes cross-engine brand authority indices for client and competitors."""

    def __init__(self, weights: AuthorityWeights | None = None) -> None:
        self._weights = weights or AuthorityWeights()

    def calculate(
        self,
        bundle: IngestedAuditBundle,
        config: AuditConfig,
    ) -> tuple[BrandAuthorityScore, ...]:
        """Score every tracked brand and return leaderboard sorted by authority index."""
        mentions_by_brand: dict[str, list[BrandMention]] = defaultdict(list)
        for probe in bundle.llm_probes:
            for mention in probe.mentions:
                mentions_by_brand[mention.brand.lower()].append(mention)

        serp_by_brand: dict[str, list[SerpResult]] = defaultdict(list)
        for serp in bundle.serp_results:
            serp_by_brand[serp.brand.lower()].append(serp)

        scores: list[BrandAuthorityScore] = []
        for brand in config.all_brands:
            key = brand.lower()
            brand_mentions = mentions_by_brand.get(key, [])
            brand_serps = serp_by_brand.get(key, [])
            scores.append(
                self._score_single_brand(
                    brand=brand,
                    is_client=(key == config.client_brand.lower()),
                    mentions=brand_mentions,
                    serp_results=brand_serps,
                )
            )

        scores.sort(key=lambda item: (item.authority_index, item.citation_rate), reverse=True)
        return tuple(scores)

    def _score_single_brand(
        self,
        brand: str,
        is_client: bool,
        mentions: Sequence[BrandMention],
        serp_results: Sequence[SerpResult],
    ) -> BrandAuthorityScore:
        total_probes = len(mentions)
        if total_probes > 0:
            mentioned_items = [m for m in mentions if m.mentioned]
            mention_rate = len(mentioned_items) / total_probes
            citation_rate = sum(1 for m in mentions if m.cited_with_link) / total_probes
            avg_prominence = (
                sum(prominence_to_score(m.prominence_rank) for m in mentions) / total_probes
            )
            avg_sentiment = (
                sum(m.sentiment_score for m in mentioned_items) / len(mentioned_items)
                if mentioned_items
                else 0.0
            )
        else:
            mention_rate = 0.0
            citation_rate = 0.0
            avg_prominence = 0.0
            avg_sentiment = 0.0

        if serp_results:
            serp_visibility = (
                sum(serp_rank_to_score(item.rank) for item in serp_results) / len(serp_results)
            )
            aio_serps = [item for item in serp_results if item.has_ai_overview]
            ai_overview_citation_rate = (
                sum(1 for item in aio_serps if item.cited_in_ai_overview) / len(aio_serps)
                if aio_serps
                else 0.0
            )
        else:
            serp_visibility = 0.0
            ai_overview_citation_rate = 0.0

        w = self._weights
        authority_index = (
            w.citation_rate * (citation_rate * 100.0)
            + w.mention_rate * (mention_rate * 100.0)
            + w.prominence * avg_prominence
            + w.sentiment * normalize_sentiment(avg_sentiment)
            + w.serp_visibility * serp_visibility
            + w.ai_overview_citation * (ai_overview_citation_rate * 100.0)
        )

        return BrandAuthorityScore(
            brand=brand,
            is_client=is_client,
            authority_index=round(authority_index, 2),
            citation_rate=round(citation_rate, 4),
            mention_rate=round(mention_rate, 4),
            avg_prominence_score=round(avg_prominence, 2),
            avg_sentiment_score=round(avg_sentiment, 3),
            serp_visibility_score=round(serp_visibility, 2),
            ai_overview_citation_rate=round(ai_overview_citation_rate, 4),
        )
