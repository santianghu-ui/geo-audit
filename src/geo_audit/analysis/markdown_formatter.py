"""Executive Markdown report generator for GEO competitive audits."""

from __future__ import annotations

from geo_audit.analysis.base import ReportFormat, ReportFormatter
from geo_audit.models import AuditReport, KeywordPositioning, SwotCategory

_SWOT_TITLES: dict[SwotCategory, str] = {
    SwotCategory.STRENGTH: "Strengths",
    SwotCategory.WEAKNESS: "Weaknesses",
    SwotCategory.OPPORTUNITY: "Opportunities",
    SwotCategory.THREAT: "Threats",
}


def _escape_cell(value: str) -> str:
    return value.replace("|", "\\|").replace("\n", " ").strip()


def _fmt_rank(rank: int | None) -> str:
    return f"#{rank}" if rank is not None else "—"


def _fmt_pct(ratio: float) -> str:
    return f"{ratio * 100:.1f}%"


class MarkdownReportFormatter(ReportFormatter):
    """Formats an AuditReport into a structured comparative Markdown document."""

    @property
    def format_type(self) -> ReportFormat:
        return ReportFormat.MARKDOWN

    def render(self, report: AuditReport) -> str:
        lines: list[str] = [
            f"# GEO Brand Authority Audit: {report.client_brand}",
            "",
            f"- **Generated At:** `{report.generated_at}`",
            f"- **Schema Version:** `{report.schema_version}`",
            f"- **Client Brand:** {report.client_brand}",
            f"- **Competitors Benchmarked:** {', '.join(report.competitors)}",
            f"- **Generative Engines Probed:** {', '.join(e.value for e in report.engines_probed)}",
            f"- **Keywords Evaluated:** {report.total_keywords}",
            "",
        ]

        if report.key_insights:
            lines.append("## Executive Insights")
            lines.append("")
            for insight in report.key_insights:
                lines.append(f"- {insight}")
            lines.append("")

        lines.extend(self._render_authority_table(report))
        lines.extend(self._render_swot_summary(report))
        lines.extend(self._render_keyword_matrix(report))
        lines.extend(self._render_swot_details(report))

        return "\n".join(lines).rstrip() + "\n"

    def _render_authority_table(self, report: AuditReport) -> list[str]:
        header = (
            "| Rank | Brand | Authority Index | Citation Rate | Mention Rate | "
            "Prominence | Avg Sentiment | SERP Visibility | AI Overview Citations |"
        )
        lines = [
            "## Brand Authority Leaderboard",
            "",
            header,
            "| ---: | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
        ]
        for idx, score in enumerate(report.authority_scores, start=1):
            label = f"**{score.brand} (Client)**" if score.is_client else score.brand
            lines.append(
                f"| {idx} | {_escape_cell(label)} | **{score.authority_index:.1f}** | "
                f"{_fmt_pct(score.citation_rate)} | {_fmt_pct(score.mention_rate)} | "
                f"{score.avg_prominence_score:.1f} | {score.avg_sentiment_score:+.2f} | "
                f"{score.serp_visibility_score:.1f} | {_fmt_pct(score.ai_overview_citation_rate)} |"
            )
        lines.append("")
        return lines

    def _render_swot_summary(self, report: AuditReport) -> list[str]:
        total = max(1, report.total_keywords)
        lines = [
            "## SWOT Distribution",
            "",
            "| Category | Keyword Count | Share |",
            "| :--- | ---: | ---: |",
        ]
        for category in SwotCategory:
            count = report.swot_summary.get(category, 0)
            share = (count / total) * 100.0 if report.total_keywords > 0 else 0.0
            lines.append(f"| {_SWOT_TITLES[category]} | {count} | {share:.1f}% |")
        lines.append("")
        return lines

    def _render_keyword_matrix(self, report: AuditReport) -> list[str]:
        header = (
            "| Keyword | Cluster | Intent | Vol. | Client SERP | Client GEO | "
            "Top Rival | Rival GEO | Gap | SWOT |"
        )
        lines = [
            "## Comparative Keyword Positioning Matrix",
            "",
            header,
            "| :--- | :--- | :--- | ---: | ---: | ---: | :--- | ---: | ---: | :--- |",
        ]
        for kp in report.keyword_positions:
            rival_name = kp.top_competitor or "—"
            lines.append(
                f"| {_escape_cell(kp.keyword)} | {_escape_cell(kp.topic_cluster)} | "
                f"{kp.intent.value} | {kp.monthly_search_volume:,} | "
                f"{_fmt_rank(kp.client_serp_rank)} | {kp.client_llm_visibility:.1f} | "
                f"{_escape_cell(rival_name)} | {kp.top_competitor_llm_visibility:.1f} | "
                f"{kp.visibility_gap:+.1f} | **{kp.swot_category.value.upper()}** |"
            )
        lines.append("")
        return lines

    def _render_swot_details(self, report: AuditReport) -> list[str]:
        lines = ["## SWOT Deep Dive & Recommended Actions", ""]
        grouped: dict[SwotCategory, list[KeywordPositioning]] = {cat: [] for cat in SwotCategory}
        for kp in report.keyword_positions:
            grouped[kp.swot_category].append(kp)

        for category in SwotCategory:
            entries = grouped[category]
            lines.append(f"### {_SWOT_TITLES[category]} ({len(entries)})")
            lines.append("")
            if not entries:
                lines.append("_No keywords classified in this quadrant._")
                lines.append("")
                continue
            for kp in entries:
                rival_label = kp.top_competitor or "None"
                serp_label = _fmt_rank(kp.client_serp_rank)
                lines.append(
                    f"- **`{kp.keyword}`** (Client GEO: {kp.client_llm_visibility:.1f}, "
                    f"Top Rival: {rival_label} at {kp.top_competitor_llm_visibility:.1f}, "
                    f"SERP: {serp_label}, GSC Clicks: {kp.client_gsc_clicks:,})"
                )
                lines.append(f"  - *Rationale:* {kp.rationale}")
                lines.append(f"  - *Action:* {kp.recommended_action}")
            lines.append("")
        return lines
