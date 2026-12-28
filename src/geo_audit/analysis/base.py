"""Abstract base class and format registry types for GEO audit report generators."""

from __future__ import annotations

from abc import ABC, abstractmethod
from enum import StrEnum
from pathlib import Path

from geo_audit.models import AuditReport


class ReportFormat(StrEnum):
    """Supported output report formats."""

    JSON = "json"
    MARKDOWN = "markdown"


class ReportFormatter(ABC):
    """Abstract interface for serializing an AuditReport into a target representation."""

    @property
    @abstractmethod
    def format_type(self) -> ReportFormat:
        """Return the ReportFormat implemented by this formatter."""

    @abstractmethod
    def render(self, report: AuditReport) -> str:
        """Render an AuditReport into its formatted string representation."""

    def write(self, report: AuditReport, output_path: Path) -> Path:
        """Render and persist an AuditReport to disk, creating parent directories if needed."""
        output_path.parent.mkdir(parents=True, exist_ok=True)
        rendered = self.render(report)
        output_path.write_text(rendered, encoding="utf-8")
        return output_path
