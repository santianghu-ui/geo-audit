"""Unit tests for BrandAuthorityCalculator, SwotClassifier, and ProcessingEngine."""

from __future__ import annotations

import pytest

from geo_audit.config import AuditConfig, AuthorityWeights, SwotThresholds
from geo_audit.ingestion import IngestedAuditBundle
from geo_audit.models import (
    BrandMention,
    GscMetric,
    KeywordRecord,
    LLMEngine,
    LLMProbeResult,
    SearchIntent,
    Sentiment,
    SerpResult,
    SwotCategory,
)
from geo_audit.processing import (
    ProcessingEngine,
    SwotClassifier,
    compute_llm_visibility_score,
)


def _mention(
    brand: str,
    *,
    mentioned: bool,
    cited: bool = False,
    rank: int | None = None,
    sentiment_score: float = 0.0,
) -> BrandMention:
    sentiment = (
        Sentiment.POSITIVE
        if sentiment_score >= 0.2
        else (Sentiment.NEGATIVE if sentiment_score <= -0.2 else Sentiment.NEUTRAL)
    )
    return BrandMention(
        brand=brand,
        mentioned=mentioned,
        cited_with_link=cited,
        prominence_rank=rank,
        sentiment=sentiment,
        sentiment_score=sentiment_score,
    )


def test_authority_weights_validation() -> None:
    with pytest.raises(ValueError, match=r"sum to 1\.0"):
        AuthorityWeights(citation_rate=0.5, mention_rate=0.5, prominence=0.5)


def test_compute_llm_visibility_score_bounds() -> None:
    perfect = _mention("Acme", mentioned=True, cited=True, rank=1, sentiment_score=1.0)
    absent = _mention("Acme", mentioned=False)
    assert compute_llm_visibility_score([perfect]) == 100.0
    assert compute_llm_visibility_score([absent]) == 0.0
    assert compute_llm_visibility_score([perfect, absent]) == 50.0


def test_swot_classifier_covers_all_four_quadrants_and_erosion() -> None:
    classifier = SwotClassifier(
        thresholds=SwotThresholds(
            strong_visibility=60.0,
            weak_visibility=35.0,
            threat_deficit_margin=10.0,
            contested_tolerance=5.0,
            strong_serp_rank_cutoff=5,
        )
    )

    strength = classifier.classify(
        keyword="enterprise rag",
        intent=SearchIntent.COMMERCIAL,
        client_visibility=82.0,
        top_competitor="RivalA",
        top_competitor_visibility=40.0,
        client_serp_rank=2,
        monthly_search_volume=4000,
    )
    assert strength.category is SwotCategory.STRENGTH

    threat = classifier.classify(
        keyword="vector indexing",
        intent=SearchIntent.COMMERCIAL,
        client_visibility=22.0,
        top_competitor="RivalA",
        top_competitor_visibility=78.0,
        client_serp_rank=12,
        monthly_search_volume=3000,
    )
    assert threat.category is SwotCategory.THREAT

    erosion_threat = classifier.classify(
        keyword="hybrid search",
        intent=SearchIntent.INFORMATIONAL,
        client_visibility=54.0,
        top_competitor="RivalA",
        top_competitor_visibility=62.0,
        client_serp_rank=2,
        monthly_search_volume=5000,
    )
    assert erosion_threat.category is SwotCategory.THREAT
    assert "SERP-to-GEO erosion" in erosion_threat.rationale

    opportunity = classifier.classify(
        keyword="geo analytics",
        intent=SearchIntent.INFORMATIONAL,
        client_visibility=20.0,
        top_competitor="RivalA",
        top_competitor_visibility=25.0,
        client_serp_rank=8,
        monthly_search_volume=2500,
    )
    assert opportunity.category is SwotCategory.OPPORTUNITY

    weakness = classifier.classify(
        keyword="ai observability",
        intent=SearchIntent.COMMERCIAL,
        client_visibility=18.0,
        top_competitor="RivalA",
        top_competitor_visibility=48.0,
        client_serp_rank=14,
        monthly_search_volume=1800,
    )
    assert weakness.category is SwotCategory.WEAKNESS


def test_processing_engine_maps_brand_authority_and_swot_matrix() -> None:
    config = AuditConfig(
        client_brand="Acme",
        competitors=("RivalOne", "RivalTwo"),
        engines=(LLMEngine.CHATGPT,),
        prompt_templates=("Best tools for {keyword}?",),
    )

    keywords = (
        KeywordRecord("kw strength", SearchIntent.COMMERCIAL, 5000, "core"),
        KeywordRecord("kw threat", SearchIntent.COMMERCIAL, 4000, "core"),
        KeywordRecord("kw opportunity", SearchIntent.INFORMATIONAL, 3000, "growth"),
        KeywordRecord("kw weakness", SearchIntent.TRANSACTIONAL, 2000, "pricing"),
    )

    gsc = (
        GscMetric("kw strength", "Acme", 450, 3000, 0.15, 2.1),
        GscMetric("kw threat", "Acme", 220, 2500, 0.088, 3.0),
        GscMetric("kw opportunity", "Acme", 40, 1200, 0.0333, 9.5),
        GscMetric("kw weakness", "Acme", 15, 900, 0.0167, 15.0),
    )

    serps = (
        SerpResult("kw strength", 1, "Acme", "https://acme.com/s", True, True),
        SerpResult("kw strength", 7, "RivalOne", "https://r1.com/s", True, False),
        SerpResult("kw threat", 3, "Acme", "https://acme.com/t", True, False),
        SerpResult("kw threat", 1, "RivalOne", "https://r1.com/t", True, True),
        SerpResult("kw opportunity", 9, "Acme", "https://acme.com/o", False, False),
        SerpResult("kw opportunity", 11, "RivalOne", "https://r1.com/o", False, False),
        SerpResult("kw weakness", 14, "Acme", "https://acme.com/w", True, False),
        SerpResult("kw weakness", 4, "RivalTwo", "https://r2.com/w", True, True),
    )

    probes = (
        # kw strength: Acme dominates
        LLMProbeResult(
            keyword="kw strength",
            prompt_template="Best tools for {keyword}?",
            rendered_prompt="Best tools for kw strength?",
            engine=LLMEngine.CHATGPT,
            mentions=(
                _mention("Acme", mentioned=True, cited=True, rank=1, sentiment_score=0.8),
                _mention("RivalOne", mentioned=True, cited=False, rank=2, sentiment_score=0.1),
                _mention("RivalTwo", mentioned=False),
            ),
        ),
        # kw threat: RivalOne dominates while Acme is absent
        LLMProbeResult(
            keyword="kw threat",
            prompt_template="Best tools for {keyword}?",
            rendered_prompt="Best tools for kw threat?",
            engine=LLMEngine.CHATGPT,
            mentions=(
                _mention("Acme", mentioned=False),
                _mention("RivalOne", mentioned=True, cited=True, rank=1, sentiment_score=0.9),
                _mention("RivalTwo", mentioned=False),
            ),
        ),
        # kw opportunity: Nobody mentioned
        LLMProbeResult(
            keyword="kw opportunity",
            prompt_template="Best tools for {keyword}?",
            rendered_prompt="Best tools for kw opportunity?",
            engine=LLMEngine.CHATGPT,
            mentions=(
                _mention("Acme", mentioned=False),
                _mention("RivalOne", mentioned=False),
                _mention("RivalTwo", mentioned=False),
            ),
        ),
        # kw weakness: RivalTwo has moderate presence (mentioned, not cited -> ~53.5), Acme absent
        LLMProbeResult(
            keyword="kw weakness",
            prompt_template="Best tools for {keyword}?",
            rendered_prompt="Best tools for kw weakness?",
            engine=LLMEngine.CHATGPT,
            mentions=(
                _mention("Acme", mentioned=False),
                _mention("RivalOne", mentioned=False),
                _mention("RivalTwo", mentioned=True, cited=False, rank=2, sentiment_score=0.2),
            ),
        ),
    )

    bundle = IngestedAuditBundle(
        keywords=keywords,
        gsc_metrics=gsc,
        serp_results=serps,
        llm_probes=probes,
    )

    report = ProcessingEngine(config=config).process(bundle)
    assert report.total_keywords == 4
    assert report.swot_summary == {
        SwotCategory.STRENGTH: 1,
        SwotCategory.WEAKNESS: 1,
        SwotCategory.OPPORTUNITY: 1,
        SwotCategory.THREAT: 1,
    }
    by_kw = {kp.keyword: kp for kp in report.keyword_positions}
    assert by_kw["kw strength"].swot_category is SwotCategory.STRENGTH
    assert by_kw["kw threat"].swot_category is SwotCategory.THREAT
    assert by_kw["kw opportunity"].swot_category is SwotCategory.OPPORTUNITY
    assert by_kw["kw weakness"].swot_category is SwotCategory.WEAKNESS

    # Authority scores should be sorted descending
    indices = [s.authority_index for s in report.authority_scores]
    assert indices == sorted(indices, reverse=True)
    assert len(report.key_insights) >= 3
