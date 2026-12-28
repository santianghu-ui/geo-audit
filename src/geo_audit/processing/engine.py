"""Core processing engine orchestrating authority mapping and SWOT benchmarking."""

from __future__ import annotations

from collections import defaultdict
from datetime import UTC, datetime

from geo_audit.config import AuditConfig
from geo_audit.ingestion.base import IngestedAuditBundle
from geo_audit.models import (
    AuditReport,
    BrandAuthorityScore,
    BrandMention,
    CompetitorPosition,
    GscMetric,
    KeywordPositioning,
    KeywordRecord,
    SerpResult,
    SwotCategory,
)
from geo_audit.processing.authority import (
    BrandAuthorityCalculator,
    compute_llm_visibility_score,
)
from geo_audit.processing.swot import SwotClassifier


class ProcessingEngine:
    """Transforms ingested GSC, SERP, and LLM telemetry into a comparative AuditReport."""

    def __init__(
        self,
        config: AuditConfig,
        authority_calculator: BrandAuthorityCalculator | None = None,
        swot_classifier: SwotClassifier | None = None,
    ) -> None:
        self._config = config
        self._authority_calculator = authority_calculator or BrandAuthorityCalculator(
            weights=config.weights
        )
        self._swot_classifier = swot_classifier or SwotClassifier(thresholds=config.thresholds)

    def process(self, bundle: IngestedAuditBundle) -> AuditReport:
        """Compute brand authority scores, per-keyword SWOT matrix, and executive insights."""
        authority_scores = self._authority_calculator.calculate(bundle=bundle, config=self._config)

        gsc_index = self._index_gsc(bundle.gsc_metrics)
        serp_index = self._index_serp(bundle.serp_results)
        mention_index = self._index_mentions(bundle)

        keyword_positions: list[KeywordPositioning] = []
        swot_counts: dict[SwotCategory, int] = {cat: 0 for cat in SwotCategory}

        for record in bundle.keywords:
            position = self._analyze_keyword(
                record=record,
                gsc_index=gsc_index,
                serp_index=serp_index,
                mention_index=mention_index,
            )
            keyword_positions.append(position)
            swot_counts[position.swot_category] += 1

        insights = self._synthesize_insights(
            authority_scores=authority_scores,
            keyword_positions=keyword_positions,
            swot_summary=swot_counts,
        )

        return AuditReport(
            schema_version=self._config.schema_version,
            generated_at=datetime.now(UTC).isoformat(),
            client_brand=self._config.client_brand,
            competitors=self._config.competitors,
            engines_probed=self._config.engines,
            total_keywords=len(keyword_positions),
            authority_scores=authority_scores,
            keyword_positions=tuple(keyword_positions),
            swot_summary=swot_counts,
            key_insights=insights,
        )

    def _analyze_keyword(
        self,
        record: KeywordRecord,
        gsc_index: dict[tuple[str, str], GscMetric],
        serp_index: dict[tuple[str, str], SerpResult],
        mention_index: dict[tuple[str, str], list[BrandMention]],
    ) -> KeywordPositioning:
        kw_key = record.keyword.lower()
        client_key = self._config.client_brand.lower()

        client_gsc = gsc_index.get((kw_key, client_key))
        client_serp = serp_index.get((kw_key, client_key))
        client_mentions = mention_index.get((kw_key, client_key), [])
        client_llm_vis = compute_llm_visibility_score(client_mentions)

        competitor_positions: list[CompetitorPosition] = []
        for comp in self._config.competitors:
            comp_key = comp.lower()
            comp_serp = serp_index.get((kw_key, comp_key))
            comp_mentions = mention_index.get((kw_key, comp_key), [])
            comp_vis = compute_llm_visibility_score(comp_mentions)
            competitor_positions.append(
                CompetitorPosition(
                    brand=comp,
                    serp_rank=comp_serp.rank if comp_serp is not None else None,
                    llm_visibility_score=comp_vis,
                    cited_count=sum(1 for m in comp_mentions if m.cited_with_link),
                    probe_count=len(comp_mentions),
                )
            )

        competitor_positions.sort(
            key=lambda item: (item.llm_visibility_score, -(item.serp_rank or 999)),
            reverse=True,
        )
        top_comp = competitor_positions[0] if competitor_positions else None
        top_comp_vis = top_comp.llm_visibility_score if top_comp is not None else 0.0
        visibility_gap = round(client_llm_vis - top_comp_vis, 2)

        decision = self._swot_classifier.classify(
            keyword=record.keyword,
            intent=record.intent,
            client_visibility=client_llm_vis,
            top_competitor=top_comp.brand if top_comp is not None else None,
            top_competitor_visibility=top_comp_vis,
            client_serp_rank=client_serp.rank if client_serp is not None else None,
            monthly_search_volume=record.monthly_search_volume,
        )

        return KeywordPositioning(
            keyword=record.keyword,
            intent=record.intent,
            topic_cluster=record.topic_cluster,
            monthly_search_volume=record.monthly_search_volume,
            client_serp_rank=client_serp.rank if client_serp is not None else None,
            client_gsc_clicks=client_gsc.clicks if client_gsc is not None else 0,
            client_gsc_impressions=client_gsc.impressions if client_gsc is not None else 0,
            client_llm_visibility=client_llm_vis,
            top_competitor=top_comp.brand if top_comp is not None else None,
            top_competitor_serp_rank=top_comp.serp_rank if top_comp is not None else None,
            top_competitor_llm_visibility=top_comp_vis,
            visibility_gap=visibility_gap,
            competitor_positions=tuple(competitor_positions),
            swot_category=decision.category,
            rationale=decision.rationale,
            recommended_action=decision.recommended_action,
        )

    @staticmethod
    def _index_gsc(metrics: tuple[GscMetric, ...]) -> dict[tuple[str, str], GscMetric]:
        return {(m.keyword.lower(), m.brand.lower()): m for m in metrics}

    @staticmethod
    def _index_serp(results: tuple[SerpResult, ...]) -> dict[tuple[str, str], SerpResult]:
        index: dict[tuple[str, str], SerpResult] = {}
        for item in results:
            key = (item.keyword.lower(), item.brand.lower())
            existing = index.get(key)
            if existing is None or item.rank < existing.rank:
                index[key] = item
        return index

    @staticmethod
    def _index_mentions(
        bundle: IngestedAuditBundle,
    ) -> dict[tuple[str, str], list[BrandMention]]:
        index: dict[tuple[str, str], list[BrandMention]] = defaultdict(list)
        for probe in bundle.llm_probes:
            kw_key = probe.keyword.lower()
            for mention in probe.mentions:
                index[(kw_key, mention.brand.lower())].append(mention)
        return index

    def _synthesize_insights(
        self,
        authority_scores: tuple[BrandAuthorityScore, ...],
        keyword_positions: list[KeywordPositioning],
        swot_summary: dict[SwotCategory, int],
    ) -> tuple[str, ...]:
        insights: list[str] = []
        if authority_scores:
            leader = authority_scores[0]
            client_score = next((s for s in authority_scores if s.is_client), None)
            if client_score is not None:
                rank = authority_scores.index(client_score) + 1
                if leader.is_client:
                    runner_up = authority_scores[1] if len(authority_scores) > 1 else None
                    if runner_up is not None:
                        margin = client_score.authority_index - runner_up.authority_index
                        insights.append(
                            f"{client_score.brand} leads brand authority (#1 at "
                            f"{client_score.authority_index:.1f}/100), ahead of "
                            f"{runner_up.brand} by {margin:.1f} pts."
                        )
                else:
                    deficit = leader.authority_index - client_score.authority_index
                    insights.append(
                        f"{client_score.brand} ranks #{rank} in overall GEO authority "
                        f"({client_score.authority_index:.1f}/100), trailing leader "
                        f"{leader.brand} ({leader.authority_index:.1f}/100) by {deficit:.1f} pts."
                    )

        threats = [kp for kp in keyword_positions if kp.swot_category is SwotCategory.THREAT]
        if threats:
            highest_threat = max(threats, key=lambda kp: abs(kp.visibility_gap))
            insights.append(
                f"{swot_summary[SwotCategory.THREAT]} Threat keyword(s) identified; sharpest "
                f"deficit is '{highest_threat.keyword}' ({highest_threat.visibility_gap:+.1f} pts "
                f"vs {highest_threat.top_competitor})."
            )

        opportunities = [
            kp for kp in keyword_positions if kp.swot_category is SwotCategory.OPPORTUNITY
        ]
        if opportunities:
            best_opp = max(opportunities, key=lambda kp: kp.monthly_search_volume)
            insights.append(
                f"{swot_summary[SwotCategory.OPPORTUNITY]} Opportunity keyword(s) show "
                f"generative whitespace; highest-volume target is '{best_opp.keyword}' "
                f"({best_opp.monthly_search_volume:,} monthly searches)."
            )

        strengths = swot_summary[SwotCategory.STRENGTH]
        weaknesses = swot_summary[SwotCategory.WEAKNESS]
        insights.append(
            f"SWOT portfolio balance across {len(keyword_positions)} keywords: "
            f"{strengths} Strengths, {weaknesses} Weaknesses, "
            f"{swot_summary[SwotCategory.OPPORTUNITY]} Opportunities, "
            f"{swot_summary[SwotCategory.THREAT]} Threats."
        )
        return tuple(insights)
