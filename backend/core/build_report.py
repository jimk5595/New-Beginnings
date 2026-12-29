"""
Structured build telemetry system.
Emits and consumes build_report.json instead of stdout scraping.
"""
import json
from pathlib import Path
from typing import List, Dict, Any, Optional
from dataclasses import dataclass, field, asdict
from datetime import datetime


@dataclass
class BuildDiagnostic:
    """Single build diagnostic entry."""
    stage: str  # "esbuild", "tsc", "eslint", "validation", "import_resolution"
    severity: str  # "error", "warning", "info"
    file: str
    line: int
    col: int
    code: str  # Error code if available (e.g., "TS2304", "ESBUILD_ERROR")
    message: str


@dataclass
class BuildReport:
    """Structured build report for a module."""
    module_name: str
    timestamp: str
    success: bool
    diagnostics: List[BuildDiagnostic] = field(default_factory=list)
    stages_completed: List[str] = field(default_factory=list)
    error_count: int = 0
    warning_count: int = 0
    
    def add_diagnostic(self, stage: str, severity: str, file: str, 
                      line: int, col: int, code: str, message: str):
        """Add a diagnostic entry."""
        diag = BuildDiagnostic(stage, severity, file, line, col, code, message)
        self.diagnostics.append(diag)
        if severity == "error":
            self.error_count += 1
        elif severity == "warning":
            self.warning_count += 1
    
    def mark_stage_complete(self, stage: str):
        """Mark a build stage as completed."""
        if stage not in self.stages_completed:
            self.stages_completed.append(stage)
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        return {
            "module_name": self.module_name,
            "timestamp": self.timestamp,
            "success": self.success,
            "diagnostics": [asdict(d) for d in self.diagnostics],
            "stages_completed": self.stages_completed,
            "error_count": self.error_count,
            "warning_count": self.warning_count
        }
    
    def save(self, module_dir: Path):
        """Save report to build_report.json in module directory."""
        report_path = module_dir / "build_report.json"
        with open(report_path, 'w', encoding='utf-8') as f:
            json.dump(self.to_dict(), f, indent=2)
    
    @staticmethod
    def load(module_dir: Path) -> Optional['BuildReport']:
        """Load report from build_report.json."""
        report_path = module_dir / "build_report.json"
        if not report_path.exists():
            return None
        try:
            with open(report_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            report = BuildReport(
                module_name=data["module_name"],
                timestamp=data["timestamp"],
                success=data["success"],
                stages_completed=data.get("stages_completed", []),
                error_count=data.get("error_count", 0),
                warning_count=data.get("warning_count", 0)
            )
            report.diagnostics = [
                BuildDiagnostic(**d) for d in data.get("diagnostics", [])
            ]
            return report
        except Exception:
            return None


def create_build_report(module_name: str) -> BuildReport:
    """Create a new build report for a module."""
    return BuildReport(
        module_name=module_name,
        timestamp=datetime.now().isoformat(),
        success=True
    )


def parse_esbuild_output(output: str, report: BuildReport):
    """Parse esbuild output and add diagnostics to report."""
    import re
    
    # Pattern: file:line:col: ERROR: message
    # or X [ERROR] message followed by file:line:col:
    error_pattern = re.compile(
        r'(\S+):(\d+):(\d+):\s*(?:ERROR:\s*)?(.+)',
        re.MULTILINE
    )
    
    for match in error_pattern.finditer(output):
        file_path, line, col, message = match.groups()
        report.add_diagnostic(
            stage="esbuild",
            severity="error",
            file=file_path,
            line=int(line),
            col=int(col),
            code="ESBUILD_ERROR",
            message=message.strip()
        )


def parse_tsc_output(output: str, report: BuildReport):
    """Parse TypeScript compiler output and add diagnostics to report."""
    import re
    
    # Pattern: file(line,col): error TS####: message
    error_pattern = re.compile(
        r'(\S+)\((\d+),(\d+)\):\s*error\s+(TS\d+):\s*(.+)',
        re.MULTILINE
    )
    
    for match in error_pattern.finditer(output):
        file_path, line, col, code, message = match.groups()
        report.add_diagnostic(
            stage="tsc",
            severity="error",
            file=file_path,
            line=int(line),
            col=int(col),
            code=code,
            message=message.strip()
        )


def parse_eslint_output(output: str, report: BuildReport):
    """Parse ESLint output and add diagnostics to report."""
    import re
    
    # Pattern: file:line:col: severity - message [rule]
    error_pattern = re.compile(
        r'(\S+):(\d+):(\d+):\s*(Error|Warning)\s+-\s*(.+?)(?:\s*\[([^\]]+)\])?$',
        re.MULTILINE
    )
    
    for match in error_pattern.finditer(output):
        file_path, line, col, severity, message = match.groups()[:5]
        code = match.group(6) or "ESLINT_ERROR"
        report.add_diagnostic(
            stage="eslint",
            severity=severity.lower(),
            file=file_path,
            line=int(line),
            col=int(col),
            code=code,
            message=message.strip()
        )


def get_blocking_errors(report: BuildReport) -> List[BuildDiagnostic]:
    """Get diagnostics that should block the build."""
    blocking = []
    for diag in report.diagnostics:
        if diag.severity == "error":
            # ESLint hook-rule and no-undef are always blocking
            if diag.stage == "eslint" and diag.code in ["react-hooks/rules-of-hooks", "no-undef"]:
                blocking.append(diag)
            # All errors from esbuild, tsc, validation are blocking
            elif diag.stage in ["esbuild", "tsc", "validation", "import_resolution"]:
                blocking.append(diag)
    return blocking


def count_build_errors(report: BuildReport) -> int:
    """Count blocking errors in structured report."""
    return len(get_blocking_errors(report))


def build_succeeded(report: BuildReport) -> bool:
    """Check if build succeeded based on structured report."""
    return report.success and report.error_count == 0
