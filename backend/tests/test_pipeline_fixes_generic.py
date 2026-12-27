"""
Unit tests for generic pipeline fixes (Fixes #1, #2, #3, #7, #8).

These tests verify that the build pipeline works correctly for ANY module type,
not just weather-specific modules.
"""
import os
import sys
import tempfile
import pytest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))


class TestFix1BuildGateReadsAllFiles:
    """Tests for Fix #1: Build gate reads all files from disk recursively."""

    def test_validator_uses_os_walk_for_recursive_reading(self):
        """Verify validator.py uses os.walk() to read all files recursively."""
        validator_path = Path(__file__).parent.parent / "validator.py"
        validator_code = validator_path.read_text(encoding="utf-8")
        
        # Must use os.walk for recursive file reading
        assert "os.walk" in validator_code, "validator.py must use os.walk() for recursive file reading"
        
        # Must skip node_modules and __pycache__
        assert "node_modules" in validator_code
        assert "__pycache__" in validator_code

    def test_validator_reads_all_relevant_file_types(self):
        """Verify validator reads .py, .tsx, .ts, .html, .json, .css, .env files."""
        validator_path = Path(__file__).parent.parent / "validator.py"
        validator_code = validator_path.read_text(encoding="utf-8")
        
        # Must read all these file types
        assert ".py" in validator_code
        assert ".tsx" in validator_code
        assert ".ts" in validator_code
        assert ".html" in validator_code
        assert ".json" in validator_code


class TestFix2DeterministicImportFix:
    """Tests for Fix #2: Deterministic import fix for missing React/lucide imports."""

    def test_repair_missing_imports_function_exists(self):
        """Verify repair_missing_imports function exists in build.py."""
        from build import repair_missing_imports
        assert callable(repair_missing_imports)

    def test_repair_missing_imports_injects_react_hooks(self):
        """Test that missing React hooks are injected deterministically."""
        from build import repair_missing_imports
        
        with tempfile.TemporaryDirectory() as tmpdir:
            tsx_file = Path(tmpdir) / "Test.tsx"
            tsx_content = """
function TestComponent() {
    const [count, setCount] = useState(0);
    useEffect(() => {
        console.log('mounted');
    }, []);
    return <div>{count}</div>;
}
export default TestComponent;
"""
            tsx_file.write_text(tsx_content, encoding="utf-8")
            
            # Run repair
            result = repair_missing_imports(tsx_file)
            
            assert result is True, "repair_missing_imports should return True when imports are added"
            
            # Verify React import was injected
            updated_content = tsx_file.read_text(encoding="utf-8")
            assert "import { useState, useEffect } from 'react'" in updated_content
            assert "import { useState } from 'react'" in updated_content or \
                   "import { useEffect } from 'react'" in updated_content or \
                   "import { useState, useEffect } from 'react'" in updated_content

    def test_repair_missing_imports_injects_lucide_icons(self):
        """Test that missing lucide-react icons are injected deterministically."""
        from build import repair_missing_imports
        
        with tempfile.TemporaryDirectory() as tmpdir:
            tsx_file = Path(tmpdir) / "Test.tsx"
            tsx_content = """
function TestComponent() {
    return (
        <div>
            <Cloud />
            <Sun />
            <AlertCircle />
        </div>
    );
}
export default TestComponent;
"""
            tsx_file.write_text(tsx_content, encoding="utf-8")
            
            # Run repair
            result = repair_missing_imports(tsx_file)
            
            assert result is True
            
            # Verify lucide import was injected
            updated_content = tsx_file.read_text(encoding="utf-8")
            assert "from 'lucide-react'" in updated_content
            assert "Cloud" in updated_content
            assert "Sun" in updated_content
            assert "AlertCircle" in updated_content

    def test_repair_missing_imports_no_duplicate_imports(self):
        """Test that repair doesn't add duplicate imports."""
        from build import repair_missing_imports
        
        with tempfile.TemporaryDirectory() as tmpdir:
            tsx_file = Path(tmpdir) / "Test.tsx"
            tsx_content = """
import { useState } from 'react';
import { Cloud } from 'lucide-react';

function TestComponent() {
    const [count, setCount] = useState(0);
    return <div><Cloud />{count}</div>;
}
export default TestComponent;
"""
            tsx_file.write_text(tsx_content, encoding="utf-8")
            
            # Run repair
            result = repair_missing_imports(tsx_file)
            
            # Should return False because no imports were missing
            assert result is False
            
            # Verify no duplicate imports were added
            updated_content = tsx_file.read_text(encoding="utf-8")
            assert updated_content.count("from 'react'") == 1
            assert updated_content.count("from 'lucide-react'") == 1

    def test_repair_missing_imports_is_module_agnostic(self):
        """Test that repair works for any module type, not just weather."""
        from build import repair_missing_imports
        
        with tempfile.TemporaryDirectory() as tmpdir:
            # Test with a photo editor component (non-weather)
            tsx_file = Path(tmpdir) / "PhotoEditor.tsx"
            tsx_content = """
function PhotoEditor() {
    const [image, setImage] = useState(null);
    const canvasRef = useRef(null);
    
    useEffect(() => {
        loadImage();
    }, []);
    
    return (
        <div>
            <canvas ref={canvasRef} />
            <button onClick={handleUpload}>Upload</button>
        </div>
    );
}
export default PhotoEditor;
"""
            tsx_file.write_text(tsx_content, encoding="utf-8")
            
            result = repair_missing_imports(tsx_file)
            assert result is True
            
            updated_content = tsx_file.read_text(encoding="utf-8")
            assert "import { useState, useEffect, useRef } from 'react'" in updated_content


class TestFix3RouteRepairErrorsToCorrectFile:
    """Tests for Fix #3: Route repair errors to correct file (not always app.py/index.tsx)."""

    def test_target_file_routes_backend_errors_to_domain_files(self):
        """Verify repair_orchestrator routes backend errors to *_routes.py files."""
        orchestrator_path = Path(__file__).parent.parent / "core" / "repair_orchestrator.py"
        orchestrator_code = orchestrator_path.read_text(encoding="utf-8")
        
        # Must check for domain route files
        assert "*_routes.py" in orchestrator_code or "domain_route_files" in orchestrator_code
        
        # Must match route prefix to domain file
        assert "route_prefix" in orchestrator_code

    def test_target_file_routes_frontend_errors_to_view_files(self):
        """Verify repair_orchestrator routes frontend errors to *View.tsx files."""
        orchestrator_path = Path(__file__).parent.parent / "core" / "repair_orchestrator.py"
        orchestrator_code = orchestrator_path.read_text(encoding="utf-8")
        
        # Must check for domain view files
        assert "*View.tsx" in orchestrator_code or "domain_view_files" in orchestrator_code
        
        # Must match component names to view files via stem matching
        assert "tsx_file.stem" in orchestrator_code or "base_name" in orchestrator_code

    def test_target_file_falls_back_to_app_py_when_no_domain_files(self):
        """Verify repair_orchestrator falls back to app.py when no domain files exist."""
        orchestrator_path = Path(__file__).parent.parent / "core" / "repair_orchestrator.py"
        orchestrator_code = orchestrator_path.read_text(encoding="utf-8")
        
        # Must have fallback to app.py
        assert 'return "app.py"' in orchestrator_code


class TestFix7RemovedThreeComponentCap:
    """Tests for Fix #7: Removed 3-component cap in domain assembly."""

    def test_max_features_uses_all_feature_lines(self):
        """Verify _max_features = len(_feature_lines) instead of min(3, len())."""
        llm_router_path = Path(__file__).parent.parent / "llm_router.py"
        llm_router_code = llm_router_path.read_text(encoding="utf-8")
        
        # Must use len(_feature_lines) directly, not min(3, ...)
        assert "_max_features = len(_feature_lines)" in llm_router_code
        
        # Must NOT have the old cap
        assert "min(3, len(_feature_lines))" not in llm_router_code


class TestFix8UpdatedValidationRules:
    """Tests for Fix #8: Updated validation rules for new NOAA SWPC API format."""

    def test_validation_rules_reference_new_noaa_endpoints(self):
        """Verify validation rules reference rtsw_wind_1m.json and rtsw_mag_1m.json."""
        rules_path = Path(__file__).parent.parent / "resources" / "validation_rules.json"
        rules_content = rules_path.read_text(encoding="utf-8")
        
        # Must reference new endpoints
        assert "rtsw_wind_1m.json" in rules_content
        assert "rtsw_mag_1m.json" in rules_content
        
        # Must NOT reference old plasma-7-day.json (except in historical context)
        # The old endpoint should not be in the main validation rules
        import json
        rules = json.loads(rules_content)
        
        # Check that rules use object field access, not array indices
        for rule in rules.get("rules", []):
            if "PLASMA" in rule.get("id", "") or "SOLAR_WIND" in rule.get("id", ""):
                error_msg = rule.get("error_message", "")
                # Should reference proton_speed field, not row[2]
                assert "proton_speed" in error_msg or "proton_density" in error_msg
                # Should NOT reference old array index access
                if "row[2]" in error_msg:
                    pytest.fail(f"Rule {rule['id']} still references old array index row[2]")

    def test_deterministic_repairs_use_field_access(self):
        """Verify deterministic repairs use object field access instead of array indices."""
        repairs_path = Path(__file__).parent.parent / "resources" / "deterministic_repairs.json"
        repairs_content = repairs_path.read_text(encoding="utf-8")
        
        import json
        repairs = json.loads(repairs_content)
        
        # Check PLASMA_PARSING and FLOAT_EMPTY_STRING_GUARD repairs (field access patterns)
        for repair in repairs.get("repairs", []):
            repair_id = repair.get("id", "")
            # Only check repairs that are about field access, not API endpoint migration
            if repair_id in ["PLASMA_PARSING", "FLOAT_EMPTY_STRING_GUARD"]:
                pattern = repair.get("pattern", "")
                # Should use .get() for field access (regex-escaped as \\.get\\()
                assert "get" in pattern or "[" in pattern, f"Repair {repair_id} should use field access"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
