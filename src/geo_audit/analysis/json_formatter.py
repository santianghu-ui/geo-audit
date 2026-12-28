"""JSON report serializer for machine-readable GEO audit exports."""

from __future__ import annotations

import json
from typing import Any

from geo_audit.analysis.base import ReportFormat, ReportFormatter
from geo_audit.models import AuditReport, SwotCategory


class JsonReportFormatter(ReportFormatter):
    """Formats an AuditReport into a clean, schema-versioned JSON payload."""

    def __init__(self, indent: int = 2) -> None:
        self._indent = indent

    @property
    def format_type(self) -> ReportFormat:
        return ReportFormat.JSON

    def to_dict(self, report: AuditReport) -> dict[str, Any]:
        """Convert an AuditReport into a JSON-serializable dictionary."""
        return {
            "schema_version": report.schema_version,
            "generated_at": report.generated_at,
            "metadata": {
                "client_brand": report.client_brand,
                "competitors": list(report.competitors),
                "engines_probed": [engine.value for engine in report.engines_probed],
                "total_keywords": report.total_keywords,
            },
            "swot_summary": {
                category.value: report.swot_summary.get(category, 0) for category in SwotCategory
            },
            "key_insights": list(report.key_insights),
            "authority_leaderboard": [
                {
                    "brand": score.brand,
                    "is_client": score.is_client,
                    "authority_index": score.authority_index,
                    "citation_rate": score.citation_rate,
                    "mention_rate": score.mention_rate,
                    "avg_prominence_score": score.avg_prominence_score,
                    "avg_sentiment_score": score.avg_sentiment_score,
                    "serp_visibility_score": score.serp_visibility_score,
                    "ai_overview_citation_rate": score.ai_overview_citation_rate,
                }
                for score in report.authority_scores
            ],
            "keyword_positions": [
                {
                    "keyword": kp.keyword,
                    "intent": kp.intent.value,
                    "topic_cluster": kp.topic_cluster,
                    "monthly_search_volume": kp.monthly_search_volume,
                    "swot_category": kp.swot_category.value,
                    "client": {
                        "serp_rank": kp.client_serp_rank,
                        "gsc_clicks": kp.client_gsc_clicks,
                        "gsc_impressions": kp.client_gsc_impressions,
                        "llm_visibility": kp.client_llm_visibility,
                    },
                    "top_competitor": {
                        "brand": kp.top_competitor,
                        "serp_rank": kp.top_competitor_serp_rank,
                        "llm_visibility": kp.top_competitor_llm_visibility,
                    },
                    "visibility_gap": kp.visibility_gap,
                    "competitors": [
                        {
                            "brand": cp.brand,
                            "serp_rank": cp.serp_rank,
                            "llm_visibility_score": cp.llm_visibility_score,
                            "cited_count": cp.cited_count,
                            "probe_count": cp.probe_count,
                        }
                        for cp in kp.competitor_positions
                    ],
                    "rationale": kp.rationale,
                    "recommended_action": kp.recommended_action,
                }
                for kp in report.keyword_positions
            ],
        }

    def render(self, report: AuditReport) -> str:
        payload = self.to_dict(report)
        return json.dumps(payload, indent=self._indent, ensure_ascii=False) + "\n"
