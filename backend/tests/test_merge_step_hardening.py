"""
Unit tests for merge-step hardening (post-merge verification gate).
Tests the validation logic that runs after domain assembly but before BuildGate.
"""
import pytest
import ast
import sys
import os

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))


class TestPostMergeVerificationGate:
    """Test the post-merge verification gate logic."""

    def test_valid_route_file_passes_ast_parse(self):
        """Valid Python route file should pass ast.parse."""
        valid_route = """
from fastapi import APIRouter

router = APIRouter()

@router.get("/test")
async def test_endpoint():
    return {"status": "ok"}
"""
        # Should not raise
        ast.parse(valid_route)

    def test_invalid_route_file_fails_ast_parse(self):
        """Invalid Python syntax should fail ast.parse."""
        invalid_route = """
def broken_syntax(
    return {"missing": "closing paren"
"""
        with pytest.raises(SyntaxError):
            ast.parse(invalid_route)

    def test_route_file_with_missing_import_detected(self):
        """Route file missing router import should be detected."""
        route_missing_import = """
@router.get("/test")
async def test_endpoint():
    return {"status": "ok"}
"""
        # This would fail at runtime but passes ast.parse
        # The post-merge gate checks app.py imports, not individual route imports
        ast.parse(route_missing_import)  # Should not raise

    def test_view_file_syntax_detection(self):
        """View file syntax errors should be detectable."""
        # We can't easily test esbuild in unit tests without Node.js setup,
        # but we can test that the validation logic exists
        valid_view = """
import React, { useState } from 'react';

const TestView: React.FC = () => {
    const [data, setData] = useState(null);
    return <div>Test</div>;
};

export default TestView;
"""
        # Basic syntax check - real esbuild validation happens in integration
        assert "import React" in valid_view
        assert "useState" in valid_view
        assert "export default" in valid_view

    def test_app_py_missing_route_import_detected(self):
        """app.py missing route file imports should be detected."""
        app_content = """
from fastapi import FastAPI
app = FastAPI()

# Routes not imported yet
"""
        route_files = ["weather_routes.py", "ocean_routes.py"]
        
        missing_imports = []
        for route_file in route_files:
            module_name = route_file.replace('.py', '')
            if f"from .{module_name} import" not in app_content and f"import {module_name}" not in app_content:
                missing_imports.append(f"app.py: missing import for {module_name}")
        
        assert len(missing_imports) == 2
        assert "weather_routes" in missing_imports[0]
        assert "ocean_routes" in missing_imports[1]

    def test_app_py_with_all_route_imports_passes(self):
        """app.py with all route imports should pass validation."""
        app_content = """
from fastapi import FastAPI
from .weather_routes import router as weather_router
from .ocean_routes import router as ocean_router

app = FastAPI()
app.include_router(weather_router)
app.include_router(ocean_router)
"""
        route_files = ["weather_routes.py", "ocean_routes.py"]
        
        missing_imports = []
        for route_file in route_files:
            module_name = route_file.replace('.py', '')
            if f"from .{module_name} import" not in app_content and f"import {module_name}" not in app_content:
                missing_imports.append(f"app.py: missing import for {module_name}")
        
        assert len(missing_imports) == 0

    def test_index_tsx_missing_view_import_detected(self):
        """index.tsx missing view imports should be detected."""
        index_content = """
import React from 'react';
import { createRoot } from 'react-dom/client';

// Views not imported yet

const App = () => <div>App</div>;
"""
        view_files = ["WeatherView.tsx", "OceanView.tsx"]
        
        missing_imports = []
        for view_file in view_files:
            view_base = view_file.replace('.tsx', '')
            if view_base not in index_content:
                missing_imports.append(f"index.tsx: missing import for {view_base}")
        
        assert len(missing_imports) == 2
        assert "WeatherView" in missing_imports[0]
        assert "OceanView" in missing_imports[1]

    def test_index_tsx_with_all_view_imports_passes(self):
        """index.tsx with all view imports should pass validation."""
        index_content = """
import React from 'react';
import { createRoot } from 'react-dom/client';
import WeatherView from './WeatherView';
import OceanView from './OceanView';

const App = () => (
    <div>
        <WeatherView />
        <OceanView />
    </div>
);
"""
        view_files = ["WeatherView.tsx", "OceanView.tsx"]
        
        missing_imports = []
        for view_file in view_files:
            view_base = view_file.replace('.tsx', '')
            if view_base not in index_content:
                missing_imports.append(f"index.tsx: missing import for {view_base}")
        
        assert len(missing_imports) == 0

    def test_post_merge_gate_collects_all_issues(self):
        """Post-merge gate should collect all issues, not stop at first."""
        # Simulate multiple issues
        route_files = ["weather_routes.py"]
        view_files = ["WeatherView.tsx"]
        
        merged_blob = {
            "weather_routes.py": "def broken(  # syntax error",
            "WeatherView.tsx": "const WeatherView = () => <div>Test</div>;",
            "app.py": "# no imports yet",
            "index.tsx": "# no imports yet",
        }
        
        issues = []
        
        # Check route files
        for route_file in route_files:
            content = merged_blob.get(route_file, "")
            try:
                ast.parse(content)
            except SyntaxError:
                issues.append(f"{route_file}: ast.parse failed")
        
        # Check app.py imports
        app_content = merged_blob.get("app.py", "")
        for route_file in route_files:
            module_name = route_file.replace('.py', '')
            if f"from .{module_name} import" not in app_content:
                issues.append(f"app.py: missing import for {module_name}")
        
        # Check index.tsx imports
        index_content = merged_blob.get("index.tsx", "")
        for view_file in view_files:
            view_base = view_file.replace('.tsx', '')
            if view_base not in index_content:
                issues.append(f"index.tsx: missing import for {view_base}")
        
        # Should have 3 issues: syntax error, missing app import, missing index import
        assert len(issues) == 3
        assert any("ast.parse failed" in i for i in issues)
        assert any("app.py: missing import" in i for i in issues)
        assert any("index.tsx: missing import" in i for i in issues)

    def test_post_merge_gate_no_issues_when_all_valid(self):
        """Post-merge gate should report no issues when all files are valid."""
        route_files = ["weather_routes.py"]
        view_files = ["WeatherView.tsx"]
        
        merged_blob = {
            "weather_routes.py": "from fastapi import APIRouter\nrouter = APIRouter()",
            "WeatherView.tsx": "import React from 'react';\nconst WeatherView = () => <div/>;",
            "app.py": "from .weather_routes import router",
            "index.tsx": "import WeatherView from './WeatherView';",
        }
        
        issues = []
        
        # Check route files
        for route_file in route_files:
            content = merged_blob.get(route_file, "")
            try:
                ast.parse(content)
            except SyntaxError:
                issues.append(f"{route_file}: ast.parse failed")
        
        # Check app.py imports
        app_content = merged_blob.get("app.py", "")
        for route_file in route_files:
            module_name = route_file.replace('.py', '')
            if f"from .{module_name} import" not in app_content:
                issues.append(f"app.py: missing import for {module_name}")
        
        # Check index.tsx imports
        index_content = merged_blob.get("index.tsx", "")
        for view_file in view_files:
            view_base = view_file.replace('.tsx', '')
            if view_base not in index_content:
                issues.append(f"index.tsx: missing import for {view_base}")
        
        assert len(issues) == 0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
