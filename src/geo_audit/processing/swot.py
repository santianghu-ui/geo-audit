"""Deterministic SWOT classification engine for keyword-level GEO positioning."""

from __future__ import annotations

from dataclasses import dataclass

from geo_audit.config import SwotThresholds
from geo_audit.models import SearchIntent, SwotCategory


@dataclass(frozen=True, slots=True)
class SwotDecision:
    """Result of classifying a keyword into a SWOT quadrant."""

    category: SwotCategory
    rationale: str
    recommended_action: str


class SwotClassifier:
    """Categorizes keyword visibility vs. competitors into Strengths, Weaknesses,
    Opportunities, or Threats with explainable rationale.
    """

    def __init__(self, thresholds: SwotThresholds | None = None) -> None:
        self._thresholds = thresholds or SwotThresholds()

    def classify(
        self,
        *,
        keyword: str,
        intent: SearchIntent,
        client_visibility: float,
        top_competitor: str | None,
        top_competitor_visibility: float,
        client_serp_rank: int | None,
        monthly_search_volume: int,
    ) -> SwotDecision:
        """Assign an exhaustive, deterministic SWOT category to a keyword."""
        t = self._thresholds
        gap = round(client_visibility - top_competitor_visibility, 2)
        rival = top_competitor or "competitors"
        has_strong_serp = (
            client_serp_rank is not None and client_serp_rank <= t.strong_serp_rank_cutoff
        )

        # 1. STRENGTH: Client has strong generative authority and leads or holds tight parity.
        if client_visibility >= t.strong_visibility and gap >= -t.contested_tolerance:
            lead_desc = (
                f"leads {rival} by {gap:+.1f} pts"
                if gap >= 0
                else f"maintains parity with {rival} ({gap:+.1f} pts)"
            )
            return SwotDecision(
                category=SwotCategory.STRENGTH,
                rationale=(
                    f"Strong GEO visibility ({client_visibility:.1f}/100) and {lead_desc}."
                ),
                recommended_action=(
                    "Defend citation share by refreshing primary research, structured schema, "
                    "and authoritative third-party mentions."
                ),
            )

        # 2. THREAT: Competitor dominates generative answers and outpaces client, OR
        # client ranks well organically yet loses the AI answer layer (SERP-to-GEO erosion).
        if top_competitor_visibility >= t.strong_visibility and (
            gap <= -t.threat_deficit_margin or has_strong_serp
        ):
            if has_strong_serp and client_visibility < t.strong_visibility:
                rationale = (
                    f"SERP-to-GEO erosion: client ranks #{client_serp_rank} organically, but "
                    f"{rival} dominates LLM answers ({top_competitor_visibility:.1f} vs "
                    f"{client_visibility:.1f})."
                )
                action = (
                    f"Audit pages cited for {rival}; add concise entity-rich answer blocks, "
                    "explicit comparative tables, and verifiable statistics to convert SERP "
                    "rank into LLM citations."
                )
            else:
                rationale = (
                    f"{rival} dominates generative visibility "
                    f"({top_competitor_visibility:.1f}/100) with a {abs(gap):.1f}-pt lead "
                    f"over client ({client_visibility:.1f}/100)."
                )
                action = (
                    f"Launch targeted counter-positioning against {rival}: publish benchmark "
                    "evidence, earn high-authority external citations, and optimize for "
                    f"{intent.value} prompt patterns."
                )
            return SwotDecision(
                category=SwotCategory.THREAT,
                rationale=rationale,
                recommended_action=action,
            )

        # 3. OPPORTUNITY: Generative whitespace — no brand owns strong authority yet and
        # either rivals are weak or client already edges out rivals.
        is_uncontested = (
            client_visibility < t.strong_visibility
            and top_competitor_visibility < t.strong_visibility
            and (
                top_competitor_visibility < t.weak_visibility
                or client_visibility >= top_competitor_visibility
            )
        )
        if is_uncontested:
            vol_note = (
                f" ({monthly_search_volume:,} monthly searches)"
                if monthly_search_volume > 0
                else ""
            )
            return SwotDecision(
                category=SwotCategory.OPPORTUNITY,
                rationale=(
                    f"Uncontested generative whitespace{vol_note}: client "
                    f"({client_visibility:.1f}) and {rival} ({top_competitor_visibility:.1f}) "
                    "both sit below authority threshold."
                ),
                recommended_action=(
                    f"Publish definitive, citation-ready pillar content for '{keyword}' "
                    "with FAQ schema, original metrics, and clear entity definitions to "
                    "capture first-mover LLM authority."
                ),
            )

        # 4. WEAKNESS: Client lags behind established competitor presence without yet
        # triggering a high-dominance Threat threshold.
        return SwotDecision(
            category=SwotCategory.WEAKNESS,
            rationale=(
                f"Underperforming GEO presence ({client_visibility:.1f}/100) trailing {rival} "
                f"({top_competitor_visibility:.1f}/100, gap {gap:+.1f} pts)."
            ),
            recommended_action=(
                f"Close the content and entity gap on '{keyword}' via technical depth, "
                "third-party review/community authority, and structured comparison assets."
            ),
        )
