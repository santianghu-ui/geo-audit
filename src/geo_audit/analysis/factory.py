"""Factory for resolving report formatters by format identifier."""

from __future__ import annotations

from geo_audit.analysis.base import ReportFormat, ReportFormatter
from geo_audit.analysis.json_formatter import JsonReportFormatter
from geo_audit.analysis.markdown_formatter import MarkdownReportFormatter


def get_formatter(report_format: ReportFormat | str) -> ReportFormatter:
    """Return a concrete ReportFormatter instance for the requested format."""
    normalized = (
        report_format
        if isinstance(report_format, ReportFormat)
        else ReportFormat(report_format.strip().lower())
    )
    if normalized is ReportFormat.JSON:
        return JsonReportFormatter()
    if normalized is ReportFormat.MARKDOWN:
        return MarkdownReportFormatter()
    raise ValueError(f"Unsupported report format: {report_format!r}")
