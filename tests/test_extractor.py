"""Unit tests for WebsiteAssetKeywordSource and SSRF URL validation."""

from __future__ import annotations

from pathlib import Path

import pytest

from geo_audit.ingestion import (
    IngestionError,
    WebsiteAssetKeywordSource,
    validate_public_url,
)
from geo_audit.models import SearchIntent


def test_validate_public_url_blocks_localhost_and_private_ips() -> None:
    with pytest.raises(IngestionError):
        validate_public_url("http://localhost:8080")
    with pytest.raises(IngestionError):
        validate_public_url("http://127.0.0.1/admin")
    with pytest.raises(IngestionError):
        validate_public_url("http://169.254.169.254/latest/meta-data/")
    with pytest.raises(IngestionError):
        validate_public_url("ftp://example.com")


def test_extracts_weighted_keywords_from_html_and_markdown_assets(tmp_path: Path) -> None:
    html_asset = tmp_path / "homepage.html"
    html_asset.write_text(
        "<html><head>"
        "<title>VectraDB | Enterprise Vector Database Platform</title>"
        '<meta name="description" content="Managed RAG pipeline platform with '
        'hybrid semantic search and SOC2 compliance.">'
        "</head><body>"
        "<h1>Enterprise Vector Database for Production AI</h1>"
        "<h2>Hybrid Semantic Search and Real-Time Indexing</h2>"
        "<p>Compare enterprise vector database pricing and benchmark "
        "real-time embedding indexing.</p>"
        "</body></html>",
        encoding="utf-8",
    )
    md_asset = tmp_path / "brief.md"
    md_asset.write_text(
        "# Enterprise Vector Database Brief\n"
        "- Built for managed RAG pipeline teams needing SOC2 compliance.\n"
        "- Native hybrid semantic search with low latency indexing.\n",
        encoding="utf-8",
    )

    source = WebsiteAssetKeywordSource(
        asset_paths=(html_asset, md_asset),
        client_brand="VectraDB",
        max_keywords=12,
    )
    candidates = source.extract_candidates()
    terms = [c.record.keyword for c in candidates]

    assert len(candidates) >= 4
    assert any("vector database" in t for t in terms)
    assert any("semantic search" in t or "rag pipeline" in t for t in terms)

    # Verify cross-source provenance and intent/cluster inference
    top = candidates[0]
    assert top.relevance_score == 100
    assert top.record.monthly_search_volume >= 200
    assert top.record.intent in set(SearchIntent)

    # KeywordDataSource interface returns KeywordRecord sequence
    records = source.load_keywords()
    assert len(records) == len(candidates)
