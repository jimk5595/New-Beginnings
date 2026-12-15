"""
Test pipeline fixes for Phase 4:
- Task 6: Pre-flight runs esbuild
- Task 7: Stops on blocking issues (Python syntax errors, blocking LLM calls)
- Task 8: Verify before/after build result
"""
import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from core.repair_orchestrator import RepairOrchestrator
import asyncio

async def test_preflight_esbuild():
    """Task 6: Verify pre-flight runs esbuild"""
    orchestrator = RepairOrchestrator()
    
    # Create a test module with a syntax error
    test_module = "test_preflight_module"
    module_dir = orchestrator.backend_dir / "modules" / test_module
    module_dir.mkdir(parents=True, exist_ok=True)
    
    # Create index.tsx with syntax error
    (module_dir / "index.tsx").write_text("""
import React from 'react';
const TestComponent = () => {
    return <div>Test</div>
// Missing closing brace
""")
    
    # Create minimal module.json
    (module_dir / "module.json").write_text('{"name": "test_preflight_module", "version": "1.0.0"}')
    
    # Create minimal app.py
    (module_dir / "app.py").write_text("""
from fastapi import APIRouter
router = APIRouter()
def register(): return router
""")
    
    # Run diagnostic
    report = await orchestrator.run_diagnostic(test_module)
    
    # Verify esbuild was run and caught the error
    assert "build_errors" in report, "build_errors should be in report"
    assert len(report["build_errors"]) > 0, "Should have detected build errors from esbuild"
    print(f"✓ Task 6 PASSED: Pre-flight runs esbuild, detected {len(report['build_errors'])} errors")
    
    # Cleanup
    import shutil
    shutil.rmtree(module_dir)
    
    return True

async def test_blocking_python_syntax():
    """Task 7: Verify stops on Python syntax errors"""
    orchestrator = RepairOrchestrator()
    
    test_module = "test_blocking_syntax"
    module_dir = orchestrator.backend_dir / "modules" / test_module
    module_dir.mkdir(parents=True, exist_ok=True)
    
    # Create index.tsx (valid)
    (module_dir / "index.tsx").write_text("""
import React from 'react';
const TestComponent = () => <div>Test</div>;
export default TestComponent;
""")
    
    (module_dir / "module.json").write_text('{"name": "test_blocking_syntax", "version": "1.0.0"}')
    
    # Create app.py with syntax error
    (module_dir / "app.py").write_text("""
from fastapi import APIRouter
router = APIRouter()
def register(: return router  # Syntax error here
""")
    
    report = await orchestrator.run_diagnostic(test_module)
    
    # Should be BLOCKED due to Python syntax error
    assert report["overall_health"] == "BLOCKED", f"Should be BLOCKED, got {report['overall_health']}"
    assert "python_errors" in report, "Should have python_errors"
    assert len(report["python_errors"]) > 0, "Should have detected Python syntax error"
    print(f"✓ Task 7a PASSED: Stops on Python syntax errors")
    
    # Cleanup
    import shutil
    shutil.rmtree(module_dir)
    
    return True

async def test_blocking_llm_calls():
    """Task 7: Verify stops on blocking LLM calls in data routes"""
    orchestrator = RepairOrchestrator()
    
    test_module = "test_blocking_llm"
    module_dir = orchestrator.backend_dir / "modules" / test_module
    module_dir.mkdir(parents=True, exist_ok=True)
    
    (module_dir / "index.tsx").write_text("""
import React from 'react';
const TestComponent = () => <div>Test</div>;
export default TestComponent;
""")
    
    (module_dir / "module.json").write_text('{"name": "test_blocking_llm", "version": "1.0.0"}')
    
    # Create app.py with blocking LLM call in data route
    (module_dir / "app.py").write_text("""
from fastapi import APIRouter
from core.llm_client import call_llm_async

router = APIRouter()

@router.get("/data")
async def get_data():
    # This is a blocking LLM call in a data route - should be blocked
    result = await call_llm_async("test")
    return {"data": result}

def register(): return router
""")
    
    report = await orchestrator.run_diagnostic(test_module)
    
    # Should be BLOCKED due to blocking LLM call
    assert report["overall_health"] == "BLOCKED", f"Should be BLOCKED, got {report['overall_health']}"
    assert "blocking_issues" in report, "Should have blocking_issues"
    print(f"✓ Task 7b PASSED: Stops on blocking LLM calls in data routes")
    
    # Cleanup
    import shutil
    shutil.rmtree(module_dir)
    
    return True

async def test_before_after_verification():
    """Task 8: Verify before/after build result tracking"""
    orchestrator = RepairOrchestrator()
    
    test_module = "test_verification"
    module_dir = orchestrator.backend_dir / "modules" / test_module
    module_dir.mkdir(parents=True, exist_ok=True)
    
    # Create module with build error
    (module_dir / "index.tsx").write_text("""
import React from 'react';
const TestComponent = () => {
    return <div>Test</div>
// Missing closing brace
""")
    
    (module_dir / "module.json").write_text('{"name": "test_verification", "version": "1.0.0"}')
    (module_dir / "app.py").write_text("""
from fastapi import APIRouter
router = APIRouter()
def register(): return router
""")
    
    # Get before state
    before_report = await orchestrator.run_diagnostic(test_module)
    before_errors = len(before_report.get("build_errors", []))
    
    # Fix the error
    (module_dir / "index.tsx").write_text("""
import React from 'react';
const TestComponent = () => {
    return <div>Test</div>;
};
export default TestComponent;
""")
    
    # Get after state
    after_report = await orchestrator.run_diagnostic(test_module)
    after_errors = len(after_report.get("build_errors", []))
    
    # Verify before/after tracking
    assert before_errors > 0, "Should have errors before fix"
    assert after_errors == 0, "Should have no errors after fix"
    print(f"✓ Task 8 PASSED: Before/after verification works ({before_errors} errors -> {after_errors} errors)")
    
    # Cleanup
    import shutil
    shutil.rmtree(module_dir)
    
    return True

async def main():
    print("Testing Phase 4 pipeline fixes...\n")
    
    try:
        await test_preflight_esbuild()
        await test_blocking_python_syntax()
        await test_blocking_llm_calls()
        await test_before_after_verification()
        print("\n[PASS] All tests PASSED")
        return 0
    except AssertionError as e:
        print(f"\n[FAIL] Test FAILED: {e}")
        return 1
    except Exception as e:
        print(f"\n[ERROR] Test ERROR: {e}")
        import traceback
        traceback.print_exc()
        return 1

if __name__ == "__main__":
    exit_code = asyncio.run(main())
    sys.exit(exit_code)
