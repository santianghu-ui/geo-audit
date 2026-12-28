"""Unit tests for the ingestion layer, ABC contracts, sources, and deterministic mocks."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from geo_audit.config import AuditConfig
from geo_audit.ingestion import (
    AuditIngestionPipeline,
    CsvKeywordSource,
    IngestionError,
    InMemoryKeywordSource,
    JsonKeywordSource,
    KeywordDataSource,
    LLMProbeIngestor,
    MockGscIngestor,
    MockLLMProbeIngestor,
    MockSerpIngestor,
    SearchPerformanceIngestor,
    SerpIngestor,
    load_keyword_source,
)
from geo_audit.models import KeywordRecord, LLMEngine, SearchIntent


def test_abstract_interfaces_cannot_be_instantiated_directly() -> None:
    with pytest.raises(TypeError):
        KeywordDataSource()  # type: ignore[abstract]
    with pytest.raises(TypeError):
        SearchPerformanceIngestor()  # type: ignore[abstract]
    with pytest.raises(TypeError):
        SerpIngestor()  # type: ignore[abstract]
    with pytest.raises(TypeError):
        LLMProbeIngestor()  # type: ignore[abstract]


def test_csv_keyword_source_parses_headers_and_defaults(tmp_path: Path) -> None:
    csv_file = tmp_path / "keywords.csv"
    csv_file.write_text(
        "keyword,intent,volume,cluster\n"
        "  enterprise   vector db ,commercial,4500,core\n"
        "rag architecture,informational,,guides\n",
        encoding="utf-8",
    )

    records = CsvKeywordSource(csv_file).load_keywords()
    assert len(records) == 2
    assert records[0] == KeywordRecord(
        keyword="enterprise vector db",
        intent=SearchIntent.COMMERCIAL,
        monthly_search_volume=4500,
        topic_cluster="core",
    )
    assert records[1].monthly_search_volume == 0
    assert records[1].intent is SearchIntent.INFORMATIONAL


def test_csv_keyword_source_rejects_missing_keyword_column(tmp_path: Path) -> None:
    csv_file = tmp_path / "bad.csv"
    csv_file.write_text("query,volume\ntest,100\n", encoding="utf-8")

    with pytest.raises(IngestionError, match="must include a 'keyword' column"):
        CsvKeywordSource(csv_file).load_keywords()


def test_json_keyword_source_supports_strings_and_objects(tmp_path: Path) -> None:
    json_file = tmp_path / "keywords.json"
    json_file.write_text(
        json.dumps(
            {
                "keywords": [
                    "llm seo audit",
                    {
                        "keyword": "vector database pricing",
                        "intent": "transactional",
                        "monthly_search_volume": 3200,
                        "topic_cluster": "pricing",
                    },
                ]
            }
        ),
        encoding="utf-8",
    )

    source = load_keyword_source(json_file)
    assert isinstance(source, JsonKeywordSource)
    records = source.load_keywords()
    assert len(records) == 2
    assert records[0].keyword == "llm seo audit"
    assert records[1].intent is SearchIntent.TRANSACTIONAL
    assert records[1].monthly_search_volume == 3200


def test_pipeline_deduplicates_keywords_and_mocks_are_deterministic() -> None:
    config = AuditConfig(
        client_brand="VectraDB",
        competitors=("Pinecone", "Weaviate"),
        engines=(LLMEngine.CHATGPT, LLMEngine.PERPLEXITY),
    )
    source = InMemoryKeywordSource(["vector db", "Vector DB", "rag pipeline"])

    pipeline_a = AuditIngestionPipeline(
        keyword_source=source,
        gsc_ingestor=MockGscIngestor(seed=99),
        serp_ingestor=MockSerpIngestor(seed=99),
        llm_ingestor=MockLLMProbeIngestor(seed=99),
    )
    pipeline_b = AuditIngestionPipeline(
        keyword_source=source,
        gsc_ingestor=MockGscIngestor(seed=99),
        serp_ingestor=MockSerpIngestor(seed=99),
        llm_ingestor=MockLLMProbeIngestor(seed=99),
    )

    bundle_a = pipeline_a.run(config)
    bundle_b = pipeline_b.run(config)

    assert len(bundle_a.keywords) == 2
    assert bundle_a == bundle_b
    # 2 keywords * 2 engines * 2 default templates = 8 probes
    assert len(bundle_a.llm_probes) == 8
    assert len(bundle_a.gsc_metrics) == 2
    assert len(bundle_a.serp_results) == 6
