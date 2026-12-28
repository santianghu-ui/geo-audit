"""File-based and in-memory keyword data source implementations."""

from __future__ import annotations

import csv
import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from geo_audit.ingestion.base import IngestionError, KeywordDataSource
from geo_audit.models import KeywordRecord, SearchIntent


def _parse_intent(raw_value: str | None) -> SearchIntent:
    if not raw_value:
        return SearchIntent.COMMERCIAL
    normalized = raw_value.strip().lower()
    try:
        return SearchIntent(normalized)
    except ValueError as exc:
        valid = ", ".join(item.value for item in SearchIntent)
        raise IngestionError(
            f"Unsupported search intent {raw_value!r}. Expected one of: {valid}."
        ) from exc


def _parse_volume(raw_value: Any) -> int:
    if raw_value is None or raw_value == "":
        return 0
    try:
        volume = int(raw_value)
    except (TypeError, ValueError) as exc:
        raise IngestionError(f"Invalid monthly_search_volume value: {raw_value!r}") from exc
    if volume < 0:
        raise IngestionError(f"monthly_search_volume must be non-negative (got {volume})")
    return volume


class InMemoryKeywordSource(KeywordDataSource):
    """Keyword provider backed by an in-memory collection of records or raw terms."""

    def __init__(self, keywords: Sequence[KeywordRecord | str]) -> None:
        records: list[KeywordRecord] = []
        for item in keywords:
            if isinstance(item, KeywordRecord):
                records.append(item)
            else:
                records.append(KeywordRecord(keyword=item))
        self._records = tuple(records)

    def load_keywords(self) -> Sequence[KeywordRecord]:
        return self._records


class CsvKeywordSource(KeywordDataSource):
    """Loads keyword records from a UTF-8 CSV file.

    Supported headers:
        - ``keyword`` (required)
        - ``intent`` (optional, defaults to ``commercial``)
        - ``monthly_search_volume`` or ``volume`` (optional, defaults to 0)
        - ``topic_cluster`` or ``cluster`` (optional, defaults to ``general``)
    """

    def __init__(self, path: Path) -> None:
        self._path = path

    def load_keywords(self) -> Sequence[KeywordRecord]:
        if not self._path.exists():
            raise IngestionError(f"Keyword CSV file not found: {self._path}")

        records: list[KeywordRecord] = []
        with self._path.open("r", encoding="utf-8", newline="") as handle:
            reader = csv.DictReader(handle)
            if not reader.fieldnames:
                raise IngestionError(f"Keyword CSV file is empty or missing headers: {self._path}")

            normalized_fields = {name.strip().lower(): name for name in reader.fieldnames if name}
            if "keyword" not in normalized_fields:
                raise IngestionError(
                    f"Keyword CSV file {self._path} must include a 'keyword' column."
                )

            for line_num, row in enumerate(reader, start=2):
                lowered = {
                    k.strip().lower(): (v.strip() if isinstance(v, str) else "")
                    for k, v in row.items()
                    if k is not None
                }
                term = lowered.get("keyword", "")
                if not term:
                    continue
                try:
                    intent = _parse_intent(lowered.get("intent"))
                    volume = _parse_volume(
                        lowered.get("monthly_search_volume") or lowered.get("volume")
                    )
                    cluster = (
                        lowered.get("topic_cluster") or lowered.get("cluster") or "general"
                    )
                    records.append(
                        KeywordRecord(
                            keyword=term,
                            intent=intent,
                            monthly_search_volume=volume,
                            topic_cluster=cluster,
                        )
                    )
                except (ValueError, IngestionError) as exc:
                    raise IngestionError(
                        f"Failed to parse CSV row {line_num} in {self._path}: {exc}"
                    ) from exc

        return tuple(records)


class JsonKeywordSource(KeywordDataSource):
    """Loads keyword records from a JSON file containing strings or objects."""

    def __init__(self, path: Path) -> None:
        self._path = path

    def load_keywords(self) -> Sequence[KeywordRecord]:
        if not self._path.exists():
            raise IngestionError(f"Keyword JSON file not found: {self._path}")

        try:
            payload: Any = json.loads(self._path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise IngestionError(f"Invalid JSON in {self._path}: {exc}") from exc

        items: Any = payload.get("keywords") if isinstance(payload, dict) else payload
        if not isinstance(items, list):
            raise IngestionError(
                f"Expected a JSON list or an object with a 'keywords' list in {self._path}."
            )

        records: list[KeywordRecord] = []
        for idx, entry in enumerate(items):
            if isinstance(entry, str):
                records.append(KeywordRecord(keyword=entry))
            elif isinstance(entry, dict):
                raw_keyword = entry.get("keyword")
                if not isinstance(raw_keyword, str) or not raw_keyword.strip():
                    raise IngestionError(
                        f"Missing or invalid 'keyword' at index {idx} in {self._path}."
                    )
                intent = _parse_intent(
                    entry.get("intent") if isinstance(entry.get("intent"), str) else None
                )
                volume = _parse_volume(
                    entry.get("monthly_search_volume", entry.get("volume", 0))
                )
                raw_cluster = entry.get("topic_cluster", entry.get("cluster", "general"))
                cluster = str(raw_cluster) if raw_cluster else "general"
                records.append(
                    KeywordRecord(
                        keyword=raw_keyword,
                        intent=intent,
                        monthly_search_volume=volume,
                        topic_cluster=cluster,
                    )
                )
            else:
                type_name = type(entry).__name__
                raise IngestionError(
                    f"Unsupported keyword entry at index {idx} in {self._path}: {type_name}"
                )

        return tuple(records)


def load_keyword_source(path: Path) -> KeywordDataSource:
    """Instantiate the appropriate KeywordDataSource based on file extension."""
    suffix = path.suffix.lower()
    if suffix == ".csv":
        return CsvKeywordSource(path)
    if suffix == ".json":
        return JsonKeywordSource(path)
    raise IngestionError(
        f"Unsupported keyword file extension {suffix!r}. Expected '.csv' or '.json'."
    )
