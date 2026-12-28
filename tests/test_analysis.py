"""Unit tests for JSON and Markdown report formatters."""

from __future__ import annotations

import json
from pathlib import Path

from geo_audit.analysis import (
    JsonReportFormatter,
    MarkdownReportFormatter,
    ReportFormat,
    get_formatter,
)
from geo_audit.cli import run_audit
from geo_audit.config import AuditConfig
from geo_audit.ingestion import InMemoryKeywordSource
from geo_audit.models import AuditReport


def _sample_report() -> AuditReport:
    config = AuditConfig(
        client_brand="VectraDB",
        competitors=("Pinecone", "Weaviate"),
    )
    source = InMemoryKeywordSource(
        [
            "enterprise vector database",
            "managed rag pipeline",
            "hybrid search vs semantic search",
            "vector database pricing",
        ]
    )
    return run_audit(config=config, keyword_source=source, seed=42)


def test_json_formatter_renders_valid_schema_and_writes_file(tmp_path: Path) -> None:
    report = _sample_report()
    formatter = get_formatter(ReportFormat.JSON)
    assert isinstance(formatter, JsonReportFormatter)

    out_file = tmp_path / "nested" / "report.json"
    written = formatter.write(report, out_file)
    assert written == out_file

    parsed = json.loads(out_file.read_text(encoding="utf-8"))
    assert parsed["schema_version"] == "1.0.0"
    assert parsed["metadata"]["client_brand"] == "VectraDB"
    assert parsed["metadata"]["total_keywords"] == 4
    assert len(parsed["authority_leaderboard"]) == 3
    assert len(parsed["keyword_positions"]) == 4
    assert set(parsed["swot_summary"].keys()) == {"strength", "weakness", "opportunity", "threat"}


def test_markdown_formatter_contains_expected_sections() -> None:
    report = _sample_report()
    formatter = get_formatter("markdown")
    assert isinstance(formatter, MarkdownReportFormatter)

    rendered = formatter.render(report)
    assert "# GEO Brand Authority Audit: VectraDB" in rendered
    assert "## Executive Insights" in rendered
    assert "## Brand Authority Leaderboard" in rendered
    assert "## SWOT Distribution" in rendered
    assert "## Comparative Keyword Positioning Matrix" in rendered
    assert "## SWOT Deep Dive & Recommended Actions" in rendered
    assert "**VectraDB (Client)**" in rendered
