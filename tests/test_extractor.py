"""Unit tests for WebsiteAssetKeywordSource, BFS path filtering, and bilingual Unicode NLP."""

from __future__ import annotations

from pathlib import Path

import pytest

from geo_audit.ingestion import (
    IngestionError,
    WebsiteAssetKeywordSource,
    validate_public_url,
)
from geo_audit.ingestion.extractor import is_crawlable_internal_path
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


def test_crawlable_path_filters_cms_and_placeholder_routes() -> None:
    assert is_crawlable_internal_path("/planes-y-precios/")
    assert is_crawlable_internal_path("/servicios/")
    assert is_crawlable_internal_path("/nidho-rooms/")
    assert not is_crawlable_internal_path("/wp-json/wp/v2/pages")
    assert not is_crawlable_internal_path("/feed/")
    assert not is_crawlable_internal_path("/mi-cuenta/")
    assert not is_crawlable_internal_path("/pagina-en-construccion/")
    assert not is_crawlable_internal_path("/pago-exitoso/")
    assert not is_crawlable_internal_path("/assets/brochure.pdf")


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

    top = candidates[0]
    assert top.relevance_score == 100
    assert top.record.monthly_search_volume >= 200
    assert top.record.intent in set(SearchIntent)

    records = source.load_keywords()
    assert len(records) == len(candidates)


def test_spanish_unicode_extraction_and_lorem_ipsum_filtering(tmp_path: Path) -> None:
    spanish_page = tmp_path / "nidho.html"
    spanish_page.write_text(
        "<html><head>"
        "<title>Planes y precios - Nidho</title>"
        '<meta name="description" content="Fiestas infantiles, crianza respetuosa y '
        'cafetería familiar en Nidho Playground.">'
        "</head><body>"
        "<header><nav><a href='/contacto'>Contáctanos</a></nav></header>"
        "<h1>Fiestas infantiles y crianza respetuosa</h1>"
        "<h2>Planes y precios por horas</h2>"
        "<p>Disfruta de Nidho Café y nuestros espacios para cumpleaños infantiles.</p>"
        "<p>Lorem ipsum dolor sit amet, consectetuer adipiscing elit, sed diam nonummy "
        "nibh euismod tincidunt ut laoreet dolore magna aliquam erat volutpat.</p>"
        "</body></html>",
        encoding="utf-8",
    )

    source = WebsiteAssetKeywordSource(
        asset_paths=(spanish_page,),
        client_brand="Nidho",
        max_keywords=10,
    )
    candidates = source.extract_candidates()
    terms = [c.record.keyword for c in candidates]

    assert any("crianza respetuosa" in t for t in terms)
    assert any("fiestas infantiles" in t for t in terms)
    assert all("lorem" not in t and "ipsum" not in t for t in terms)
    assert all("cont ctanos" not in t for t in terms)
