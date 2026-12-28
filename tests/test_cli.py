"""End-to-end CLI integration tests."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from geo_audit.cli import main


def test_cli_json_output_to_file(tmp_path: Path) -> None:
    csv_path = tmp_path / "seed.csv"
    csv_path.write_text(
        "keyword,intent,monthly_search_volume,topic_cluster\n"
        "enterprise vector database,commercial,8000,core\n"
        "rag evaluation tools,informational,2400,mlops\n",
        encoding="utf-8",
    )
    out_path = tmp_path / "audit.json"

    exit_code = main(
        [
            "audit",
            "--client",
            "VectraDB",
            "--competitors",
            "Pinecone,Weaviate",
            "--keywords-file",
            str(csv_path),
            "--format",
            "json",
            "--output",
            str(out_path),
            "--seed",
            "7",
        ]
    )

    assert exit_code == 0
    payload = json.loads(out_path.read_text(encoding="utf-8"))
    assert payload["metadata"]["client_brand"] == "VectraDB"
    assert payload["metadata"]["competitors"] == ["Pinecone", "Weaviate"]
    assert payload["metadata"]["total_keywords"] == 2


def test_cli_markdown_to_stdout_with_inline_keywords(capsys: pytest.CaptureFixture[str]) -> None:
    exit_code = main(
        [
            "audit",
            "--client",
            "AcmeAI",
            "--competitors",
            "BetaAI",
            "--keyword",
            "ai code review",
            "--keyword",
            "automated qa testing",
            "--engines",
            "chatgpt,gemini",
            "--format",
            "markdown",
        ]
    )

    assert exit_code == 0
    captured = capsys.readouterr()
    assert "# GEO Brand Authority Audit: AcmeAI" in captured.out
    assert "ai code review" in captured.out
    assert "chatgpt, gemini" in captured.out


def test_cli_returns_exit_code_2_on_invalid_engine(capsys: pytest.CaptureFixture[str]) -> None:
    exit_code = main(
        [
            "audit",
            "--client",
            "AcmeAI",
            "--competitors",
            "BetaAI",
            "--keyword",
            "ai search",
            "--engines",
            "unknown_engine",
        ]
    )
    assert exit_code == 2
    assert "Unknown LLM engine" in capsys.readouterr().err


def test_cli_extract_from_asset_to_json(tmp_path: Path) -> None:
    brief = tmp_path / "brief.md"
    brief.write_text(
        "# Cloud Security Posture Management\n"
        "- Automated cloud compliance monitoring and SOC2 reporting.\n"
        "- Compare enterprise cloud security posture management tools.\n",
        encoding="utf-8",
    )
    out_json = tmp_path / "extracted.json"
    exit_code = main(
        [
            "extract",
            "--asset",
            str(brief),
            "--format",
            "json",
            "--max-keywords",
            "8",
            "--output",
            str(out_json),
        ]
    )
    assert exit_code == 0
    payload = json.loads(out_json.read_text(encoding="utf-8"))
    assert len(payload["keywords"]) >= 2
    assert any("cloud" in item["keyword"] for item in payload["keywords"])
