"""Command-line interface and audit orchestration runner for geo-audit."""

from __future__ import annotations

import argparse
import logging
import sys
from collections.abc import Sequence
from pathlib import Path

from geo_audit.analysis import ReportFormat, get_formatter
from geo_audit.config import AuditConfig, SwotThresholds
from geo_audit.ingestion import (
    AuditIngestionPipeline,
    IngestionError,
    InMemoryKeywordSource,
    KeywordDataSource,
    LLMProbeIngestor,
    MockGscIngestor,
    MockLLMProbeIngestor,
    MockSerpIngestor,
    SearchPerformanceIngestor,
    SerpIngestor,
    load_keyword_source,
)
from geo_audit.models import AuditReport, LLMEngine
from geo_audit.processing import ProcessingEngine

LOGGER = logging.getLogger("geo_audit")


def run_audit(
    config: AuditConfig,
    keyword_source: KeywordDataSource,
    *,
    gsc_ingestor: SearchPerformanceIngestor | None = None,
    serp_ingestor: SerpIngestor | None = None,
    llm_ingestor: LLMProbeIngestor | None = None,
    seed: int = 42,
) -> AuditReport:
    """Execute the full ingest -> process pipeline with pluggable providers."""
    pipeline = AuditIngestionPipeline(
        keyword_source=keyword_source,
        gsc_ingestor=gsc_ingestor or MockGscIngestor(seed=seed),
        serp_ingestor=serp_ingestor or MockSerpIngestor(seed=seed),
        llm_ingestor=llm_ingestor or MockLLMProbeIngestor(seed=seed),
    )
    bundle = pipeline.run(config)
    engine = ProcessingEngine(config=config)
    return engine.process(bundle)


def _parse_csv_list(raw_values: Sequence[str]) -> tuple[str, ...]:
    items: list[str] = []
    for entry in raw_values:
        for part in entry.split(","):
            cleaned = part.strip()
            if cleaned:
                items.append(cleaned)
    return tuple(items)


def _parse_engines(raw_engines: str) -> tuple[LLMEngine, ...]:
    tokens = _parse_csv_list([raw_engines])
    engines: list[LLMEngine] = []
    for token in tokens:
        try:
            engines.append(LLMEngine(token.lower()))
        except ValueError as exc:
            valid = ", ".join(e.value for e in LLMEngine)
            raise ValueError(f"Unknown LLM engine {token!r}. Valid options: {valid}.") from exc
    return tuple(dict.fromkeys(engines))


def build_parser() -> argparse.ArgumentParser:
    """Construct the top-level CLI argument parser."""
    parser = argparse.ArgumentParser(
        prog="geo-audit",
        description=(
            "Generative Engine Optimization (GEO) audit CLI: parse keywords, "
            "map brand authority vs. competitors, and output SWOT reports."
        ),
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    audit_parser = subparsers.add_parser(
        "audit",
        help="Run a comparative GEO brand authority and SWOT audit.",
    )
    audit_parser.add_argument(
        "--client",
        required=True,
        help="Target client brand name to audit.",
    )
    audit_parser.add_argument(
        "--competitors",
        action="append",
        required=True,
        help="Comma-separated competitor names (may be passed multiple times).",
    )

    input_group = audit_parser.add_mutually_exclusive_group(required=True)
    input_group.add_argument(
        "--keywords-file",
        type=Path,
        help="Path to a .csv or .json keyword dataset.",
    )
    input_group.add_argument(
        "--keyword",
        action="append",
        dest="keywords",
        help="Inline keyword to audit (may be passed multiple times).",
    )

    audit_parser.add_argument(
        "--engines",
        default=",".join(e.value for e in LLMEngine),
        help=(
            "Comma-separated generative engines to probe "
            "(default: chatgpt,perplexity,gemini,claude)."
        ),
    )
    audit_parser.add_argument(
        "--format",
        dest="report_format",
        choices=[fmt.value for fmt in ReportFormat],
        default=ReportFormat.MARKDOWN.value,
        help="Output report format (default: markdown).",
    )
    audit_parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Write rendered report to this file path instead of stdout.",
    )
    audit_parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Deterministic RNG seed for mock ingestors (default: 42).",
    )
    audit_parser.add_argument(
        "--strong-threshold",
        type=float,
        default=60.0,
        help=(
            "GEO visibility threshold (0-100) for Strength/Threat classification "
            "(default: 60.0)."
        ),
    )
    audit_parser.add_argument(
        "--weak-threshold",
        type=float,
        default=35.0,
        help=(
            "GEO visibility threshold (0-100) for whitespace Opportunity detection "
            "(default: 35.0)."
        ),
    )
    audit_parser.add_argument(
        "-v",
        "--verbose",
        action="store_true",
        help="Enable diagnostic logging to stderr.",
    )
    return parser


def _configure_logging(verbose: bool) -> None:
    level = logging.INFO if verbose else logging.WARNING
    logging.basicConfig(
        level=level,
        format="%(levelname)s %(name)s: %(message)s",
        stream=sys.stderr,
    )


def main(argv: Sequence[str] | None = None) -> int:
    """CLI entrypoint returning a POSIX exit status code."""
    parser = build_parser()
    args = parser.parse_args(argv)
    _configure_logging(verbose=bool(args.verbose))

    if args.command != "audit":
        parser.error(f"Unsupported command: {args.command}")

    try:
        competitors = _parse_csv_list(args.competitors)
        engines = _parse_engines(args.engines)
        thresholds = SwotThresholds(
            strong_visibility=args.strong_threshold,
            weak_visibility=args.weak_threshold,
        )
        config = AuditConfig(
            client_brand=args.client,
            competitors=competitors,
            engines=engines,
            thresholds=thresholds,
        )

        if args.keywords_file is not None:
            keyword_source: KeywordDataSource = load_keyword_source(args.keywords_file)
        else:
            keyword_source = InMemoryKeywordSource(args.keywords or [])

        LOGGER.info(
            "Starting GEO audit for %s against %s",
            config.client_brand,
            ", ".join(config.competitors),
        )
        report = run_audit(config=config, keyword_source=keyword_source, seed=args.seed)
        formatter = get_formatter(args.report_format)

        if args.output is not None:
            written = formatter.write(report, args.output)
            LOGGER.info("Report written to %s", written)
            print(f"GEO audit report written to {written}", file=sys.stderr)
        else:
            sys.stdout.write(formatter.render(report))
        return 0
    except (IngestionError, ValueError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
