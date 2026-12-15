"""Comprehensive test for Path import collision fix.

This test proves that the build pipeline correctly handles the Path name collision
between pathlib.Path and fastapi.Path, ensuring Path(__file__) resolves to pathlib.Path.
"""
import sys
import tempfile
import shutil
import re
from pathlib import Path

# Test Case 1: app.py with Path(__file__) and fastapi.Path in import
test_app_1 = '''import os
from fastapi import APIRouter, Path, Query

router = APIRouter()

@router.get("/test")
async def test_endpoint():
    return {"status": "ok"}

def register():
    module_dir = Path(__file__).parent
    return router
'''

# Test Case 2: app.py with Path(__file__) but no fastapi.Path
test_app_2 = '''import os
from fastapi import APIRouter, Query

router = APIRouter()

@router.get("/test")
async def test_endpoint(q: str = Query(None)):
    return {"status": "ok", "q": q}

def register():
    module_dir = Path(__file__).parent
    return router
'''

# Test Case 3: app.py with both pathlib usage AND fastapi.Path param
# In this case both pathlib.Path and fastapi.Path are needed.
# POST-ASSEMBLY must NOT strip fastapi.Path when it's used as a route param.
# PRE-GATE handles the alias: imports pathlib.Path as _PathlibPath for filesystem use.
test_app_3 = '''import os
from fastapi import APIRouter, Path, Query

router = APIRouter()

@router.get("/test/{item_id}")
async def test_endpoint(item_id: int = Path(..., title="The ID of the item")):
    return {"status": "ok", "id": item_id}

def register():
    module_dir = Path(__file__).parent
    return router
'''

def simulate_post_assembly(app_content):
    """Simulate the POST-ASSEMBLY logic from llm_router.py lines 7738-7778"""
    _pa_app = app_content
    _pa_changed = False
    
    # FIXED: Check for pathlib usage and fastapi Path param usage BEFORE rewriting imports
    _pa_has_pathlib = bool(re.search(r'^from pathlib import Path', _pa_app, re.MULTILINE))
    _pa_pathlib_usage = bool(re.search(r'\bPath\(\s*__file__', _pa_app))
    _pa_fastapi_path_param = bool(re.search(r'=\s*Path\(\s*(?!__file__)', _pa_app))
    
    _FA_KNOWN_SYMS = {"APIRouter", "Body", "HTTPException", "Query",
                      "Header", "Depends", "Request", "Response", "BackgroundTasks",
                      "status", "Form", "File", "UploadFile"}
    _FA_PATH_CONFLICT = "Path"
    _TY_KNOWN_SYMS = {"Dict", "Any", "List", "Optional", "Union", "Tuple",
                      "Set", "Type", "Callable"}
    _fa_used_s = {s for s in _FA_KNOWN_SYMS if re.search(rf'\b{s}\b', _pa_app)}
    _ty_used_s = {s for s in _TY_KNOWN_SYMS if re.search(rf'\b{s}\b', _pa_app)}
    
    if _fa_used_s:
        _fa_imp_m = re.search(r'^from fastapi import ([^\n]+)$', _pa_app, re.MULTILINE)
        if _fa_imp_m:
            # FIXED: Filter out Path from _fa_have and _fa_miss, but preserve it if needed
            _fa_have = {s.strip() for s in _fa_imp_m.group(1).split(',') if s.strip() and s.strip() != 'Path'}
            _fa_miss = _fa_used_s - _fa_have - {'Path'}
            # Preserve Path in the import if it's used as a fastapi route param
            _fa_preserve_path = _pa_fastapi_path_param and 'Path' in _fa_imp_m.group(1)
            _fa_new_syms = _fa_have | _fa_miss | ({'Path'} if _fa_preserve_path else set())
            if _fa_miss or (_fa_preserve_path and 'Path' not in _fa_have):
                _fa_new_ln = f"from fastapi import {', '.join(sorted(_fa_new_syms))}"
                _pa_app = _pa_app[:_fa_imp_m.start()] + _fa_new_ln + _pa_app[_fa_imp_m.end():]
                _pa_changed = True
                if _fa_miss:
                    print(f"  POST-ASSEMBLY: Expanded fastapi import — added: {', '.join(sorted(_fa_miss))}.")
        else:
            _pa_new_syms = _fa_used_s | ({'Path'} if _pa_fastapi_path_param else set())
            _pa_app = f"from fastapi import {', '.join(sorted(_pa_new_syms))}\n" + _pa_app
            _pa_changed = True
            print(f"  POST-ASSEMBLY: Injected `from fastapi import {', '.join(sorted(_pa_new_syms))}` into app.py.")
    
    # Only add pathlib.Path if there's no fastapi.Path route param usage
    # If both are used, let PRE-GATE handle the aliasing
    if _pa_pathlib_usage and not _pa_has_pathlib and not _pa_fastapi_path_param:
        if re.search(r'^from pathlib import', _pa_app, re.MULTILINE):
            _pa_app = re.sub(r'^from pathlib import ([^\n]+)$', 
                           lambda m: f"from pathlib import Path, {m.group(1)}" if 'Path' not in m.group(1) else m.group(0), 
                           _pa_app, flags=re.MULTILINE)
        else:
            _pa_app = "from pathlib import Path\n" + _pa_app
        _pa_changed = True
        print("  POST-ASSEMBLY: Ensured pathlib.Path is imported.")
    
    if re.search(r'^from fastapi import [^\n]*\bPath\b', _pa_app, re.MULTILINE):
        # FIXED: Only strip Path if it's NOT used as a fastapi route param
        if not _pa_fastapi_path_param:
            _pa_app = re.sub(r'from fastapi import ([^\n]+)', 
                            lambda m: 'from fastapi import ' + ', '.join(s.strip() for s in m.group(1).split(',') if s.strip() != 'Path'), 
                            _pa_app, flags=re.MULTILINE)
            _pa_app = re.sub(r'from fastapi import ,\s*', 'from fastapi import ', _pa_app)
            _pa_app = re.sub(r'from fastapi import\s*$', '', _pa_app, flags=re.MULTILINE)
            _pa_changed = True
            print("  POST-ASSEMBLY: Removed Path from fastapi import (conflicts with pathlib.Path).")
    
    if _ty_used_s:
        _ty_imp_m = re.search(r'^from typing import ([^\n]+)$', _pa_app, re.MULTILINE)
        if _ty_imp_m:
            _ty_have = {s.strip() for s in _ty_imp_m.group(1).split(',')}
            _ty_miss = _ty_used_s - _ty_have
            if _ty_miss:
                _ty_new_ln = f"from typing import {', '.join(sorted(_ty_have | _ty_miss))}"
                _pa_app = _pa_app[:_ty_imp_m.start()] + _ty_new_ln + _pa_app[_ty_imp_m.end():]
                _pa_changed = True
                print(f"  POST-ASSEMBLY: Expanded typing import — added: {', '.join(sorted(_ty_miss))}.")
        else:
            _pa_app = f"from typing import {', '.join(sorted(_ty_used_s))}\n" + _pa_app
            _pa_changed = True
            print(f"  POST-ASSEMBLY: Injected `from typing import {', '.join(sorted(_ty_used_s))}` into app.py.")
    
    return _pa_app, _pa_changed

def simulate_pre_gate_fix(app_content):
    """Simulate the PRE-GATE AUTO-FIX logic from llm_router.py lines 9605-9644"""
    _pg_pl_app = app_content
    _pg_pl_changed = False
    
    if re.search(r'\bPath\(\s*__file__', _pg_pl_app):
        _pg_pl_has_pathlib = bool(re.search(r'^\s*from\s+pathlib\s+import\s+[^\n]*\bPath\b', _pg_pl_app, re.MULTILINE))
        _pg_pl_fa_re = re.compile(r'^(?P<head>from\s+fastapi\s+import\s+)(?P<names>.+)$', re.MULTILINE)
        _pg_pl_m = _pg_pl_fa_re.search(_pg_pl_app)
        _pg_pl_fa_has_path = bool(_pg_pl_m and re.search(r'(^|,)\s*Path\s*(,|$)', _pg_pl_m.group("names")))
        _pg_pl_param_use = bool(re.search(r'=\s*Path\(\s*(?!__file__)', _pg_pl_app))
        
        if not _pg_pl_has_pathlib and (_pg_pl_fa_has_path or re.search(r'\bPath\(', _pg_pl_app)):
            # When both pathlib and fastapi Path are used, alias fastapi Path to avoid collision
            if _pg_pl_m and _pg_pl_fa_has_path and _pg_pl_param_use:
                # Replace "Path" with "Path as FastAPIPath" in fastapi import
                _pg_pl_names = [n.strip() for n in _pg_pl_m.group("names").split(",")]
                _pg_pl_names = [n if n != "Path" else "Path as FastAPIPath" for n in _pg_pl_names if n]
                _pg_pl_new_line = _pg_pl_m.group("head") + ", ".join(_pg_pl_names)
                _pg_pl_app = _pg_pl_app[:_pg_pl_m.start()] + _pg_pl_new_line + _pg_pl_app[_pg_pl_m.end():]
                # Replace all `= Path(` (fastapi param usage) with `= FastAPIPath(`
                _pg_pl_app = re.sub(r'=\s*Path\(\s*(?!__file__)', lambda m: m.group(0).replace('Path(', 'FastAPIPath('), _pg_pl_app)
                _pg_pl_changed = True
                _pg_pl_m = _pg_pl_fa_re.search(_pg_pl_app)  # re-locate after edit
            # Strip Path from the fastapi import when it's safe (no fastapi Path param usage).
            elif _pg_pl_m and _pg_pl_fa_has_path and not _pg_pl_param_use:
                _pg_pl_names = [n.strip() for n in _pg_pl_m.group("names").split(",")]
                _pg_pl_names = [n for n in _pg_pl_names if n and n != "Path"]
                _pg_pl_new_line = _pg_pl_m.group("head") + ", ".join(_pg_pl_names)
                _pg_pl_app = _pg_pl_app[:_pg_pl_m.start()] + _pg_pl_new_line + _pg_pl_app[_pg_pl_m.end():]
                _pg_pl_changed = True
                _pg_pl_m = _pg_pl_fa_re.search(_pg_pl_app)  # re-locate after edit
            
            # Inject pathlib import right after the fastapi import
            _pg_pl_inject = "from pathlib import Path\n"
            if _pg_pl_m:
                _pg_pl_eol = _pg_pl_app.find("\n", _pg_pl_m.end())
                _pg_pl_eol = len(_pg_pl_app) if _pg_pl_eol == -1 else _pg_pl_eol + 1
                _pg_pl_app = _pg_pl_app[:_pg_pl_eol] + _pg_pl_inject + _pg_pl_app[_pg_pl_eol:]
            else:
                _pg_pl_lines = _pg_pl_app.splitlines(keepends=True)
                _pg_pl_last = -1
                for _pg_pl_idx, _pg_pl_ln in enumerate(_pg_pl_lines):
                    if re.match(r'^(?:import|from)\s', _pg_pl_ln):
                        _pg_pl_last = _pg_pl_idx
                if _pg_pl_last >= 0:
                    _pg_pl_lines.insert(_pg_pl_last + 1, _pg_pl_inject)
                    _pg_pl_app = "".join(_pg_pl_lines)
                else:
                    _pg_pl_app = _pg_pl_inject + _pg_pl_app
            _pg_pl_changed = True
            print("  PRE-GATE: Resolved pathlib.Path/fastapi.Path name collision.")
    
    return _pg_pl_app, _pg_pl_changed

def test_import_and_register(app_content, test_name):
    """Test that the fixed app.py can be imported and register() called successfully."""
    print(f"\n{'='*70}")
    print(f"TEST: {test_name}")
    print(f"{'='*70}")
    
    print("\nBEFORE POST-ASSEMBLY:")
    print(app_content)
    
    # Apply POST-ASSEMBLY fix
    fixed_app, changed1 = simulate_post_assembly(app_content)
    
    print("\nAFTER POST-ASSEMBLY:")
    print(fixed_app)
    
    # Apply PRE-GATE fix (should be idempotent if POST-ASSEMBLY already fixed it)
    fixed_app, changed2 = simulate_pre_gate_fix(fixed_app)
    
    if changed2:
        print("\nAFTER PRE-GATE:")
        print(fixed_app)
    
    # Write to temp directory and test import
    temp_dir = tempfile.mkdtemp()
    try:
        test_app_path = Path(temp_dir) / "app.py"
        test_app_path.write_text(fixed_app, encoding="utf-8")
        
        sys.path.insert(0, temp_dir)
        import app as test_app_module
        
        # Force reload if already imported
        import importlib
        importlib.reload(test_app_module)
        
        router = test_app_module.register()
        
        print(f"\n[OK] SUCCESS: register() called successfully")
        print(f"  Router type: {type(router).__name__}")
        print(f"  Routes count: {len(router.routes)}")
        for route in router.routes:
            print(f"    - {route.path}")
        
        # Verify Path(__file__) resolved correctly
        if "Path(__file__)" in fixed_app:
            # Check that pathlib.Path is imported
            if "from pathlib import Path" in fixed_app:
                print("  [OK] pathlib.Path is imported")
            else:
                print("  [WARN] pathlib.Path is NOT imported!")
                return False
            
            # Check that fastapi.Path is NOT imported (unless aliased)
            if re.search(r'^from fastapi import [^\n]*\bPath\b(?!.*as)', fixed_app, re.MULTILINE):
                print("  [WARN] fastapi.Path is still imported without alias!")
                return False
            else:
                print("  [OK] fastapi.Path is NOT imported (or properly aliased)")
        
        return True
        
    except Exception as e:
        print(f"\n[FAIL] FAILED: {e}")
        import traceback
        traceback.print_exc()
        return False
    finally:
        # Cleanup
        if temp_dir in sys.path:
            sys.path.remove(temp_dir)
        if 'app' in sys.modules:
            del sys.modules['app']
        shutil.rmtree(temp_dir)

# Run all test cases
print("\n" + "="*70)
print("PATH IMPORT COLLISION FIX - COMPREHENSIVE TEST")
print("="*70)

results = []
results.append(("Test 1: Path(__file__) with fastapi.Path in import", 
                test_import_and_register(test_app_1, "Path(__file__) with fastapi.Path in import")))
results.append(("Test 2: Path(__file__) without fastapi.Path", 
                test_import_and_register(test_app_2, "Path(__file__) without fastapi.Path")))
results.append(("Test 3: Both pathlib and fastapi.Path usage", 
                test_import_and_register(test_app_3, "Both pathlib and fastapi.Path usage")))

print("\n" + "="*70)
print("TEST SUMMARY")
print("="*70)
for test_name, result in results:
    status = "✓ PASS" if result else "✗ FAIL"
    print(f"{status}: {test_name}")

all_passed = all(result for _, result in results)
print("\n" + "="*70)
if all_passed:
    print("✓ ALL TESTS PASSED")
    print("="*70)
    sys.exit(0)
else:
    print("✗ SOME TESTS FAILED")
    print("="*70)
    sys.exit(1)
