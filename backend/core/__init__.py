# Core backend package

import importlib
import re
from pathlib import Path


class RuntimeSimulator:
    """Validates that the application has route handlers defined."""

    ROUTER_DECORATOR_RE = re.compile(r"@router\.(get|post|put|delete|patch)\b")

    def __init__(self, module_path):
        self.module_path = Path(module_path)

    def validate(self):
        app_file = self.module_path / "app.py"
        route_count = 0

        if app_file.exists():
            content = app_file.read_text()
            route_count += len(re.findall(
                r"@(?:app|application)\.(?:route|get|post|put|delete|patch)\b",
                content,
            ))

        routers_dir = self.module_path / "routers"
        if routers_dir.is_dir():
            for py_file in routers_dir.glob("*.py"):
                content = py_file.read_text()
                route_count += len(self.ROUTER_DECORATOR_RE.findall(content))

        if route_count == 0:
            raise RuntimeError(
                "No route handlers defined in app.py or routers/*.py"
            )

        return True
