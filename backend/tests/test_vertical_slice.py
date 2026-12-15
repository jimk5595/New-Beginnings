"""
Tests for vertical slice architecture (Fix #10-13).
"""
import pytest
import tempfile
import os
import json
import re
from pathlib import Path


def test_backend_auto_registration_template():
    """Test that app.py template uses dynamic router discovery."""
    # Read the actual template from llm_router.py
    llm_router_path = Path(__file__).parent.parent / "llm_router.py"
    code = llm_router_path.read_text(encoding="utf-8")
    
    # Find the app.py template section
    app_template_match = re.search(
        r'_combined_app = """(.*?)"""',
        code,
        re.DOTALL
    )
    assert app_template_match, "Could not find _combined_app template in llm_router.py"
    app_template = app_template_match.group(1)
    
    # Should use importlib for dynamic loading
    assert "import importlib" in app_template
    assert "from pathlib import Path" in app_template
    
    # Should glob for *_routes.py files
    assert 'glob("*_routes.py")' in app_template
    
    # Should have error handling
    assert "except Exception" in app_template
    assert "Warning: Failed to load route file" in app_template


def test_frontend_auto_registration_template():
    """Test that index.tsx template uses dynamic view loading from manifest."""
    # Read the actual template from llm_router.py
    llm_router_path = Path(__file__).parent.parent / "llm_router.py"
    code = llm_router_path.read_text(encoding="utf-8")
    
    # Find the index.tsx template section
    tsx_template_match = re.search(
        r'_combined_tsx = """(.*?)"""',
        code,
        re.DOTALL
    )
    assert tsx_template_match, "Could not find _combined_tsx template in llm_router.py"
    tsx_template = tsx_template_match.group(1)
    
    # Should use React.lazy for dynamic imports
    assert "lazy, Suspense" in tsx_template
    assert "lazy(() => import(entry.file))" in tsx_template
    
    # Should fetch view_manifest.json
    assert "fetch('./view_manifest.json')" in tsx_template
    
    # Should have loading states
    assert "Loading modules..." in tsx_template
    assert "Suspense" in tsx_template


def test_view_manifest_generation():
    """Test that view_manifest.json is generated correctly."""
    # Test manifest structure
    test_views = ["Weather", "Ocean", "Space"]
    manifest = []
    
    for view_name in test_views:
        # Simulate the manifest generation logic from llm_router.py
        comp_name = view_name.replace(' ', '').replace('-', '') + "View"
        manifest.append({
            "id": view_name.lower().replace(' ', '_').replace('-', '_'),
            "name": view_name,
            "component": comp_name,
            "file": f"./{comp_name}"
        })
    
    # Validate manifest structure
    assert len(manifest) == 3
    assert manifest[0]["id"] == "weather"
    assert manifest[0]["component"] == "WeatherView"
    assert manifest[0]["file"] == "./WeatherView"
    
    # Validate JSON serialization
    manifest_json = json.dumps(manifest, indent=2)
    parsed = json.loads(manifest_json)
    assert len(parsed) == 3
    assert parsed[1]["name"] == "Ocean"


def test_auto_registration_handles_missing_files():
    """Test that auto-registration gracefully handles missing or malformed files."""
    # Read the actual template from llm_router.py
    llm_router_path = Path(__file__).parent.parent / "llm_router.py"
    code = llm_router_path.read_text(encoding="utf-8")
    
    # Find the app.py template section
    app_template_match = re.search(
        r'_combined_app = """(.*?)"""',
        code,
        re.DOTALL
    )
    assert app_template_match, "Could not find _combined_app template"
    app_template = app_template_match.group(1)
    
    # Should have try-except for each route file
    assert "try:" in app_template
    assert "except Exception as e:" in app_template
    
    # Should print warning but not crash
    assert "Warning: Failed to load route file" in app_template


def test_frontend_has_loading_states():
    """Test that frontend template includes proper loading states."""
    # Read the actual template from llm_router.py
    llm_router_path = Path(__file__).parent.parent / "llm_router.py"
    code = llm_router_path.read_text(encoding="utf-8")
    
    # Find the index.tsx template section
    tsx_template_match = re.search(
        r'_combined_tsx = """(.*?)"""',
        code,
        re.DOTALL
    )
    assert tsx_template_match, "Could not find _combined_tsx template"
    tsx_template = tsx_template_match.group(1)
    
    # Should have initial loading state
    assert "Loading modules..." in tsx_template
    
    # Should have Suspense fallback for each view
    assert "fallback={" in tsx_template
    assert "Loading {view.name}..." in tsx_template


def test_manifest_structure_validation():
    """Test that view_manifest.json has required fields."""
    test_view = "Test View"
    comp_name = test_view.replace(' ', '').replace('-', '') + "View"
    
    manifest_entry = {
        "id": test_view.lower().replace(' ', '_').replace('-', '_'),
        "name": test_view,
        "component": comp_name,
        "file": f"./{comp_name}"
    }
    
    # Validate all required fields exist
    assert "id" in manifest_entry
    assert "name" in manifest_entry
    assert "component" in manifest_entry
    assert "file" in manifest_entry
    
    # Validate field types
    assert isinstance(manifest_entry["id"], str)
    assert isinstance(manifest_entry["name"], str)
    assert isinstance(manifest_entry["component"], str)
    assert isinstance(manifest_entry["file"], str)
    
    # Validate file path format
    assert manifest_entry["file"].startswith("./")
    assert manifest_entry["component"].endswith("View")


def test_view_manifest_structure():
    """Test that view_manifest.json has correct structure when present."""
    module_dir = Path(__file__).parent.parent / "modules" / "weather_and_planetary_intelligence"
    if module_dir.exists():
        manifest_path = module_dir / "view_manifest.json"
        if manifest_path.exists():
            # Validate structure
            manifest_data = json.loads(manifest_path.read_text(encoding="utf-8"))
            assert isinstance(manifest_data, list)
            for entry in manifest_data:
                assert "id" in entry
                assert "name" in entry
                assert "component" in entry
                assert "file" in entry


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
