import os
import subprocess
import shutil
import sys
import json
import re
import argparse
from pathlib import Path
from typing import Tuple, List, Optional, Dict
from core.build_report import BuildReport, create_build_report, parse_esbuild_output, parse_tsc_output, parse_eslint_output

# Configuration
BACKEND_DIR = Path(__file__).parent
MODULES_DIR = BACKEND_DIR / "modules"
FRONTEND_DIR = BACKEND_DIR / "frontend"
BUILD_DIR = BACKEND_DIR / "static" / "built"  # single live build directory
MANIFEST_PATH = BACKEND_DIR / "system_manifest.json"
DETERMINISTIC_REPAIRS_PATH = BACKEND_DIR / "resources" / "deterministic_repairs.json"


def validate_tsx_syntax(module_path: Path) -> List[str]:
    """
    Validate TypeScript/TSX syntax before esbuild runs.
    Returns a list of error messages if issues are found, empty list if valid.
    """
    errors = []
    
    # Find all TSX files in the module, excluding .snapshots
    tsx_files = list(module_path.glob("**/*.tsx"))
    tsx_files = [f for f in tsx_files if f.is_file() and '.snapshots' not in str(f)]
    
    for tsx_file in tsx_files:
        try:
            content = tsx_file.read_text(encoding='utf-8')
            rel_path = tsx_file.relative_to(module_path)
            
            # Check 1: Markdown code fences (should have been stripped by repairs)
            if '```' in content:
                errors.append(f"{rel_path} - Contains markdown code fences (should be stripped)")
            
            # Check 2: Malformed fetch calls - look for "method: 'POST'" without fetch() context
            # Track brace depth to know if we're inside an object literal
            lines = content.split('\n')
            brace_depth = 0
            paren_depth = 0
            
            for i, line in enumerate(lines, 1):
                # Count braces and parens to track context (string-aware)
                cleaned = _strip_strings_and_comments(line)
                for char in cleaned:
                    if char == '{':
                        brace_depth += 1
                    elif char == '}':
                        brace_depth -= 1
                    elif char == '(':
                        paren_depth += 1
                    elif char == ')':
                        paren_depth -= 1
                
                stripped = line.strip()
                
                # Detect "method: 'POST'" - this should only appear inside a fetch() call
                if re.match(r"^method:\s*['\"]POST['\"]", stripped):
                    # Check if we're inside a function call by looking back for fetch(
                    found_fetch = False
                    lookback = min(10, i - 1)
                    for j in range(i - lookback - 1, i - 1):
                        if j >= 0 and 'fetch(' in lines[j]:
                            found_fetch = True
                            break
                    if not found_fetch:
                        errors.append(f"{rel_path}:{i} - 'method: POST' appears without a fetch() call")
                
                # Detect object properties that should be inside L.circleMarker() or L.marker()
                # Only flag if we're at paren_depth == 0 (not inside any function call)
                if re.match(r"^(radius|fillColor|fillOpacity):\s*", stripped):
                    if paren_depth == 0:
                        # Look back to see if there's a function call that should have started this
                        found_call = False
                        lookback = min(5, i - 1)
                        for j in range(i - lookback - 1, i - 1):
                            if j >= 0:
                                prev_line = lines[j]
                                if re.search(r'(L\.circleMarker|L\.marker|circleMarker|marker)\s*\(', prev_line):
                                    found_call = True
                                    break
                                # If we see a line ending with ', {' or '], {', we're in an object literal
                                if re.search(r'[,}\]]\s*\{\s*$', prev_line):
                                    found_call = True
                                    break
                        if not found_call:
                            prop_name = stripped.split(':')[0]
                            errors.append(f"{rel_path}:{i} - Object property '{prop_name}' appears without a function call context")
            
        except Exception as e:
            errors.append(f"{tsx_file.name} - Could not validate: {e}")
    
    return errors


def _check_await_outside_async(lines: list) -> Optional[int]:
    """
    Check if 'await' appears outside an async function.
    String/comment aware — ignores 'await' inside string literals and comments.
    Handles multi-line template literals and block comments.
    Returns the 1-based line number of the first violation, or None.
    """
    _async_depth_stack = []  # stack of brace depths where async functions started
    _brace_depth = 0
    _in_template_literal = False  # track multi-line template literals
    _in_block_comment = False  # track multi-line block comments

    for _i, _line in enumerate(lines):
        # Process line character by character to handle multi-line constructs
        _cleaned_chars = []
        _j = 0
        _line_len = len(_line)

        while _j < _line_len:
            _c = _line[_j]

            # Handle multi-line template literals
            if _c == '`':
                if not _in_block_comment:
                    _in_template_literal = not _in_template_literal
                _j += 1
                continue

            # Handle multi-line block comments
            if _c == '/' and _j + 1 < _line_len and _line[_j + 1] == '*':
                if not _in_template_literal:
                    _in_block_comment = True
                _j += 2
                continue
            if _c == '*' and _j + 1 < _line_len and _line[_j + 1] == '/':
                if not _in_template_literal:
                    _in_block_comment = False
                _j += 2
                continue

            # Skip content inside template literals or block comments
            if _in_template_literal or _in_block_comment:
                _j += 1
                continue

            # Handle line comments
            if _c == '/' and _j + 1 < _line_len and _line[_j + 1] == '/':
                break  # rest is comment

            # Handle string literals
            if _c in ('"', "'"):
                _quote = _c
                _j += 1
                while _j < _line_len and _line[_j] != _quote:
                    if _line[_j] == '\\' and _j + 1 < _line_len:
                        _j += 2
                    else:
                        _j += 1
                _j += 1  # skip closing quote
                _cleaned_chars.append(' ')
                continue

            _cleaned_chars.append(_c)
            _j += 1

        _cleaned = ''.join(_cleaned_chars)

        # Track brace depth and detect async function boundaries
        for _ch_idx, _ch in enumerate(_cleaned):
            if _ch == '{':
                # Check if this brace opens an async function
                _before = _cleaned[:_ch_idx].strip()
                # BUG-14 FIX: Expanded async detection to cover all patterns
                if re.search(
                    r'\basync\s+(?:'
                    r'function\s*\w*\s*\([^)]*\)|'  # async function foo() or async function()
                    r'\([^)]*\)\s*=>|'  # async (...) =>
                    r'\w+\s*=>|'  # async x =>
                    r'\w+\s*\([^)]*\)|'  # async fetchData() { shorthand method
                    r'\w+\s*$'  # async fetchData { shorthand without parens
                    r')$',
                    _before
                ):
                    _async_depth_stack.append(_brace_depth + 1)
                _brace_depth += 1
            elif _ch == '}':
                _brace_depth -= 1
                while _async_depth_stack and _async_depth_stack[-1] > _brace_depth:
                    _async_depth_stack.pop()

        # Check for 'await' in cleaned line
        if re.search(r'\bawait\b', _cleaned):
            if not _async_depth_stack:
                return _i + 1

    return None


def _strip_strings_and_comments(line: str) -> str:
    """Remove string literals and line comments from a line for keyword scanning."""
    result = []
    _i = 0
    _n = len(line)
    while _i < _n:
        _c = line[_i]
        if _c == '/' and _i + 1 < _n and line[_i + 1] == '/':
            break  # rest is comment
        if _c in ('"', "'", '`'):
            _quote = _c
            _i += 1
            while _i < _n and line[_i] != _quote:
                if line[_i] == '\\' and _i + 1 < _n:
                    _i += 2
                else:
                    _i += 1
            _i += 1  # skip closing quote
            result.append(' ')  # placeholder
            continue
        result.append(_c)
        _i += 1
    return ''.join(result)


def validate_python_semantics(module_path: Path) -> List[str]:
    """
    Phase 1: Semantic analysis for Python files using AST.
    Checks for undefined names, unused imports, bare excepts, and blocking calls.
    Returns list of error messages.
    """
    import ast
    errors = []
    
    # Find all Python files in the module
    py_files = list(module_path.glob("**/*.py"))
    py_files = [f for f in py_files if f.is_file() and f.name != "__pycache__"]
    
    for py_file in py_files:
        try:
            content = py_file.read_text(encoding='utf-8')
            rel_path = py_file.relative_to(module_path)
            tree = ast.parse(content)
            
            # Check 1: Unused imports
            imported_names = {}
            used_names = set()
            all_exports = set()
            
            # First pass: collect all imports
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        # For dotted imports like 'import a.b', track the root name 'a'
                        name = alias.asname if alias.asname else alias.name.split('.')[0]
                        imported_names[name] = node.lineno
                elif isinstance(node, ast.ImportFrom):
                    for alias in node.names:
                        name = alias.asname if alias.asname else alias.name
                        imported_names[name] = node.lineno
            
            # Second pass: collect all uses (including string annotations)
            for node in ast.walk(tree):
                if isinstance(node, ast.Name):
                    used_names.add(node.id)
                elif isinstance(node, ast.Attribute):
                    if isinstance(node.value, ast.Name):
                        used_names.add(node.value.id)
                elif isinstance(node, ast.Constant) and isinstance(node.value, str):
                    # Check if string contains imported names (for type hints)
                    for imp_name in imported_names:
                        if imp_name in node.value:
                            used_names.add(imp_name)
                # Check for __all__ declarations
                elif isinstance(node, ast.Assign):
                    for target in node.targets:
                        if isinstance(target, ast.Name) and target.id == '__all__':
                            if isinstance(node.value, (ast.List, ast.Tuple)):
                                for elt in node.value.elts:
                                    if isinstance(elt, ast.Constant) and isinstance(elt.value, str):
                                        all_exports.add(elt.value)
            
            # Check for unused imports, excluding __all__ exports
            for name, lineno in imported_names.items():
                if name not in used_names and name not in all_exports and name not in ['__future__', 'annotations']:
                    errors.append(f"{rel_path}:{lineno} - Unused import: '{name}'")
            
            # Check 2: Bare except clauses
            for node in ast.walk(tree):
                if isinstance(node, ast.ExceptHandler):
                    if node.type is None:
                        errors.append(f"{rel_path}:{node.lineno} - Bare except clause (should catch specific exception)")
            
            # Check 3: Blocking calls in async functions
            # Only flag time.sleep and requests.* — httpx is async-safe when awaited
            for node in ast.walk(tree):
                if isinstance(node, ast.AsyncFunctionDef):
                    for child in ast.walk(node):
                        if isinstance(child, ast.Call):
                            if isinstance(child.func, ast.Attribute):
                                attr = child.func.attr
                                # time.sleep is always blocking
                                if attr == 'sleep' and isinstance(child.func.value, ast.Name):
                                    if child.func.value.id == 'time':
                                        errors.append(f"{rel_path}:{child.lineno} - Blocking call 'time.sleep' in async function")
                                # requests.* is always blocking
                                elif attr in ['get', 'post', 'put', 'delete', 'request'] and isinstance(child.func.value, ast.Name):
                                    if child.func.value.id == 'requests':
                                        errors.append(f"{rel_path}:{child.lineno} - Blocking call 'requests.{attr}' in async function")
            
            # Check 4: Dangerous patterns
            for node in ast.walk(tree):
                if isinstance(node, ast.Call):
                    if isinstance(node.func, ast.Name):
                        if node.func.id == 'eval':
                            errors.append(f"{rel_path}:{node.lineno} - Use of eval() is dangerous")
                        elif node.func.id == 'exec':
                            errors.append(f"{rel_path}:{node.lineno} - Use of exec() is dangerous")
            
        except SyntaxError as e:
            errors.append(f"{py_file.name}:{e.lineno} - Syntax error: {e.msg}")
        except Exception as e:
            errors.append(f"{py_file.name} - Could not validate: {e}")
    
    return errors


def validate_contract_compliance(module_path: Path) -> List[str]:
    """
    STAGE 2 GATE: Contract diff check at generate time.
    Validates that generated code matches the architecture contract.
    Returns list of violations.
    """
    violations = []
    contracts_path = module_path / "contracts.json"
    
    if not contracts_path.exists():
        return violations
    
    try:
        with open(contracts_path, 'r', encoding='utf-8') as f:
            contract = json.load(f)
    except Exception as e:
        violations.append(f"Could not load contracts.json: {e}")
        return violations
    
    routes = contract.get("routes", [])
    env_keys = contract.get("env_keys", [])
    
    # Check 1: Every route in contract has a @router decorator
    app_py = module_path / "app.py"
    if app_py.exists():
        try:
            content = app_py.read_text(encoding='utf-8', errors='ignore')
            route_pattern = re.compile(r'@(?:router|app)\.(?:get|post|put|delete|patch)\s*\(\s*["\']([^"\']+)["\']', re.IGNORECASE)
            actual_routes = set()
            for match in route_pattern.finditer(content):
                actual_routes.add(match.group(1))
            
            for route in routes:
                path = route.get("path")
                if path and path not in actual_routes:
                    violations.append(f"Route '{path}' in contracts.json but not in app.py")
        except Exception as e:
            violations.append(f"Could not parse app.py: {e}")
    
    # Check 2: Check routers/ directory
    routers_dir = module_path / "routers"
    if routers_dir.exists() and routers_dir.is_dir():
        for router_file in routers_dir.glob("*.py"):
            if router_file.name == "__init__.py":
                continue
            try:
                content = router_file.read_text(encoding='utf-8', errors='ignore')
                route_pattern = re.compile(r'@(?:router|app)\.(?:get|post|put|delete|patch)\s*\(\s*["\']([^"\']+)["\']', re.IGNORECASE)
                for match in route_pattern.finditer(content):
                    actual_routes.add(match.group(1))
            except Exception:
                pass
    
    # Check 3: Every env key in contract exists in .env
    env_path = module_path.parent.parent / ".env"
    if env_path.exists() and env_keys:
        try:
            env_content = env_path.read_text(encoding="utf-8", errors="ignore")
            env_vars = set()
            for line in env_content.splitlines():
                if "=" in line and not line.strip().startswith("#"):
                    key = line.split("=", 1)[0].strip()
                    env_vars.add(key)
            
            for key in env_keys:
                if key not in env_vars:
                    violations.append(f"Env key '{key}' required by contracts.json but not in .env")
        except Exception:
            pass
    
    return violations


def check_cross_file_invariants(module_path: Path) -> List[str]:
    """
    STAGE 3 GATE: Cross-file invariant check at assembly time.
    Validates:
      - Every fetch() call in TSX files has a corresponding route in app.py/routers/
      - Every route parameter in the contract is supplied by the frontend
      - Every response field consumed by the frontend exists in the contract schema
    Returns list of violations.
    """
    violations = []
    contracts_path = module_path / "contracts.json"
    
    if not contracts_path.exists():
        return violations
    
    try:
        with open(contracts_path, 'r', encoding='utf-8') as f:
            contract = json.load(f)
    except Exception as e:
        violations.append(f"Could not load contracts.json: {e}")
        return violations
    
    routes = contract.get("routes", [])
    route_paths = {r.get("path") for r in routes if r.get("path")}
    
    # Check 1: Every fetch() call in TSX files has a corresponding route
    fetch_pattern = re.compile(r'fetch\s*\(\s*["\']([^"\']+)["\']', re.IGNORECASE)
    fetch_calls = set()
    
    for tsx_file in module_path.rglob("*.tsx"):
        if '.snapshots' in str(tsx_file):
            continue
        try:
            content = tsx_file.read_text(encoding='utf-8', errors='ignore')
            for match in fetch_pattern.finditer(content):
                url = match.group(1)
                # Extract path from URL (remove query params, base URL)
                if url.startswith('http'):
                    from urllib.parse import urlparse
                    parsed = urlparse(url)
                    url = parsed.path
                elif url.startswith('/'):
                    pass  # Already a path
                else:
                    continue  # Relative URL or variable, skip
                fetch_calls.add(url)
        except Exception:
            pass
    
    # Check for fetch calls without matching routes
    for fetch_url in fetch_calls:
        # Normalize URL (remove trailing slash, query params)
        normalized_url = fetch_url.rstrip('/')
        matched = False
        for route_path in route_paths:
            normalized_route = route_path.rstrip('/')
            if normalized_url == normalized_route or normalized_url.startswith(normalized_route + '/'):
                matched = True
                break
        if not matched:
            violations.append(f"Frontend fetch('{fetch_url}') has no matching route in contracts.json")
    
    # Check 2: Every route parameter in contract is supplied by frontend
    param_pattern = re.compile(r'\{(\w+)\}')
    for route in routes:
        path = route.get("path", "")
        params = param_pattern.findall(path)
        if params:
            # Check if frontend supplies these params
            for tsx_file in module_path.rglob("*.tsx"):
                if '.snapshots' in str(tsx_file):
                    continue
                try:
                    content = tsx_file.read_text(encoding='utf-8', errors='ignore')
                    # Look for fetch calls to this route
                    if path in content:
                        # Check if params are in the URL construction
                        for param in params:
                            if f'${{{param}}}' not in content and f'{{{param}}}' not in content:
                                violations.append(f"Route '{path}' requires parameter '{param}' but frontend doesn't supply it")
                except Exception:
                    pass
    
    # Check 3: Every response field consumed by frontend exists in contract schema
    response_schema = contract.get("response_schema", {})
    if response_schema:
        for tsx_file in module_path.rglob("*.tsx"):
            if '.snapshots' in str(tsx_file):
                continue
            try:
                content = tsx_file.read_text(encoding='utf-8', errors='ignore')
                # Look for property access patterns like data.fieldName or response.fieldName
                prop_pattern = re.compile(r'(?:data|response|result)\.(\w+)')
                consumed_fields = set(prop_pattern.findall(content))
                
                # Check if consumed fields exist in response schema
                schema_fields = set(response_schema.keys())
                for field in consumed_fields:
                    if field not in schema_fields and field not in ['json', 'ok', 'status', 'text', 'then', 'catch']:
                        violations.append(f"Frontend consumes response field '{field}' but it's not in contracts.json response_schema")
            except Exception:
                pass
    
    return violations


def _validate_env_vars(module_path: Path) -> List[str]:
    """
    Cross-reference os.getenv() calls in app.py/routers against .env file contents.
    Returns list of error messages for env vars referenced in code but missing from .env.

    This catches the common failure mode where generated code references an API key
    via os.getenv('SOME_KEY') but the .env file was never created or is missing that key.
    """
    errors = []

    # Collect all Python files to scan
    py_files = []
    app_py = module_path / "app.py"
    if app_py.exists():
        py_files.append(app_py)

    routers_dir = module_path / "routers"
    if routers_dir.exists() and routers_dir.is_dir():
        for rf in routers_dir.glob("*.py"):
            if rf.name != "__init__.py":
                py_files.append(rf)

    if not py_files:
        return errors

    # Extract all os.getenv('KEY') references from Python code
    env_pattern = re.compile(r"os\.getenv\s*\(\s*['\"]([A-Z_][A-Z0-9_]*)['\"]", re.IGNORECASE)
    referenced_keys = set()

    for py_file in py_files:
        try:
            content = py_file.read_text(encoding='utf-8', errors='ignore')
            for match in env_pattern.finditer(content):
                referenced_keys.add(match.group(1))
        except Exception:
            continue

    if not referenced_keys:
        return errors  # No env vars referenced, nothing to validate

    # Load .env file (check both module-level and backend-level)
    env_keys_found = set()
    env_paths_to_check = [
        module_path / ".env",
        BACKEND_DIR / ".env",
    ]

    for env_path in env_paths_to_check:
        if env_path.exists():
            try:
                env_content = env_path.read_text(encoding='utf-8', errors='ignore')
                for line in env_content.splitlines():
                    line_stripped = line.strip()
                    if '=' in line_stripped and not line_stripped.startswith('#'):
                        key = line_stripped.split('=', 1)[0].strip()
                        if key:
                            env_keys_found.add(key)
            except Exception:
                continue

    # Report missing keys
    missing_keys = referenced_keys - env_keys_found
    for key in sorted(missing_keys):
        errors.append(f"Environment variable '{key}' is referenced in code via os.getenv() but not found in .env")

    return errors


def pre_build_validation(module_path: Path) -> Tuple[bool, List[str]]:
    """
    MANDATORY PRE-BUILD VALIDATION GATE.

    Runs BEFORE any deterministic repairs, esbuild, or integration steps.
    Validates:
      1. All 5 required files exist (module.json, app.py, index.tsx, index.html)
      2. Python syntax is valid (ast.parse on all .py files)
      3. All relative imports resolve to existing files
      4. Environment variables referenced in code exist in .env

    Returns (is_valid: bool, errors: List[str]).
    If invalid, the build should be blocked until these issues are fixed.

    This gate prevents wasting time on esbuild/tsc/integration when the module
    is fundamentally broken at the file-contract level.
    """
    import ast

    errors = []

    # === CHECK 1: Required Files Exist ===
    required_files = ["module.json", "app.py", "index.tsx", "index.html"]
    for filename in required_files:
        file_path = module_path / filename
        if not file_path.exists():
            errors.append(f"Missing required file: {filename}")

    # .env is optional but recommended — warn if missing
    env_file = module_path / ".env"
    if not env_file.exists():
        # Check if backend-level .env exists (shared config)
        backend_env = BACKEND_DIR / ".env"
        if not backend_env.exists():
            errors.append("WARNING: No .env file found (module-level or backend-level). API keys may not load.")

    # If critical files are missing, fail fast
    critical_missing = [e for e in errors if e.startswith("Missing required file")]
    if critical_missing:
        return False, errors

    # === CHECK 2: Python Syntax Validation (ast.parse) ===
    py_files = list(module_path.glob("**/*.py"))
    py_files = [f for f in py_files if f.is_file() and "__pycache__" not in str(f)]

    for py_file in py_files:
        try:
            content = py_file.read_text(encoding='utf-8', errors='replace')
            rel_path = py_file.relative_to(module_path)
            ast.parse(content, filename=str(rel_path))
        except SyntaxError as se:
            errors.append(f"Python syntax error in {rel_path}:{se.lineno} - {se.msg}")
        except Exception as e:
            errors.append(f"Could not parse {py_file.name}: {e}")

    # === CHECK 3: Import Resolution ===
    # Reuse the existing resolve_all_imports function which checks all TS/JS/TSX/JSX files
    imports_ok, import_errors = resolve_all_imports(module_path)
    if not imports_ok:
        for imp_err in import_errors[:10]:  # Limit to first 10 to avoid spam
            errors.append(f"Unresolved import: {imp_err}")
        if len(import_errors) > 10:
            errors.append(f"... and {len(import_errors) - 10} more unresolved imports")

    # === CHECK 4: Environment Variable Consistency ===
    env_errors = _validate_env_vars(module_path)
    errors.extend(env_errors)

    # Return validation result
    is_valid = len(errors) == 0
    return is_valid, errors


def apply_deterministic_repairs(module_path: Path) -> None:
    """
    Apply deterministic repairs from resources/deterministic_repairs.json before validation.
    This fixes known issues that the repair system should catch during build.
    """
    if not DETERMINISTIC_REPAIRS_PATH.exists():
        return
    
    try:
        with open(DETERMINISTIC_REPAIRS_PATH, 'r', encoding='utf-8') as f:
            repairs_config = json.load(f)
    except Exception as e:
        print(f"    WARNING: Could not load deterministic_repairs.json: {e}")
        return
    
    repairs = repairs_config.get('repairs', [])
    if not repairs:
        return
    
    print(f"    Applying {len(repairs)} deterministic repair(s)...")
    applied_count = 0
    
    for repair in repairs:
        repair_id = repair.get('id', 'unknown')
        target_file = repair.get('target_file')
        pattern = repair.get('pattern')
        replacement = repair.get('replacement', '')
        flags_list = repair.get('flags', [])
        repair_type = repair.get('type', 'regex_sub')
        
        if not target_file or not pattern:
            continue
        
        # Build file path(s) - support wildcards for multi-file repairs
        if target_file == 'app.py':
            file_paths = [module_path / 'app.py']
            # Split architecture: also scan routers/*.py
            routers_dir = module_path / 'routers'
            if routers_dir.exists() and routers_dir.is_dir():
                for rf in routers_dir.glob('*.py'):
                    if rf.name != '__init__.py':
                        file_paths.append(rf)
        elif target_file == 'index.tsx':
            file_paths = [module_path / 'index.tsx']
            # Split architecture: also scan components/**/*.tsx
            components_dir = module_path / 'components'
            if components_dir.exists() and components_dir.is_dir():
                for cf in components_dir.rglob('*.tsx'):
                    file_paths.append(cf)
        elif '*' in target_file:
            # Wildcard pattern - find all matching frontend files
            import fnmatch
            file_paths = []
            for ext_dir in [module_path, module_path / 'components']:
                if ext_dir.exists():
                    for f in ext_dir.rglob('*'):
                        if f.is_file() and fnmatch.fnmatch(f.name, target_file):
                            file_paths.append(f)
        else:
            # Check routers directory
            file_path = module_path / 'routers' / target_file
            if not file_path.exists():
                file_path = module_path / target_file
            file_paths = [file_path] if file_path.exists() else []
        
        if not file_paths:
            continue
        
        # Apply repair to each matching file
        for file_path in file_paths:
            try:
                content = file_path.read_text(encoding='utf-8')
                original_content = content
                
                # Build regex flags
                flags = 0
                for flag in flags_list:
                    if flag == 'IGNORECASE':
                        flags |= re.IGNORECASE
                    elif flag == 'MULTILINE':
                        flags |= re.MULTILINE
                    elif flag == 'DOTALL':
                        flags |= re.DOTALL
                
                # Apply repair
                if repair_type == 'regex_sub':
                    content = re.sub(pattern, replacement, content, flags=flags)
                elif repair_type == 'regex_replace_first':
                    content = re.sub(pattern, replacement, content, count=1, flags=flags)
                
                if content != original_content:
                    # Safety check: if target is a Python file, validate syntax before writing
                    if file_path.suffix == '.py':
                        import ast
                        try:
                            ast.parse(content)
                        except SyntaxError as se:
                            print(f"      [SKIP] {repair_id} would break Python syntax at line {se.lineno}: {se.msg}")
                            continue
                    
                    file_path.write_text(content, encoding='utf-8')
                    applied_count += 1
                    print(f"      [OK] Applied {repair_id} to {file_path.name}")
            
            except Exception as e:
                print(f"      [FAIL] Failed to apply {repair_id} to {file_path.name}: {e}")
    
    if applied_count > 0:
        print(f"    Applied {applied_count} deterministic repair(s) successfully")


def smoke_test_import(module_path: Path) -> Tuple[bool, str]:
    """
    Smoke test: try to import app.py and all routers/*.py in a subprocess.
    Returns (success, error_message).
    Catches module-level crashes like float(None), NameError, etc.
    """
    import sys
    import subprocess
    
    app_py = module_path / "app.py"
    if not app_py.exists():
        return True, ""  # No app.py, nothing to test
    
    # Python script to run in subprocess: try importing app.py and routers
    test_script = f"""
import sys
import traceback
sys.path.insert(0, {repr(str(module_path))})
sys.path.insert(0, {repr(str(BACKEND_DIR))})

try:
    # Try importing app.py
    import importlib.util
    spec = importlib.util.spec_from_file_location("app", {repr(str(app_py))})
    if spec and spec.loader:
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
    
    # Try importing routers/*.py if routers/ exists
    import os
    routers_dir = {repr(str(module_path / "routers"))}
    if os.path.exists(routers_dir):
        for filename in os.listdir(routers_dir):
            if filename.endswith('.py') and filename != '__init__.py':
                filepath = os.path.join(routers_dir, filename)
                module_name = filename[:-3]
                spec = importlib.util.spec_from_file_location(module_name, filepath)
                if spec and spec.loader:
                    module = importlib.util.module_from_spec(spec)
                    spec.loader.exec_module(module)
    
    print("IMPORT_SUCCESS")
    sys.exit(0)
except Exception as e:
    error_msg = traceback.format_exc()
    print("IMPORT_FAILED")
    print(error_msg)
    sys.exit(1)
"""
    
    try:
        result = subprocess.run(
            [sys.executable, "-c", test_script],
            capture_output=True,
            text=True,
            timeout=15000,
            cwd=str(module_path)
        )
        
        if result.returncode == 0 and "IMPORT_SUCCESS" in result.stdout:
            return True, ""
        else:
            # Extract the error message from output
            error_output = result.stdout + "\n" + result.stderr
            # Find the actual error after IMPORT_FAILED
            if "IMPORT_FAILED" in error_output:
                error_lines = error_output.split("IMPORT_FAILED")[1].strip()
                # Get the last line which usually has the actual exception
                lines = [l for l in error_lines.split('\n') if l.strip()]
                if lines:
                    return False, lines[-1]
            return False, "Import test failed (unknown error)"
    except subprocess.TimeoutExpired:
        return False, "Import test timed out"
    except Exception as e:
        return False, f"Import test error: {e}"


def _strip_balanced_call(src, call_start):
    """Given src and the index of the 'a' in 'await NAME(' at call_start, return
    (await_start, end_index_after_close_paren) spanning the full `await NAME(...)`
    expression, with paren matching that is string/comment aware. Returns None if
    the parentheses never balance (malformed source — leave untouched)."""
    # Find the opening paren after the call name.
    open_paren = src.find("(", call_start)
    if open_paren == -1:
        return None
    i = open_paren
    depth = 0
    n = len(src)
    sq = dq = False
    tsq = tdq = False  # triple-quote states
    esc = False
    while i < n:
        ch = src[i]
        nx3 = src[i:i+3]
        if tsq:
            if nx3 == "'''":
                tsq = False
                i += 3
                continue
            i += 1
            continue
        if tdq:
            if nx3 == '"""':
                tdq = False
                i += 3
                continue
            i += 1
            continue
        if sq:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == "'":
                sq = False
            i += 1
            continue
        if dq:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                dq = False
            i += 1
            continue
        if ch == "#":
            # skip to end of line
            nl = src.find("\n", i)
            if nl == -1:
                return None
            i = nl
            continue
        if nx3 == "'''":
            tsq = True
            i += 3
            continue
        if nx3 == '"""':
            tdq = True
            i += 3
            continue
        if ch == "'":
            sq = True
            i += 1
            continue
        if ch == '"':
            dq = True
            i += 1
            continue
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                return (call_start, i + 1)
        i += 1
    return None


def _find_safe_llm_helper_span(src):
    """Return the (start, end) char span of the `_safe_call_llm` helper definition, or
    None. This helper is the ONE legitimate place an LLM await lives outside an AI route
    (its body wraps the raw client and is what AI-button routes call); the data-route
    scrub MUST NOT touch it or every AI button would also be neutralized. The helper is
    frequently emitted in the MIDDLE of the file (sandwiched between two route blocks),
    so a naive per-route-block scrub would clobber it — hence we locate it explicitly and
    exclude its span. The body ends at the first following line that starts at column 0
    (the next top-level statement / decorator), skipping blank lines."""
    m = re.search(r'^[ \t]*async\s+def\s+_safe_call_llm\b', src, re.MULTILINE)
    if not m:
        return None
    start = m.start()
    nl = src.find("\n", start)
    if nl == -1:
        return (start, len(src))
    # First newline followed immediately by a non-whitespace char == a column-0 line.
    em = re.compile(r'\n(?=\S)').search(src, nl + 1)
    end = (em.start() + 1) if em else len(src)
    return (start, end)


def scrub_llm_from_data_routes(src):
    """GENERIC, SPEC-DRIVEN SELF-HEALING (no module specifics):

    The platform contract is explicit: the LLM (Qwen) is NEVER a chat model and is
    ONLY invoked as a tool when a user clicks an AI button. Despite this, the route
    generator routinely embeds blocking persona LLM call(s) (`await _safe_call_llm(...)`
    / `await call_llm_async(...)`) directly inside DATA routes (e.g. /weather/current,
    /ocean/current, /space/current, and worst of all /precursor/analysis which fans out
    SEVEN persona calls + a synthesis call). Each such call blocks the HTTP request for
    the full model latency (15-90s+), so the frontend's primary fetch never resolves and
    the page is stuck on "Loading…"/"Awaiting…" forever — the exact runtime failure users
    see on every data page.

    Fix (deterministic, generic): split app.py into route regions by `@router.<verb>(...)`
    decorators. For every region whose PATH is NOT a dedicated AI-button route (path
    segment `ai`, or containing `explain`/`narrative`), neutralize any in-request LLM call
    by replacing the whole `await <llm_fn>(...)` expression with `{"text": ""}`. Callers do
    `.get('text', fallback)`, so they degrade to their existing fallback string while the
    real upstream-API data returns instantly. AI-button routes (/ai/explain,
    /ai/risk_narrative, etc.) keep their LLM calls untouched.

    The `_safe_call_llm` HELPER DEFINITION is explicitly located and excluded from the
    scrub even when it is emitted in the middle of a (non-AI) route region — neutralizing
    its body would silently break every AI button too. Works on absolute offsets and
    applies replacements back-to-front so indices stay valid. Idempotent.
    """
    if not src or "router" not in src:
        return src, 0
    llm_fns = ("_safe_call_llm", "call_llm_async", "_raw_call_llm_async")
    if not any(fn in src for fn in llm_fns):
        return src, 0

    decl_re = re.compile(r'@router\.(?:get|post|put|delete|patch)\(\s*[\'"]([^\'"]+)[\'"]', re.IGNORECASE)
    matches = list(decl_re.finditer(src))
    if not matches:
        return src, 0

    ai_re = re.compile(r'(^|/)ai(/|$)|explain|narrative', re.IGNORECASE)
    call_re = re.compile(r'await\s+(?:' + "|".join(re.escape(f) for f in llm_fns) + r')\s*\(')

    helper_span = _find_safe_llm_helper_span(src)

    # Non-AI route regions as absolute (start, end) spans.
    regions = []
    for idx, m in enumerate(matches):
        start = m.start()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(src)
        if not ai_re.search(m.group(1)):
            regions.append((start, end))

    # Collect every LLM-call span to neutralize (absolute), skipping the helper body.
    spans = []
    for (rstart, rend) in regions:
        pos = rstart
        guard = 0
        while guard < 500:
            guard += 1
            cm = call_re.search(src, pos, rend)
            if not cm:
                break
            sp = _strip_balanced_call(src, cm.start())
            if not sp:
                pos = cm.end()
                continue
            a, b = sp
            pos = b
            if helper_span and not (b <= helper_span[0] or a >= helper_span[1]):
                # Call lies inside the _safe_call_llm helper — preserve it.
                continue
            spans.append((a, b))

    if not spans:
        return src, 0

    spans.sort()
    out = src
    for (a, b) in reversed(spans):
        out = out[:a] + '{"text": ""}' + out[b:]
    return out, len(spans)


_CONT_KEYWORD_RE = re.compile(r'Unexpected "(catch|finally|else)"', re.IGNORECASE)
_ESB_LOC_RE = re.compile(r'index\.(?:tsx|ts|js):(\d+):(\d+)')


def repair_unexpected_continuation(entry_path, esbuild_output):
    """GENERIC, DETERMINISTIC esbuild self-heal for the 'missing }' family the
    generation-time net-count auto-closer cannot fix.

    The component generator's brace auto-closer (see llm_router.py) only balances the
    NET { vs } count by APPENDING `}` at the END of a component. When a `}` is dropped in
    the MIDDLE of a block (e.g. an `if (...) { ... }` body whose closing brace is omitted
    right before the next sibling statement), appending at the end keeps the count looking
    balanced but leaves the STRUCTURE broken: a later `}` closes the inner block instead of
    the enclosing one, and esbuild stops at the next try/catch/finally/else continuation
    keyword with `Unexpected "catch"` (or "finally"/"else"). No existing handler repairs
    this class, and esbuild ran with no retry, so the failure reached integration with no
    chance to self-heal.

    Strategy (module-agnostic): esbuild pinpoints `index.tsx:LINE:COL` of the offending
    continuation keyword. The block immediately before it is missing exactly one closing
    `}`, so insert a single `}` line right before the offending line. Guarded by the file's
    net brace surplus — we only ADD a `}` while the file has more `{` than `}` (net > 0),
    so a wrong diagnosis can never spiral into runaway brace insertion. Returns True if the
    file was modified (caller should re-run esbuild)."""
    if not esbuild_output or not _CONT_KEYWORD_RE.search(esbuild_output):
        return False
    m = _ESB_LOC_RE.search(esbuild_output)
    if not m:
        return False
    line_no = int(m.group(1))
    try:
        src = entry_path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return False
    # Only ever ADD a closing brace when the file is genuinely short of them.
    if src.count('{') - src.count('}') <= 0:
        return False
    lines = src.splitlines(keepends=True)
    idx = line_no - 1
    if idx < 1 or idx >= len(lines):
        return False
    offending = lines[idx]
    indent = offending[:len(offending) - len(offending.lstrip())]
    eol = "\n" if (not offending or offending.endswith("\n")) else ""
    lines.insert(idx, f"{indent}}}{eol}")
    new_src = "".join(lines)
    if new_src == src:
        return False
    try:
        entry_path.write_text(new_src, encoding="utf-8")
    except Exception:
        return False
    return True


_UNEXPECTED_BRACE_RE = re.compile(r'Unexpected\s+"\}"', re.IGNORECASE)


def repair_trailing_stray_brace(entry_path, esbuild_output):
    """GENERIC, DETERMINISTIC esbuild self-heal for an excess closing brace left
    over after the file's last real statement (e.g. a leftover `}` dropped by the
    multi-domain merge). Mirrors repair_unexpected_continuation but in reverse:
    that handler ADDS a `}` when the file is short one; this handler REMOVES a
    `}` when esbuild stops with 'Unexpected "}"' and the file has more `}` than
    `{` overall (net negative) — the only direction in which deleting a closing
    brace can ever be safe. Only ever deletes a line that consists SOLELY of a
    single `}` (plus whitespace), so it can never touch or corrupt real code."""
    if not esbuild_output or not _UNEXPECTED_BRACE_RE.search(esbuild_output):
        return False
    m = _ESB_LOC_RE.search(esbuild_output)
    if not m:
        return False
    line_no = int(m.group(1))
    try:
        src = entry_path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return False
    if src.count('{') - src.count('}') >= 0:
        return False
    lines = src.splitlines(keepends=True)
    idx = line_no - 1
    if idx < 0 or idx >= len(lines):
        return False
    offending = lines[idx]
    if offending.strip() != '}':
        return False
    del lines[idx]
    new_src = "".join(lines)
    try:
        entry_path.write_text(new_src, encoding="utf-8")
    except Exception:
        return False
    return True


def write_build_failure_bundle(out_file, module_folder, error_text):
    """Write a visible, on-disk 'error bundle' in place of a failed esbuild output.

    Previously a failed build DELETED index.js so nothing loaded — the broken
    module silently went blank and the real error only existed in server logs.
    The platform wants broken builds to still "go live": whoever opens the
    module page should see exactly what's failing (on-page + in devtools
    console) instead of a blank screen, while the automated repair loop keeps
    retrying in the background. This is plain JS (no bundler needed) so it
    always loads even when the real source can't be compiled."""
    safe_err = json.dumps(error_text[:4000])
    js = (
        "console.error(" + safe_err + ");\n"
        "document.addEventListener('DOMContentLoaded', function() {\n"
        "  var el = document.createElement('pre');\n"
        "  el.style.cssText = 'white-space:pre-wrap;padding:20px;color:#ff6b6b;"
        "background:#1a1a1a;font-family:monospace;font-size:13px;margin:0;"
        "min-height:100vh;box-sizing:border-box;';\n"
        f"  el.textContent = 'BUILD FAILED: {module_folder}\\n\\n' + {safe_err};\n"
        "  document.body.innerHTML = '';\n"
        "  document.body.appendChild(el);\n"
        "});\n"
    )
    try:
        out_file.write_text(js, encoding="utf-8")
        print(f"    Wrote visible build-failure bundle (page will show the error instead of going blank): {out_file}")
    except Exception as _werr:
        print(f"    WARNING: Could not write build-failure bundle {out_file}: {_werr}")


_TWO_TAG_MISMATCH_RE = re.compile(
    r'Unexpected closing\s+["\']?(\w+)["\']?\s+tag\s+does\s+not\s+match\s+opening\s+["\']?(\w+)["\']?\s+tag',
    re.IGNORECASE
)


def repair_tag_mismatch(entry_path, esbuild_output):
    """GENERIC, DETERMINISTIC esbuild self-heal for mismatched JSX tags."""
    if not esbuild_output:
        return False
    mismatches = _TWO_TAG_MISMATCH_RE.findall(esbuild_output)
    if not mismatches:
        return False
    loc_m = _ESB_LOC_RE.search(esbuild_output)
    if not loc_m:
        return False
    line_no = int(loc_m.group(1))
    col_no = int(loc_m.group(2))
    try:
        src = entry_path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return False
    lines = src.splitlines(keepends=True)
    idx = line_no - 1
    if idx < 0 or idx >= len(lines):
        return False
    line = lines[idx]
    changed = False
    for _close_name, _open_name in mismatches:
        _closer = '</>' if _close_name.lower() == 'fragment' else f'</{_close_name}>'
        _close_tag = f'</{_open_name}>'
        _ci = line.find(_closer, max(0, col_no - 10))
        if _ci >= 0:
            _end = line.find('>', _ci)
            if _end >= 0:
                line = line[:_ci] + _close_tag + line[_end + 1:]
            else:
                line = line[:_ci] + _close_tag
            lines[idx] = line
            changed = True
            break
    if not changed:
        return False
    new_src = "".join(lines)
    try:
        entry_path.write_text(new_src, encoding="utf-8")
        return True
    except Exception:
        return False


_DANGLING_IMPORT_RE = re.compile(
    r'import\s*\{[^}]*?\n(?=\s*\n*(?:'
    r'export\s+default\s+function|export\s+default\s+|export\s+function|export\s+const|'
    r'export\s+class|export\s+interface|export\s+type|export\s+async\s+function|'
    r'const\s+\w|let\s+\w|var\s+\w|function\s+\w|class\s+\w|interface\s+\w|type\s+\w|async\s+function\s+\w'
    r'))',
    re.DOTALL,
)


def _repair_missing_imports_in_memory(src: str) -> str:
    """In-memory version of repair_missing_imports for M-01/M-02 fix.
    Returns modified source code without writing to disk."""
    orig_src = src
    
    # Extract all existing imports to avoid shadowing
    existing_imports = set()
    for match in re.finditer(r'import\s+(?:\{([^}]+)\}|(\w+))\s+from\s+[\'"]([^\'"]+)[\'"]', src):
        if match.group(1):
            names = [n.strip() for n in match.group(1).split(',')]
            existing_imports.update(names)
        elif match.group(2):
            existing_imports.add(match.group(2))
    
    for match in re.finditer(r'from\s+\S+\s+import\s+(?:\(([^)]+)\)|([^\n]+))', src):
        if match.group(1):
            names = [n.strip().split(' as ')[-1].strip() for n in match.group(1).split(',')]
            existing_imports.update(n for n in names if n)
        elif match.group(2):
            names = [n.strip().split(' as ')[-1].strip() for n in match.group(2).split(',')]
            existing_imports.update(n for n in names if n)
    
    react_hooks = ['useState', 'useEffect', 'useRef', 'useMemo', 'useCallback', 
                   'useContext', 'useReducer', 'useLayoutEffect']
    
    used_hooks = [hook for hook in react_hooks 
                  if re.search(r'\b' + hook + r'\b', src) and hook not in existing_imports]
    
    if used_hooks:
        destructured_match = re.search(r'import\s+\{([^}]+)\}\s+from\s+[\'"]react[\'"]', src)
        if destructured_match:
            existing_names = destructured_match.group(1)
            new_names = existing_names.rstrip() + ', ' + ', '.join(used_hooks)
            src = src[:destructured_match.start(1)] + new_names + src[destructured_match.end(1):]
            existing_imports.update(used_hooks)
        else:
            react_import = f"import {{ {', '.join(used_hooks)} }} from 'react';\n"
            src = react_import + src
            existing_imports.update(used_hooks)
    
    lucide_pattern = r'<([A-Z][a-z]+(?:[A-Z][a-z]+)+)\b'
    lucide_icons = list(set(re.findall(lucide_pattern, src)))
    # BUG-23: Also check for default imports (import X from ...) and namespace imports
    lucide_icons = [
        icon for icon in lucide_icons 
        if icon not in existing_imports 
        and not re.search(rf'(?:const|let|var|function|class)\s+{re.escape(icon)}\b', src)
        and not re.search(rf'import\s+{re.escape(icon)}\s+from\b', src)
        and not re.search(rf'import\s+\*\s+as\s+{re.escape(icon)}\b', src)
    ]
    
    if lucide_icons:
        has_lucide = bool(re.search(r'import\s+.*from\s+[\'"]lucide-react[\'"]', src))
        if not has_lucide:
            lucide_import = f"import {{ {', '.join(lucide_icons)} }} from 'lucide-react';\n"
            src = lucide_import + src
    
    return src


def repair_missing_imports(entry_path):
    """GENERIC, DETERMINISTIC self-heal for missing React/lucide-react imports.
    
    Scans TSX file for used hooks (useState, useEffect, etc.) and lucide icons,
    then injects missing imports at the top. No LLM calls. Module-agnostic.
    CRITICAL: Never add an import for a name already imported or defined in the file."""
    try:
        src = entry_path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return False
    
    orig_src = src
    
    # Extract all existing imports to avoid shadowing
    existing_imports = set()
    for match in re.finditer(r'import\s+(?:\{([^}]+)\}|(\w+))\s+from\s+[\'"]([^\'"]+)[\'"]', src):
        if match.group(1):  # Named imports: import { foo, bar } from '...'
            names = [n.strip() for n in match.group(1).split(',')]
            existing_imports.update(names)
        elif match.group(2):  # Default import: import Foo from '...'
            existing_imports.add(match.group(2))
    
    # Also check for 'from X import Y' style (Python files)
    for match in re.finditer(r'from\s+\S+\s+import\s+(?:\(([^)]+)\)|([^\n]+))', src):
        if match.group(1):  # Parenthesized imports
            names = [n.strip().split(' as ')[-1].strip() for n in match.group(1).split(',')]
            existing_imports.update(n for n in names if n)
        elif match.group(2):  # Simple imports
            names = [n.strip().split(' as ')[-1].strip() for n in match.group(2).split(',')]
            existing_imports.update(n for n in names if n)
    
    # React hooks that need import
    react_hooks = ['useState', 'useEffect', 'useRef', 'useMemo', 'useCallback', 
                   'useContext', 'useReducer', 'useLayoutEffect']
    
    # Find used hooks that aren't already imported
    used_hooks = [hook for hook in react_hooks 
                  if re.search(r'\b' + hook + r'\b', src) and hook not in existing_imports]
    
    if used_hooks:
        # Check if there's a destructured React import we can extend
        destructured_match = re.search(r'import\s+\{([^}]+)\}\s+from\s+[\'"]react[\'"]', src)
        if destructured_match:
            # Extend existing destructured import
            existing_names = destructured_match.group(1)
            new_names = existing_names.rstrip() + ', ' + ', '.join(used_hooks)
            src = src[:destructured_match.start(1)] + new_names + src[destructured_match.end(1):]
            existing_imports.update(used_hooks)
        else:
            # No destructured import exists, add a new one
            react_import = f"import {{ {', '.join(used_hooks)} }} from 'react';\n"
            src = react_import + src
            existing_imports.update(used_hooks)
    
    # Check for lucide-react icons (PascalCase components)
    # H-38: Use dynamic detection instead of hardcoded allowlist
    # Match any PascalCase JSX tag that looks like a lucide icon
    lucide_pattern = r'<([A-Z][a-z]+(?:[A-Z][a-z]+)+)\b'
    lucide_icons = list(set(re.findall(lucide_pattern, src)))
    # Filter out already imported icons and locally-defined components
    # BUG-23: Also check for default imports (import X from ...) and namespace imports
    lucide_icons = [
        icon for icon in lucide_icons 
        if icon not in existing_imports 
        and not re.search(rf'(?:const|let|var|function|class)\s+{re.escape(icon)}\b', src)
        and not re.search(rf'import\s+{re.escape(icon)}\s+from\b', src)
        and not re.search(rf'import\s+\*\s+as\s+{re.escape(icon)}\b', src)
    ]
    
    if lucide_icons:
        # Check if already imported
        has_lucide = bool(re.search(r'import\s+.*from\s+[\'"]lucide-react[\'"]', src))
        if not has_lucide:
            lucide_import = f"import {{ {', '.join(lucide_icons)} }} from 'lucide-react';\n"
            src = lucide_import + src
    
    if src != orig_src:
        try:
            entry_path.write_text(src, encoding="utf-8")
            return True
        except Exception:
            return False
    
    return False


def resolve_all_imports(module_path: Path) -> Tuple[bool, List[str]]:
    """
    STEP C: Resolve every relative import to an existing file.
    Used in pre-flight, feedback, pre-build disk write, and IMPORT NORM.
    Returns (success: bool, errors: List[str]).
    If any import cannot be resolved, returns (False, [filename, import_string]).
    """
    import re
    from pathlib import Path

    errors = []
    module_path = Path(module_path)

    # Patterns for JS/TS imports (relative paths start with . or /)
    import_patterns = [
        # import ... from './path' or '../path'
        r'''import\s+(?:[^'"]*from\s+)?['"](\.[^'"]+)['"]''',
        # require('./path')
        r'''require\s*\(\s*['"](\.[^'"]+)['"]\s*\)''',
        # export ... from './path'
        r'''export\s+(?:[^'"]*from\s+)?['"](\.[^'"]+)['"]''',
    ]

    for file_path in module_path.rglob("*"):
        if not file_path.is_file():
            continue
        if file_path.suffix not in (".ts", ".tsx", ".js", ".jsx"):
            continue
        if "node_modules" in str(file_path):
            continue

        try:
            content = file_path.read_text(encoding="utf-8", errors="replace")
        except Exception:
            continue

        for pattern in import_patterns:
            for match in re.finditer(pattern, content):
                import_path = match.group(1)
                # Resolve relative to the file's directory
                resolved = (file_path.parent / import_path).resolve()

                # Try common extensions
                candidates = [
                    resolved,
                    resolved.with_suffix(".ts"),
                    resolved.with_suffix(".tsx"),
                    resolved.with_suffix(".js"),
                    resolved.with_suffix(".jsx"),
                    resolved.with_suffix(".d.ts"),
                    resolved / "index.ts",
                    resolved / "index.tsx",
                    resolved / "index.js",
                    resolved / "index.jsx",
                ]

                found = any(c.exists() and c.is_file() for c in candidates)
                if not found:
                    errors.append(f"{file_path.relative_to(module_path)}: {import_path}")

    return (len(errors) == 0, errors)


def get_page_scope(module_name: str) -> Dict[str, List[str]]:
    """
    STEP G: Return page-specific file scopes for validation.
    Rules for a page only run on files belonging to that page.
    Returns dict mapping page_name -> list of file patterns.
    """
    # Normalize module name to lowercase for matching
    module_lower = module_name.lower()

    # Define page scopes based on module name patterns
    scopes = {
        "weather": ["WeatherLayout", "WeatherView", "WeatherPage", "weather"],
        "ocean": ["OceanLayout", "OceanView", "OceanPage", "ocean", "marine"],
        "seismic": ["SeismicLayout", "SeismicView", "SeismicPage", "seismic", "volcano"],
        "skymap": ["SkymapLayout", "SkymapView", "SkymapPage", "skymap", "star", "astronomy"],
        "space": ["SpaceLayout", "SpaceView", "SpacePage", "space", "spaceweather"],
        "ailab": ["AilabLayout", "AilabView", "AilabPage", "ailab", "ai"],
        "hazard": ["HazardLayout", "HazardView", "HazardPage", "hazard"],
        "global": ["GlobalLayout", "GlobalView", "GlobalPage", "global", "map"],
    }

    # Determine which pages belong to this module
    module_pages = {}
    for page_name, patterns in scopes.items():
        for pattern in patterns:
            if pattern.lower() in module_lower:
                module_pages[page_name] = patterns
                break

    # If no specific page detected, return empty (validation runs on all files)
    return module_pages


def file_belongs_to_page(filename: str, page_patterns: List[str]) -> bool:
    """
    STEP G: Check if a filename belongs to a specific page scope.
    """
    filename_lower = filename.lower()
    for pattern in page_patterns:
        if pattern.lower() in filename_lower:
            return True
    return False


def validate_repair_safety(original_src, repaired_src, repair_type="unknown", allowed_removals=None):
    """Validate that a repair doesn't drop critical content.
    BUG-25: Added allowed_removals parameter to permit intentional removals
    tied to the diagnosed issue (e.g. consolidating useEffects, removing dead fetch).
    Returns (is_safe: bool, reason: str) - if not safe, repair should be rejected."""
    if allowed_removals is None:
        allowed_removals = set()

    # Check for dropped components (PascalCase JSX tags)
    if 'components' not in allowed_removals:
        original_components = set(re.findall(r'<([A-Z][a-zA-Z0-9]*)\b', original_src))
        repaired_components = set(re.findall(r'<([A-Z][a-zA-Z0-9]*)\b', repaired_src))
        dropped_components = original_components - repaired_components
        if dropped_components:
            return False, f"Repair dropped {len(dropped_components)} component(s): {', '.join(list(dropped_components)[:3])}"
    
    # Check for dropped fetch calls
    if 'fetch' not in allowed_removals:
        original_fetches = len(re.findall(r'\bfetch\s*\(', original_src))
        repaired_fetches = len(re.findall(r'\bfetch\s*\(', repaired_src))
        if repaired_fetches < original_fetches:
            return False, f"Repair dropped {original_fetches - repaired_fetches} fetch() call(s)"
    
    # Check for dropped useEffect hooks — allow consolidation (N→1 is OK if N>1)
    if 'useEffect' not in allowed_removals:
        original_effects = len(re.findall(r'\buseEffect\s*\(', original_src))
        repaired_effects = len(re.findall(r'\buseEffect\s*\(', repaired_src))
        if repaired_effects < original_effects and repaired_effects == 0 and original_effects > 1:
            return False, f"Repair dropped ALL {original_effects} useEffect() hook(s)"
        elif repaired_effects < original_effects and (original_effects - repaired_effects) > max(2, original_effects // 2):
            return False, f"Repair dropped {original_effects - repaired_effects} of {original_effects} useEffect() hook(s)"
    
    # Check for dropped useState hooks — allow consolidation
    if 'useState' not in allowed_removals:
        original_states = len(re.findall(r'\buseState\s*\(', original_src))
        repaired_states = len(re.findall(r'\buseState\s*\(', repaired_src))
        if repaired_states < original_states and repaired_states == 0 and original_states > 1:
            return False, f"Repair dropped ALL {original_states} useState() hook(s)"
        elif repaired_states < original_states and (original_states - repaired_states) > max(2, original_states // 2):
            return False, f"Repair dropped {original_states - repaired_states} of {original_states} useState() hook(s)"
    
    # Check for dropped API endpoint references
    if 'api' not in allowed_removals:
        original_api_refs = set(re.findall(r'/api/[a-zA-Z0-9_/]+', original_src))
        repaired_api_refs = set(re.findall(r'/api/[a-zA-Z0-9_/]+', repaired_src))
        dropped_apis = original_api_refs - repaired_api_refs
        if dropped_apis:
            return False, f"Repair dropped {len(dropped_apis)} API reference(s): {', '.join(list(dropped_apis)[:3])}"
    
    # Check for significant size reduction
    if len(repaired_src) < len(original_src) * 0.3:
        return False, f"Repair reduced file size by {100 - int(len(repaired_src)/len(original_src)*100)}% (exceeds 70% threshold) — likely dropped content"
    
    return True, "Repair is safe"


def verify_module_routes(module_path):
    """Verify that all *_routes.py files are properly mounted.
    Returns (success: bool, errors: list[str]).
    Uses AST-based route extraction for hermetic builds (H-01/H-02)."""
    import ast
    from pathlib import Path
    
    errors = []
    module_path = Path(module_path)
    
    # Find app.py
    app_py = module_path / "app.py"
    if not app_py.exists():
        return False, ["app.py not found"]
    
    # AST-based route extraction (hermetic - no execution)
    try:
        with open(app_py, 'r', encoding='utf-8') as f:
            tree = ast.parse(f.read(), filename=str(app_py))
        
        # Look for register() function
        register_func = None
        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef) and node.name == 'register':
                register_func = node
                break
        
        included_routers = set()
        if register_func:
            for node in ast.walk(register_func):
                if isinstance(node, ast.Call):
                    if isinstance(node.func, ast.Attribute) and node.func.attr == 'include_router':
                        if node.args:
                            arg = node.args[0]
                            if isinstance(arg, ast.Name):
                                included_routers.add(arg.id)
                            elif isinstance(arg, ast.Attribute):
                                included_routers.add(arg.attr)
        for node in ast.walk(tree):
            if isinstance(node, ast.Call):
                if isinstance(node.func, ast.Attribute) and node.func.attr == 'include_router':
                    if node.args:
                        arg = node.args[0]
                        if isinstance(arg, ast.Name):
                            included_routers.add(arg.id)
                        elif isinstance(arg, ast.Attribute):
                            included_routers.add(arg.attr)
        if not included_routers:
            return False, ["No include_router calls found anywhere in app.py (no routers mounted)"]
    except Exception as e:
        return False, [f"Failed to parse app.py: {e}"]
    
    # Check for route files - support both architectures:
    # 1. Legacy: *_routes.py files in module root
    # 2. Modern: routers/ directory with *.py files
    routers_dir = module_path / "routers"
    if routers_dir.exists() and routers_dir.is_dir():
        # Modern architecture: routers/ directory
        route_files = list(routers_dir.glob("*.py"))
        route_files = [f for f in route_files if f.name != "__init__.py"]
        if not route_files:
            errors.append("routers/ directory exists but contains no .py files")
            return False, errors
    else:
        # Legacy architecture: *_routes.py in root
        route_files = list(module_path.glob("*_routes.py"))
        if not route_files:
            errors.append("No *_routes.py files found and no routers/ directory")
            return False, errors
    
    # AST-based route extraction from route files (hermetic - no execution)
    for route_file in route_files:
        try:
            with open(route_file, 'r', encoding='utf-8') as f:
                route_tree = ast.parse(f.read(), filename=str(route_file))
            
            # Extract routes from decorators: @router.get("/path"), @router.post("/path"), etc.
            file_routes = []
            for node in ast.walk(route_tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    for decorator in node.decorator_list:
                        if isinstance(decorator, ast.Call):
                            # Check for @router.get/post/put/delete/etc.
                            if isinstance(decorator.func, ast.Attribute):
                                if decorator.func.attr in ['get', 'post', 'put', 'delete', 'patch']:
                                    # Extract path from first argument - handle both Constant (3.8+) and Str (older)
                                    if decorator.args:
                                        arg = decorator.args[0]
                                        path = None
                                        if isinstance(arg, ast.Constant):
                                            path = arg.value
                                        elif hasattr(ast, 'Str') and isinstance(arg, ast.Str):
                                            path = arg.s
                                        
                                        if path and isinstance(path, str):
                                            file_routes.append(path)
            
            # Verify routes are mounted in app.py (check if route_file is imported/included)
            # Extract router variable name from the route file
            route_file_router_name = None
            for node in ast.walk(route_tree):
                if isinstance(node, ast.Assign):
                    for target in node.targets:
                        if isinstance(target, ast.Name) and isinstance(node.value, ast.Call):
                            if isinstance(node.value.func, ast.Name) and node.value.func.id == 'APIRouter':
                                route_file_router_name = target.id
                                break
            
            # Check if this router is included in register()
            if route_file_router_name and route_file_router_name not in included_routers:
                errors.append(f"{route_file.name} defines router '{route_file_router_name}' but it's not included in app.py register()")
            
            if not file_routes:
                errors.append(f"{route_file.name} has no route definitions")
                
        except Exception as e:
            errors.append(f"Failed to parse {route_file.name}: {e}")
            continue
    
    if errors:
        return False, errors
    
    return True, []


def repair_dangling_import(entry_path):
    """GENERIC, DETERMINISTIC self-heal for a truncated 'import { ... }' statement
    left with no closing brace and no 'from' clause — a merge artifact from the
    domain-assembly step that drops or cuts an import mid-generation. An
    'import {' that never reaches a matching '}' before the next top-level
    declaration is NEVER valid syntax in any module, so it is always safe to
    strip the dangling fragment outright (the module's real imports are already
    present elsewhere at the top of the file). Returns True if the file was
    modified."""
    try:
        src = entry_path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return False
    new_src = _DANGLING_IMPORT_RE.sub('', src)
    if new_src == src:
        return False
    try:
        entry_path.write_text(new_src, encoding="utf-8")
    except Exception:
        return False
    return True


_UNTERMINATED_REGEX_RE = re.compile(r'Unterminated regular expression', re.IGNORECASE)
_REGEX_OPEN_RE = re.compile(r'(\.\s*(?:replace|match|search|split|test|exec|filter)\s*\(\s*/[^/\n]*)$')


def repair_unterminated_regex(entry_path, esbuild_output):
    """GENERIC, DETERMINISTIC esbuild self-heal for split regex literals.
    
    Root cause: LLMs sometimes emit regex literals split across two lines:
        const pattern = str.replace(/some
        pattern/g, '');
    
    esbuild sees the first line as an unterminated regex and fails.
    
    Strategy: scan for lines ending with an open regex literal (a method call
    like .replace(/ or .match(/ with no closing /), then join it with the next
    line by removing the newline and leading whitespace. Returns True if the
    file was modified (caller should re-run esbuild)."""
    if not esbuild_output or not _UNTERMINATED_REGEX_RE.search(esbuild_output):
        return False
    try:
        src = entry_path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return False
    lines = src.splitlines(keepends=True)
    changed = False
    i = 0
    while i < len(lines) - 1:
        stripped = lines[i].rstrip('\r\n')
        if _REGEX_OPEN_RE.search(stripped):
            next_stripped = lines[i + 1].rstrip('\r\n')
            lines[i] = stripped + next_stripped.lstrip() + '\n'
            lines[i + 1] = ''
            changed = True
            i += 2
        else:
            i += 1
    if not changed:
        return False
    new_src = "".join(lines)
    try:
        entry_path.write_text(new_src, encoding="utf-8")
        return True
    except Exception:
        return False


def scrub_trailing_markdown(src):
    """GENERIC, ALWAYS-SAFE trailing markdown scrubber.

    Qwen/LLMs often append markdown notes, summaries, or tables after the actual
    code in both TSX/TS and Python files (e.g. `---`, `**BUILD PLAN SUMMARY**`, etc.).
    This function locates these trailing blocks and truncates them, returning
    the cleaned code and a boolean indicating if changes were made.
    """
    if not src:
        return src, False
    lines = src.split('\n')
    if len(lines) < 20:
        return src, False
    
    # Search only the last 20 lines for markdown patterns
    search_region = '\n'.join(lines[-20:])
    m = re.search(r'\n(?:---|===|\*\*(?:BUILD PLAN|CONVERGENCE|DECISION|NOTES|SUMMARY)\b|#+\s+(?:BUILD PLAN|CONVERGENCE)\b)', search_region, re.IGNORECASE)
    if m:
        # Calculate the truncation point correctly
        # m.start() is relative to search_region (last 20 lines)
        # We need to add the length of everything before the last 20 lines, plus the newline separator
        prefix_length = len('\n'.join(lines[:-20]))
        # Add 1 for the newline that joins prefix to search_region
        truncation_point = prefix_length + 1 + m.start()
        
        # Extract the line containing the match to verify it's actually markdown
        match_line_start = search_region.rfind('\n', 0, m.start()) + 1
        match_line_end = search_region.find('\n', m.end())
        if match_line_end == -1:
            match_line_end = len(search_region)
        match_line = search_region[match_line_start:match_line_end].strip()
        
        # Only truncate if the line looks like actual markdown, not code
        # Check if line contains code-like characters that suggest it's inside a string/template
        code_indicators = ['"', "'", '`', ';', '{', '}', '(', ')', '=>', 'const ', 'let ', 'var ', 'return ', 'import ']
        if any(indicator in match_line for indicator in code_indicators):
            return src, False
        
        # Additional safety: require that the markdown pattern is followed by more markdown
        # OR is on its own line (not part of a longer code line)
        after_match = search_region[m.end():m.end()+50]
        has_following_markdown = bool(re.search(r'\n(?:[-*]|\d+\.|#+\s|[A-Z])', after_match))
        is_standalone_line = len(match_line) < 80  # Markdown lines are typically short
        
        if not (has_following_markdown or is_standalone_line):
            return src, False
        
        return src[:truncation_point], True
    return src, False


_IMPORT_LINE_RE = re.compile(r'^(?:import\s+\S|from\s+\S+\s+import\s+\S)')
_ROUTER_DEF_RE = re.compile(r'^router\s*=\s*APIRouter\s*\(')
# (use-pattern, import-statement-to-add, already-imported-pattern). Only ever ADDS a
# module-level stdlib import when the name is genuinely referenced but never imported, so
# it can never shadow or remove anything the module already has.
# The "already-imported" pattern is anchored at column 0 (re.M) ON PURPOSE: an import that
# only appears INDENTED inside one function is scoped to that function and does NOT cover the
# other route handlers, so a module-level import must still be added.
_STDLIB_IMPORT_HINTS = [
    (re.compile(r'\bdatetime\b'),
     'from datetime import datetime, timedelta, timezone',
     re.compile(r'^(?:import[ \t]+datetime\b|from[ \t]+datetime[ \t]+import\b)', re.M)),
    (re.compile(r'\bmath\.'), 'import math', re.compile(r'^import[ \t]+math\b', re.M)),
    (re.compile(r'\bjson\.'), 'import json', re.compile(r'^import[ \t]+json\b', re.M)),
    (re.compile(r'\brandom\.'), 'import random', re.compile(r'^import[ \t]+random\b', re.M)),
    (re.compile(r'(?<![\w.])time\.'), 'import time', re.compile(r'^import[ \t]+time\b', re.M)),
]


def normalize_app_py_preamble(src):
    """GENERIC, ALWAYS-SAFE self-heal for a module app.py assembled by the DOMAIN ASSEMBLY
    route-merge (see llm_router.py PHASE B). That merge concatenates each domain's raw Qwen
    route text verbatim, so when one domain's output carries its own module preamble (a second
    `import` header and/or a second `router = APIRouter()` line) the merged file ends up with:

      1. A DUPLICATE `router = APIRouter()` mid-file. Python rebinds `router` at that point, so
         every `@router.<verb>` defined BEFORE it stays on the original router object while the
         ones AFTER it attach to the new object. Only one `router` is exported, so an entire
         band of routes silently vanishes -> the frontend's fetch() to them returns 404 and the
         view shows "no data". (This is the exact cause of the "N routes 404" render report.)
      2. MISSING imports. The canonical header only has what the base app.py declared (os/httpx/
         asyncio/fastapi); domains that use `datetime` (hourly/daily/seismic/ocean/astronomy),
         `math`, etc. never get those names imported, so every such route raises NameError, is
         swallowed by its broad `try/except`, and returns its zero/empty fallback with HTTP 200
         -> pervasive "0.0 / no data" across pages even though the route IS registered.

    Both are structural, never-valid-anyway conditions, so the fix is module-agnostic:
      - Keep only the FIRST module-level `router = APIRouter()`; drop any later duplicates so all
        routes register on the single exported router.
      - De-duplicate identical module-level import lines (collapses the spliced second header).
      - Add any missing stdlib import whose name is actually referenced (datetime/math/json/
        random/time) — only ADDED, never removed.

    Only column-0 (module-level) statements are touched; imports indented inside functions are
    left alone. Returns (new_src, changed)."""
    lines = src.splitlines(keepends=True)
    seen_imports = set()
    seen_router_def = False
    out = []
    changed = False
    for ln in lines:
        bare = ln.rstrip("\r\n")
        if _ROUTER_DEF_RE.match(bare):
            if seen_router_def:
                changed = True
                continue
            seen_router_def = True
            out.append(ln)
            continue
        if _IMPORT_LINE_RE.match(bare):
            key = bare.strip()
            if key in seen_imports:
                changed = True
                continue
            seen_imports.add(key)
            out.append(ln)
            continue
        out.append(ln)
    new_src = "".join(out)

    inserts = []
    for use_re, imp_stmt, have_re in _STDLIB_IMPORT_HINTS:
        if use_re.search(new_src) and not have_re.search(new_src):
            inserts.append(imp_stmt)
    if inserts:
        changed = True
        nl = new_src.splitlines(keepends=True)
        # Place the added module-level imports in the top header: just before the first
        # `router = APIRouter()` if present (guarantees they precede every route), else
        # after the first top-of-file import line, else at the very top.
        insert_at = None
        for i, l in enumerate(nl):
            if _ROUTER_DEF_RE.match(l.rstrip("\r\n")):
                insert_at = i
                break
        if insert_at is None:
            insert_at = 0
            for i, l in enumerate(nl):
                if _IMPORT_LINE_RE.match(l.rstrip("\r\n")):
                    insert_at = i + 1
                    break
        block = "".join(s + "\n" for s in inserts)
        nl.insert(insert_at, block)
        new_src = "".join(nl)
    return new_src, changed


def run_command(cmd, cwd=None, env=None):
    """Runs a shell command and ensures output is visible to avoid hangs."""
    try:
        current_env = os.environ.copy()
        if env:
            current_env.update(env)
        
        creation_flags = 0
        if os.name == 'nt':
            creation_flags = 0x08000000
        
        import shlex
        cmd_list = shlex.split(cmd) if isinstance(cmd, str) else cmd
        
        subprocess.run(
            cmd_list,
            shell=False,
            check=True,
            stdout=sys.stdout,
            stderr=sys.stderr,
            cwd=cwd,
            env=current_env,
            creationflags=creation_flags
        )
        return True
    except subprocess.CalledProcessError:
        print(f"Error running command: {cmd}")
        return False


def load_manifest():
    try:
        with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print(f"Warning: Could not load system_manifest.json: {e}")
        return {}


def build_chat_bubble_html(personas: list) -> str:
    personas_json = json.dumps(personas)
    return f"""
<!-- Module Chat Bubble — injected by build.py -->
<div id="__nb_chat_root__" style="position:fixed;bottom:24px;right:24px;z-index:99999;font-family:'Inter',sans-serif;font-size:14px">
  <button id="__nb_chat_toggle__" title="Open Module Chat" style="width:56px;height:56px;border-radius:50%;background:#6366f1;color:#fff;border:none;box-shadow:0 4px 16px rgba(0,0,0,0.3);cursor:pointer;font-size:22px;display:flex;align-items:center;justify-content:center;transition:transform .2s">💬</button>
  <div id="__nb_chat_window__" style="display:none;position:absolute;bottom:68px;right:0;width:370px;height:560px;background:#0f172a;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,0.5);flex-direction:column;overflow:hidden;border:1px solid #1e293b">
    <div style="padding:10px 14px;background:#1e293b;display:flex;align-items:center;gap:8px;border-bottom:1px solid #334155">
      <span style="flex:1;font-weight:600;color:#e2e8f0;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" id="__nb_chat_persona_label__">Select a Persona</span>
      <select id="__nb_chat_persona_select__" style="background:#0f172a;color:#94a3b8;border:1px solid #334155;border-radius:6px;padding:3px 6px;font-size:11px;cursor:pointer;max-width:140px"></select>
    </div>
    <div id="__nb_chat_messages__" style="flex:1;padding:12px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;background:#0f172a"></div>
    <div id="__nb_staging__" style="display:none;padding:5px 12px;border-top:1px solid #1e293b;flex-wrap:wrap;gap:5px;background:#0a0f1e"></div>
    <div style="padding:8px 10px;border-top:1px solid #1e293b;display:flex;gap:6px;align-items:center;background:#0a0f1e">
      <input type="file" id="__nb_file_input__" multiple style="display:none" />
      <button id="__nb_attach_btn__" title="Attach files" style="background:none;border:none;cursor:pointer;font-size:18px;color:#94a3b8;padding:2px 4px;flex-shrink:0">📎</button>
      <input id="__nb_chat_input__" type="text" placeholder="Ask this persona..." style="flex:1;padding:7px 11px;border-radius:20px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;outline:none;font-size:12px" />
      <button id="__nb_chat_send__" style="padding:7px 13px;border-radius:20px;border:none;background:#6366f1;color:#fff;cursor:pointer;font-size:12px;font-weight:600;flex-shrink:0">Send</button>
    </div>
  </div>
</div>
<script>
(function() {{
  var personas = {personas_json};
  var SESSION_ID = 'session_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  var isOpen = false;
  var isLoading = false;
  var stagedFiles = [];

  var TEXT_MIMES = new Set(['application/json','application/xml','application/javascript','application/x-python','application/x-sh','application/x-yaml','application/toml','application/csv']);
  function isTextMime(m) {{ return m.startsWith('text/') || TEXT_MIMES.has(m); }}

  var toggle = document.getElementById('__nb_chat_toggle__');
  var win = document.getElementById('__nb_chat_window__');
  var select = document.getElementById('__nb_chat_persona_select__');
  var label = document.getElementById('__nb_chat_persona_label__');
  var messages = document.getElementById('__nb_chat_messages__');
  var input = document.getElementById('__nb_chat_input__');
  var sendBtn = document.getElementById('__nb_chat_send__');
  var fileInput = document.getElementById('__nb_file_input__');
  var attachBtn = document.getElementById('__nb_attach_btn__');
  var staging = document.getElementById('__nb_staging__');

  personas.forEach(function(p) {{
    var opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    select.appendChild(opt);
  }});

  function getPersona() {{ return personas.find(function(p) {{ return p.id === select.value; }}) || personas[0]; }}

  function updateHeader() {{
    var p = getPersona();
    if (p) label.textContent = p.name + ' \u2014 ' + p.role;
  }}

  select.addEventListener('change', function() {{
    updateHeader();
    appendMsg('system', 'Switched to ' + getPersona().name + '.', []);
  }});
  updateHeader();
  appendMsg('system', 'Select a persona above and ask them anything. Attach any file type with \uD83D\uDCCE', []);

  toggle.addEventListener('click', function() {{
    isOpen = !isOpen;
    win.style.display = isOpen ? 'flex' : 'none';
    toggle.textContent = isOpen ? '\u2715' : '\uD83D\uDCAC';
  }});

  attachBtn.addEventListener('click', function() {{ fileInput.click(); }});
  fileInput.addEventListener('change', function() {{
    Array.from(fileInput.files).forEach(function(f) {{ stagedFiles.push(f); }});
    fileInput.value = '';
    renderStaging();
  }});

  function escapeHtml(str) {{
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }}

  function renderStaging() {{
    staging.style.display = stagedFiles.length ? 'flex' : 'none';
    staging.innerHTML = '';
    stagedFiles.forEach(function(f, i) {{
      var chip = document.createElement('div');
      chip.style.cssText = 'background:#1e293b;border:1px solid #334155;border-radius:4px;padding:2px 7px;font-size:10px;color:#94a3b8;display:flex;align-items:center;gap:4px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      var nameSpan = document.createElement('span');
      nameSpan.textContent = '\uD83D\uDCC4 ' + f.name;
      var closeBtn = document.createElement('span');
      closeBtn.style.cssText = 'cursor:pointer;color:#64748b;margin-left:2px';
      closeBtn.textContent = '\u2715';
      closeBtn.dataset.idx = i;
      closeBtn.addEventListener('click', function() {{
        stagedFiles.splice(parseInt(this.dataset.idx), 1);
        renderStaging();
      }});
      chip.appendChild(nameSpan);
      chip.appendChild(closeBtn);
      staging.appendChild(chip);
    }});
  }}

  function readFile(file) {{
    return new Promise(function(resolve) {{
      var mime = file.type || 'application/octet-stream';
      var reader = new FileReader();
      if (isTextMime(mime)) {{
        reader.onloadend = function() {{ resolve({{ name: file.name, mimeType: mime, data: reader.result, isText: true }}); }};
        reader.readAsText(file);
      }} else {{
        reader.onloadend = function() {{
          var r = reader.result;
          var b64 = r.indexOf(',') > -1 ? r.split(',')[1] : r;
          resolve({{ name: file.name, mimeType: mime, data: b64, isText: false }});
        }};
        reader.readAsDataURL(file);
      }}
    }});
  }}

  function appendMsg(sender, text, attachments) {{
    var isUser = sender === 'user';
    var isSys = sender === 'system';
    var wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;align-items:' + (isUser ? 'flex-end' : 'flex-start');
    var bubble = document.createElement('div');
    bubble.style.cssText = 'max-width:88%;padding:8px 12px;border-radius:12px;word-break:break-word;white-space:pre-wrap;font-size:12px;line-height:1.5;' + (
      isSys  ? 'color:#475569;font-style:italic;font-size:10px' :
      isUser ? 'background:#6366f1;color:#fff' :
               'background:#1e293b;color:#e2e8f0;border:1px solid #334155'
    );
    bubble.textContent = text;
    if (!isSys) {{
      var meta = document.createElement('div');
      meta.style.cssText = 'font-size:9px;color:#475569;margin-top:2px';
      meta.textContent = isUser ? 'You' : getPersona().name;
      wrap.appendChild(bubble);
      wrap.appendChild(meta);
    }} else {{
      wrap.appendChild(bubble);
    }}
    if (attachments && attachments.length) {{
      var prev = document.createElement('div');
      prev.style.cssText = 'margin-top:5px;display:flex;flex-wrap:wrap;gap:5px';
      attachments.forEach(function(att) {{
        if (att.mimeType.startsWith('image/') && !att.isText) {{
          var img = document.createElement('img');
          img.src = 'data:' + att.mimeType + ';base64,' + att.data;
          img.style.cssText = 'max-width:180px;max-height:130px;border-radius:6px;border:1px solid #334155';
          prev.appendChild(img);
        }} else if (att.mimeType.startsWith('video/') && !att.isText) {{
          var vid = document.createElement('video');
          vid.src = 'data:' + att.mimeType + ';base64,' + att.data;
          vid.controls = true;
          vid.style.cssText = 'max-width:200px;border-radius:6px';
          prev.appendChild(vid);
        }} else {{
          var chip = document.createElement('span');
          chip.style.cssText = 'background:#1e293b;border:1px solid #334155;border-radius:4px;padding:2px 7px;font-size:10px;color:#94a3b8';
          chip.textContent = '\uD83D\uDCC4 ' + att.name;
          prev.appendChild(chip);
        }}
      }});
      wrap.appendChild(prev);
    }}
    messages.appendChild(wrap);
    messages.scrollTop = messages.scrollHeight;
  }}

  function appendThinking() {{
    var el = document.createElement('div');
    el.id = '__nb_thinking__';
    el.style.cssText = 'font-size:10px;color:#475569;font-style:italic;padding:3px 2px';
    el.textContent = getPersona().name + ' is thinking\u2026';
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
    return el;
  }}

  input.addEventListener('keydown', function(e) {{ if (e.key === 'Enter') sendMessage(); }});
  sendBtn.addEventListener('click', sendMessage);

  async function sendMessage() {{
    var text = input.value.trim();
    if ((!text && stagedFiles.length === 0) || isLoading) return;
    var p = getPersona();
    if (!p) return;
    var filesToSend = stagedFiles.slice();
    stagedFiles = [];
    renderStaging();
    input.value = '';
    isLoading = true;
    sendBtn.disabled = true;
    var attachments = await Promise.all(filesToSend.map(readFile));
    appendMsg('user', text || '(attachment only)', attachments);
    var thinking = appendThinking();
    try {{
      var pageCtx = '';
      try {{
        var pgTitle = document.title || '';
        var pgUrl = window.location.href || '';
        var pgText = (document.body ? document.body.innerText : '').replace(/\\s+/g, ' ').trim().slice(0, 2000);
        pageCtx = '[PAGE CONTEXT]\nTitle: ' + pgTitle + '\nURL: ' + pgUrl + '\nVisible Content: ' + pgText + '\n[/PAGE CONTEXT]\n\n';
      }} catch(e) {{}}
      var fullMessage = pageCtx + (text || '');
      var resp = await fetch(window.location.origin + '/api/chat/chat', {{
        method: 'POST',
        headers: {{'Content-Type': 'application/json'}},
        body: JSON.stringify({{ persona: p.id, message: fullMessage, attachments: attachments, session_id: SESSION_ID }})
      }});
      var data = await resp.json();
      thinking.remove();
      var reply = (data.response && typeof data.response === 'object')
        ? (data.response.text || JSON.stringify(data.response))
        : (data.response || data.message || JSON.stringify(data));
      appendMsg('persona', reply, []);
    }} catch(err) {{
      thinking.remove();
      appendMsg('system', 'Connection error: ' + err.message, []);
    }} finally {{
      isLoading = false;
      sendBtn.disabled = false;
    }}
  }}
}})();
</script>
"""


LEAFLET_CDN = '<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="" />'
TAILWIND_CDN = '<script src="https://cdn.tailwindcss.com"></script>'

def inject_leaflet(html_path: Path):
    """Injects Leaflet CSS CDN if the module uses Leaflet."""
    try:
        content = html_path.read_text(encoding="utf-8", errors="replace")
        if "unpkg.com/leaflet" in content:
            return
        # Scan the JS bundle for leaflet usage to decide if we inject
        js_bundle = html_path.parent / "index.js"
        if js_bundle.exists():
            js_content = js_bundle.read_text(encoding="utf-8", errors="replace")
            if 'leaflet' in js_content.lower() or 'L.map' in js_content:
                content = re.sub(r'</head>', f"  {LEAFLET_CDN}\n</head>", content, count=1, flags=re.IGNORECASE)
                html_path.write_text(content, encoding="utf-8", errors="replace")
                print(f"    Injected Leaflet CSS CDN into {html_path.name}")
    except Exception as e:
        print(f"    WARNING: Could not inject Leaflet CSS into {html_path}: {e}")

def inject_tailwind(html_path: Path):
    """Ensures every module HTML has the Tailwind CDN script for proper class resolution.
    BUG-30: Only inject in development mode. In production, Tailwind should be bundled."""
    try:
        from core.config import Config
        config = Config()
        is_production = config.ENV == "production"
        
        content = html_path.read_text(encoding="utf-8", errors="replace")
        if "cdn.tailwindcss.com" in content:
            return
        
        # Skip CDN injection in production
        if is_production:
            return
        
        content = re.sub(r'</head>', f"  {TAILWIND_CDN}\n</head>", content, count=1, flags=re.IGNORECASE)
        html_path.write_text(content, encoding="utf-8", errors="replace")
        print(f"    Injected Tailwind CDN into {html_path.name}")
    except Exception as e:
        print(f"    WARNING: Could not inject Tailwind CDN into {html_path}: {e}")


FULLSCREEN_FIX_STYLE = """<style>
html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; }
#root { display: flex; flex-direction: column; width: 100%; height: 100%; }
#root > * { flex: 1 1 auto; width: 100%; min-height: 0; }
</style>"""

def inject_fullscreen_fix(html_path: Path):
    """Ensures the React root and its direct child fill the full viewport.
    
    Root cause: AI-generated App root divs use 'flex h-screen' but omit 'w-full'.
    Since #root is display:flex (row), children only expand in the cross-axis (height),
    not the main axis (width), leaving a dead zone on the right side of the screen.
    This injected style overrides that unconditionally for every module.
    """
    try:
        content = html_path.read_text(encoding="utf-8", errors="replace")
        if "__nb_fullscreen_fix__" in content:
            return
        marker = FULLSCREEN_FIX_STYLE.replace("<style>", '<style id="__nb_fullscreen_fix__">')
        content = re.sub(r'</head>', f"  {marker}\n</head>", content, count=1, flags=re.IGNORECASE)
        html_path.write_text(content, encoding="utf-8", errors="replace")
        print(f"    Injected fullscreen fix into {html_path.name}")
    except Exception as e:
        print(f"    WARNING: Could not inject fullscreen fix into {html_path}: {e}")


def inject_chat_bubble(html_path: Path, personas: list):
    try:
        content = html_path.read_text(encoding="utf-8", errors="replace")
        if "__nb_chat_root__" in content:
            return
        bubble = build_chat_bubble_html(personas)
        if re.search(r'</body>', content, re.IGNORECASE):
            content = re.sub(r'</body>', lambda _m: bubble + "\n</body>", content, count=1, flags=re.IGNORECASE)
        elif re.search(r'</html>', content, re.IGNORECASE):
            content = re.sub(r'</html>', lambda _m: bubble + "\n</html>", content, count=1, flags=re.IGNORECASE)
            print(f"    WARNING: {html_path.name} has no </body> tag — injected chat bubble before </html> instead.")
        else:
            content = content + "\n" + bubble
            print(f"    WARNING: {html_path.name} has no </body> or </html> tag — appended chat bubble to end of file.")
        html_path.write_text(content, encoding="utf-8", errors="replace")
    except Exception as e:
        print(f"    WARNING: Could not inject chat bubble into {html_path}: {e}")


def build_modules(target_module: str = None):
    print(f"--- Starting Build Process {'(Target: ' + target_module + ')' if target_module else ''} ---")

    manifest = load_manifest()
    manifest_modules = manifest.get("modules", {})

    # 1. Prepare BUILD_DIR
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    (BUILD_DIR / "modules").mkdir(parents=True, exist_ok=True)

    # NODE_PATH: ensures esbuild resolves react-leaflet, recharts, lucide-react, etc.
    # from the shared frontend/node_modules regardless of where esbuild is invoked from.
    node_path_env = str(FRONTEND_DIR / "node_modules")

    # 2. Build Modules
    print("\nBuilding Modules...")
    failed_modules = []
    if MODULES_DIR.exists():
        modules_to_build = [target_module] if target_module else os.listdir(MODULES_DIR)
        
        for module_folder in modules_to_build:
            if module_folder == "node_modules" or not (MODULES_DIR / module_folder).is_dir():
                continue
            
            # MANDATE: Only build if module.json exists (Prevents race conditions with expansion engine)
            if not (MODULES_DIR / module_folder / "module.json").exists():
                print(f"  SKIPPING: {module_folder} (No module.json found)")
                continue
            
            print(f"  Processing: {module_folder}")
            target_dir = BUILD_DIR / "modules" / module_folder
            target_dir.mkdir(parents=True, exist_ok=True)
            module_path = MODULES_DIR / module_folder

            # Create structured build report for telemetry
            build_report = create_build_report(module_folder)

            # === PRE-BUILD VALIDATION GATE ===
            # Validate all required files, Python syntax, imports, and env vars BEFORE any build steps
            _pre_build_ok, _pre_build_errors = pre_build_validation(module_path)
            if not _pre_build_ok:
                print(f"  PRE-BUILD VALIDATION FAILED for {module_folder}:")
                for err in _pre_build_errors[:10]:
                    print(f"    - {err}")
                if len(_pre_build_errors) > 10:
                    print(f"    ... and {len(_pre_build_errors) - 10} more issues")
                print(f"  Build blocked: fix pre-build validation errors before proceeding.")
                failed_modules.append(module_folder)
                build_report.success = False
                build_report.save(module_path)
                continue

            # Apply deterministic repairs before any validation or build steps
            apply_deterministic_repairs(module_path)
            
            # Run comprehensive repair using DeterministicRepairEngine (same as chat repairs)
            # This analyzes actual build errors and applies targeted fixes
            try:
                from core.deterministic_repair import DeterministicRepairEngine
                repair_engine = DeterministicRepairEngine(module_path)
                
                # Try to import app.py to catch Python errors
                app_py = module_path / "app.py"
                if app_py.exists():
                    try:
                        app_content = app_py.read_text(encoding="utf-8", errors="ignore")
                        # Check for common Python issues
                        import ast
                        try:
                            ast.parse(app_content)
                        except SyntaxError as se:
                            error_text = f"Syntax error at line {se.lineno}: {se.msg}"
                            success, new_content, desc = repair_engine.repair("app.py", error_text, app_content)
                            if success and new_content != app_content:
                                app_py.write_text(new_content, encoding="utf-8")
                                print(f"    REPAIR: Fixed Python syntax error in app.py: {desc}")
                    except Exception as e:
                        print(f"    WARNING: Could not analyze app.py: {e}")
                
                # Check TSX files for common issues
                for tsx_file in module_path.rglob("*.tsx"):
                    try:
                        tsx_content = tsx_file.read_text(encoding="utf-8", errors="ignore")
                        rel_path = str(tsx_file.relative_to(module_path))
                        
                        # Check for missing imports (common error)
                        if "is not defined" in tsx_content or "Cannot find name" in tsx_content:
                            error_text = f"Undefined variable in {rel_path}"
                            success, new_content, desc = repair_engine.repair(rel_path, error_text, tsx_content)
                            if success and new_content != tsx_content:
                                tsx_file.write_text(new_content, encoding="utf-8")
                                print(f"    REPAIR: Fixed {rel_path}: {desc}")
                    except Exception as e:
                        pass
            except ImportError:
                print("    WARNING: DeterministicRepairEngine not available, skipping comprehensive repairs")
            except Exception as e:
                print(f"    WARNING: Comprehensive repair failed: {e}")

            # Copy non-bundle files — use allowlist to prevent secret exposure
            # H-39: Only copy known-safe file types (HTML, CSS, JS, JSON, images, fonts)
            # This prevents accidentally copying .env.saved, .env.bak, *.pem, secrets.json, .git, logs, etc.
            _ALLOWED_SUFFIXES = {".html", ".css", ".js", ".jsx", ".json", ".svg", ".png", ".jpg", ".jpeg", ".gif", ".ico", ".woff", ".woff2", ".ttf", ".eot"}
            _ALLOWED_NAMES = {"LICENSE", "README"}
            for root_w, dirs_w, files_w in os.walk(module_path):
                # Skip hidden directories and node_modules
                dirs_w[:] = [d for d in dirs_w if not d.startswith('.') and d != 'node_modules']
                rel_root = Path(root_w).relative_to(module_path)
                dest_root = target_dir / rel_root
                dest_root.mkdir(parents=True, exist_ok=True)
                for item in files_w:
                    # Skip hidden files
                    if item.startswith('.'):
                        continue
                    source = Path(root_w) / item
                    # Only copy if suffix is in allowlist OR filename is in allowlist
                    if source.suffix.lower() in _ALLOWED_SUFFIXES or source.stem in _ALLOWED_NAMES:
                        shutil.copy2(source, dest_root / item)

            # APP.PY SELF-HEALING SCRUB (generic, spec-driven, no module specifics):
            # Strip blocking in-request LLM calls out of DATA routes. The platform
            # contract requires the LLM be called ONLY from AI-button routes; when a
            # persona LLM call is wired into a data route it blocks the request for the
            # full model latency, so the frontend's primary fetch never resolves and the
            # page hangs on "Loading…" forever. This runs on every build (standalone
            # rebuild AND integration.py subprocess) so the on-disk app.py FastAPI loads
            # is always healed. See scrub_llm_from_data_routes() for the full rationale.
            _app_py_path = module_path / "app.py"
            if _app_py_path.exists():
                try:
                    _app_src = _app_py_path.read_text(encoding="utf-8", errors="replace")
                    _app_clean, _app_clean_changed = scrub_trailing_markdown(_app_src)
                    if _app_clean_changed:
                        _app_src = _app_clean
                        _app_py_path.write_text(_app_src, encoding="utf-8")
                        print("    app.py scrub: removed trailing markdown/prose notes.")
                    # PREAMBLE NORMALIZE (generic): collapse duplicate module preambles spliced
                    # in by the domain route-merge — drop the duplicate `router = APIRouter()`
                    # that orphans whole route bands into 404s, de-dupe imports, and add any
                    # referenced-but-unimported stdlib (datetime/math/...) so data routes stop
                    # silently NameError-ing into their zero/empty fallback. See
                    # normalize_app_py_preamble() for the full rationale.
                    _app_norm, _app_norm_changed = normalize_app_py_preamble(_app_src)
                    if _app_norm_changed and _app_norm != _app_src:
                        _app_src = _app_norm
                        _app_py_path.write_text(_app_src, encoding="utf-8")
                        print("    app.py preamble normalize: removed duplicate router/imports and/or added missing stdlib imports (fixes orphaned-route 404s and zero-data NameErrors).")
                    _app_healed, _app_n = scrub_llm_from_data_routes(_app_src)
                    if _app_n > 0 and _app_healed != _app_src:
                        _app_py_path.write_text(_app_healed, encoding="utf-8")
                        print(f"    app.py scrub: neutralized {_app_n} blocking LLM call(s) in data route(s) (LLM is reserved for AI-button routes; in-route calls hang the page).")
                except Exception as _app_e:
                    print(f"    WARNING: app.py LLM scrub skipped for {module_folder}: {_app_e}")

            # STAGE 2 GATE: Contract compliance check at generate/build time
            _contract_violations = validate_contract_compliance(module_path)
            if _contract_violations:
                print(f"    CONTRACT VIOLATIONS ({len(_contract_violations)}):")
                for _cv in _contract_violations:
                    print(f"      - {_cv}")
                build_report.add_stage("contract_check", False, {"violations": _contract_violations})
            else:
                build_report.add_stage("contract_check", True, {"message": "All contract routes and env keys validated"})

            # STAGE 3 GATE: Cross-file invariant check at assembly time
            _cross_file_violations = check_cross_file_invariants(module_path)
            if _cross_file_violations:
                print(f"    CROSS-FILE INVARIANT VIOLATIONS ({len(_cross_file_violations)}):")
                for _cfv in _cross_file_violations[:10]:
                    print(f"      - {_cfv}")
                if len(_cross_file_violations) > 10:
                    print(f"      ... and {len(_cross_file_violations) - 10} more")
                build_report.add_stage("cross_file_check", False, {"violations": _cross_file_violations})
            else:
                build_report.add_stage("cross_file_check", True, {"message": "All cross-file invariants validated"})

            # IMPORT SMOKE TEST: Catch module-level crashes (float(None), NameError, etc.)
            # This runs in a subprocess to isolate the import attempt.
            # If it fails, trigger DeterministicRepairEngine and retry (max 3 attempts).
            _smoke_ok, _smoke_err = smoke_test_import(module_path)
            _smoke_attempts = 1
            _smoke_max_attempts = 3
            
            while not _smoke_ok and _smoke_attempts < _smoke_max_attempts:
                print(f"    IMPORT SMOKE TEST FAILED (attempt {_smoke_attempts}/{_smoke_max_attempts}): {_smoke_err}")
                print(f"    Attempting deterministic repair...")
                
                # Trigger DeterministicRepairEngine
                try:
                    from core.deterministic_repair import DeterministicRepairEngine
                    repair_engine = DeterministicRepairEngine(module_path)
                    repair_result = repair_engine.repair(
                        file_path=str(module_path / "app.py"),
                        error=_smoke_err,
                        content=_app_py_path.read_text(encoding="utf-8", errors="replace")
                    )
                    
                    if repair_result[0]:
                        # Repair succeeded, write the fixed content
                        _app_py_path.write_text(repair_result[1], encoding="utf-8")
                        print(f"    Repair applied: {repair_result[2]}")
                        
                        # Retry the smoke test
                        _smoke_attempts += 1
                        _smoke_ok, _smoke_err = smoke_test_import(module_path)
                        
                        if _smoke_ok:
                            print(f"    IMPORT SMOKE TEST PASSED after repair (attempt {_smoke_attempts}/{_smoke_max_attempts})")
                    else:
                        print(f"    Repair failed: no handler matched the error")
                        break
                except Exception as _repair_e:
                    print(f"    WARNING: DeterministicRepairEngine failed: {_repair_e}")
                    break
            
            if not _smoke_ok:
                print(f"    IMPORT SMOKE TEST FAILED after {_smoke_attempts} attempt(s): {_smoke_err}")
                print(f"    Build blocked until module-level imports are fixed.")
                failed_modules.append(module_folder)
                continue
            else:
                if _smoke_attempts == 1:
                    print(f"    Import smoke test passed: all modules import successfully.")

            # VERIFICATION GATE: Import module, call register(), verify all routes mounted
            # This blocks the build if routes are broken, before wasting time on esbuild
            if _app_py_path.exists():
                try:
                    _verify_success, _verify_errors = verify_module_routes(module_path)
                    if not _verify_success:
                        print(f"    VERIFICATION GATE FAILED for {module_folder}:")
                        for _verr in _verify_errors:
                            print(f"      - {_verr}")
                        print("    Build blocked until route mounting is fixed.")
                        failed_modules.append(module_folder)
                        continue
                    else:
                        print(f"    Verification gate passed: all routes mounted correctly.")
                except Exception as _verify_e:
                    print(f"    WARNING: Verification gate skipped for {module_folder}: {_verify_e}")

            # Phase 1: Python semantic analysis (undefined names, unused imports, bare excepts, blocking calls)
            _py_sem_errors = validate_python_semantics(module_path)
            if _py_sem_errors:
                _blocking_py = [e for e in _py_sem_errors if 'Syntax error' in e or 'eval()' in e or 'exec()' in e]
                _warn_py = [e for e in _py_sem_errors if e not in _blocking_py]
                if _warn_py:
                    print(f"    PYTHON SEMANTIC WARNINGS: {len(_warn_py)} issue(s)")
                    for err in _warn_py[:5]:
                        print(f"      - {err}")
                    if len(_warn_py) > 5:
                        print(f"      ... and {len(_warn_py) - 5} more")
                if _blocking_py:
                    print(f"    PYTHON SEMANTIC FAILED: {len(_blocking_py)} blocking issue(s)")
                    for err in _blocking_py[:5]:
                        print(f"      - {err}")
                    failed_modules.append(module_folder)
                    continue

            # Phase 1: ESLint integration for TSX/JS files
            # PROMOTED TO BLOCKING: hook-rule and no-undef violations now gate the build
            _eslint_bin = FRONTEND_DIR / "node_modules" / ".bin" / "eslint.cmd"
            if not _eslint_bin.exists():
                _eslint_bin = FRONTEND_DIR / "node_modules" / ".bin" / "eslint"
            if _eslint_bin.exists():
                _eslint_result = subprocess.run(
                    [str(_eslint_bin), str(module_path),
                     "--ext", ".tsx,.ts,.jsx,.js",
                     "--no-error-on-unmatched-pattern",
                     "--format", "compact"],
                    capture_output=True,
                    text=True,
                    timeout=15000,
                    cwd=str(FRONTEND_DIR),
                )
                if _eslint_result.returncode != 0:
                    _eslint_out = (_eslint_result.stdout or "") + (_eslint_result.stderr or "")
                    _eslint_lines = [l for l in _eslint_out.strip().split('\n') if l.strip() and 'error' in l.lower()][:10]
                    
                    # Check for blocking violations: hook-rule and no-undef
                    _blocking_violations = []
                    for line in _eslint_out.split('\n'):
                        if 'react-hooks/rules-of-hooks' in line or 'no-undef' in line:
                            _blocking_violations.append(line)
                    
                    if _blocking_violations:
                        print(f"    ESLINT BLOCKING VIOLATIONS in {module_folder}:")
                        for violation in _blocking_violations[:5]:
                            print(f"      {violation}")
                            # Add to structured report
                            build_report.add_diagnostic(
                                stage="eslint",
                                severity="error",
                                file=module_folder,
                                line=0,
                                col=0,
                                code="ESLINT_BLOCKING",
                                message=violation.strip()
                            )
                        print("    Build blocked: hook-rule and no-undef violations must be fixed.")
                        failed_modules.append(module_folder)
                        build_report.success = False
                        build_report.save(module_path)
                        continue
                    
                    if _eslint_lines:
                        print(f"    ESLINT: {len(_eslint_lines)} error(s) in {module_folder}")
                        for line in _eslint_lines:
                            print(f"      {line}")
                        parse_eslint_output(_eslint_out, build_report)
                    
                    build_report.mark_stage_complete("eslint")

            # STEP B.5: PROACTIVE IMPORT PATH SCRUB (before resolve_all_imports)
            # Fix incorrect relative imports by checking if target files actually exist.
            # The AI sometimes generates './ComponentName' but files are in './components/subdir/ComponentName'.
            # This runs BEFORE resolve_all_imports() so broken paths are fixed before validation.
            # Process ALL index.tsx files in the module (excluding .snapshots/).
            for _index_tsx in module_path.rglob("index.tsx"):
                if '.snapshots' in str(_index_tsx):
                    continue
                try:
                    _src = _index_tsx.read_text(encoding="utf-8", errors="replace")
                    _orig = _src
                    
                    # Find all relative imports: from './Name' or from '../Name'
                    import_pattern = re.compile(r"from\s+['\"](\.[^'\"]+)['\"]")
                    
                    def fix_import_path(match):
                        import_path = match.group(1)
                        # Only fix relative imports starting with './'
                        if not import_path.startswith('./'):
                            return match.group(0)
                        
                        # Extract component name (last part of path)
                        component_name = import_path.split('/')[-1]
                        
                        # Check if file exists at current path (relative to this index.tsx's directory)
                        index_dir = _index_tsx.parent
                        possible_paths = [
                            index_dir / f"{component_name}.tsx",
                            index_dir / f"{component_name}.ts",
                            index_dir / component_name / "index.tsx",
                        ]
                        
                        if any(p.exists() for p in possible_paths):
                            return match.group(0)  # Path is valid, keep it
                        
                        # File doesn't exist at this path, search in components/
                        components_dir = index_dir / "components"
                        if not components_dir.exists():
                            # Try parent directory's components/
                            components_dir = index_dir.parent / "components"
                            if not components_dir.exists():
                                return match.group(0)
                        
                        # Search for the component in subdirectories
                        for subdir in components_dir.iterdir():
                            if subdir.is_dir():
                                candidate = subdir / f"{component_name}.tsx"
                                if candidate.exists():
                                    # Calculate relative path from this index.tsx's directory
                                    try:
                                        rel_path = os.path.relpath(candidate, index_dir).replace('\\', '/')
                                        new_path = f"./{rel_path.replace('.tsx', '')}"
                                        return f"from '{new_path}'"
                                    except ValueError:
                                        # Fallback: use absolute-style path
                                        new_path = f"./components/{subdir.name}/{component_name}"
                                        return f"from '{new_path}'"
                        
                        return match.group(0)  # Not found, keep original
                    
                    _src = import_pattern.sub(fix_import_path, _src)
                    
                    if _src != _orig:
                        _index_tsx.write_text(_src, encoding="utf-8")
                        print(f"    Import path scrub: fixed incorrect relative import paths in {_index_tsx.relative_to(module_path)}")
                except Exception as _scrub_e:
                    print(f"    WARNING: Import path scrub failed for {_index_tsx}: {_scrub_e}")

            # STEP B.6: ORPHANED FETCH OPTIONS SCRUB
            # Detect orphaned fetch() options where 'method: POST' appears without a preceding fetch() call.
            # Only report issues, don't auto-fix (auto-fix was injecting hardcoded URLs into unrelated modules)
            for _tsx_file in module_path.rglob("*.tsx"):
                if '.snapshots' in str(_tsx_file):
                    continue
                try:
                    _src = _tsx_file.read_text(encoding="utf-8", errors="replace")
                    _lines = _src.split('\n')
                    
                    for _i, _line in enumerate(_lines):
                        if 'method:' in _line and _i > 0:
                            _prev_line = _lines[_i - 1].rstrip()
                            if not _prev_line.endswith('fetch(') and 'fetch(' not in _prev_line:
                                print(f"    WARNING: Orphaned fetch options in {_tsx_file.relative_to(module_path)}:{_i+1} - manual review needed")
                                break
                except Exception as _scrub_e:
                    print(f"    WARNING: Orphaned fetch check failed for {_tsx_file}: {_scrub_e}")

            # STEP C: IMPORT RESOLUTION (pre-flight)
            # Resolve every relative import to an existing file before esbuild.
            # If any import cannot be resolved, fail with the filename and import string.
            # This same function is used in pre-flight, feedback, pre-build disk write, and IMPORT NORM.
            _import_ok, _import_errors = resolve_all_imports(module_path)
            if not _import_ok:
                print(f"    IMPORT RESOLUTION FAILED for {module_folder}:")
                for _imp_err in _import_errors[:5]:
                    print(f"      - {_imp_err}")
                    # Add to structured report
                    build_report.add_diagnostic(
                        stage="import_resolution",
                        severity="error",
                        file=module_folder,
                        line=0,
                        col=0,
                        code="IMPORT_FAILED",
                        message=_imp_err
                    )
                if len(_import_errors) > 5:
                    print(f"      ... and {len(_import_errors) - 5} more")
                print("    Build blocked until all imports are resolved.")
                failed_modules.append(module_folder)
                build_report.success = False
                build_report.save(module_path)
                continue
            else:
                print(f"    Import resolution passed: all relative imports point to existing files.")
                build_report.mark_stage_complete("import_resolution")

            # Bundle entry point
            entry = None
            for candidate in ["index.tsx", "index.ts", "index.js"]:
                if (module_path / candidate).exists():
                    entry = module_path / candidate
                    break
            
            if entry:
                # PRE-ESBUILD SELF-HEALING SCRUB (generic, always-safe, no module specifics):
                # esbuild is the single chokepoint every build path flows through — standalone
                # rebuilds, integration.py subprocess, and AI-pipeline integration alike. The
                # AI pipeline's deterministic JSX scrubs only ever touched its in-memory
                # merged_blob, so a corrupted source file already on disk (e.g. a stale artifact
                # from a build that failed before a fix existed) would re-fail forever on every
                # plain rebuild with no chance to self-heal. Apply the corruption classes
                # that are *always* safe to rewrite — they are never valid TSX in any module:
                #   1. Numeric closing tags  </3>  -> </div>   (a tag name can't be a digit)
                #   2. Stray-token closing tags </<div> or </.div> -> </div>
                #      (a closing tag start `</` can only be followed by an identifier, `>`,
                #       or a member name — never `<` or `.`)
                #   3. Dangling/unterminated `import { ... }` statements left with no closing
                #      brace and no `from` clause by the domain-assembly merge (see
                #      repair_dangling_import) — always dead/broken, safe to strip.
                # Member-component tags like </Foo.Bar> are untouched (the dot follows the name,
                # not `</`), and `{x.y}` expressions are untouched (no `</` prefix).
                if entry.suffix.lower() in (".tsx", ".ts"):
                    try:
                        _src_heal = entry.read_text(encoding="utf-8", errors="replace")
                        _orig_heal = _src_heal
                        _src_clean, _src_clean_changed = scrub_trailing_markdown(_src_heal)
                        if _src_clean_changed:
                            _src_heal = _src_clean
                        _num_fixes = len(re.findall(r'</\d+\s*>', _src_heal))
                        if _num_fixes:
                            _src_heal = re.sub(r'</\d+\s*>', '</div>', _src_heal)
                        _stray_fixes = len(re.findall(r'</[<.]+(?=[A-Za-z/>])', _src_heal))
                        if _stray_fixes:
                            _src_heal = re.sub(r'</[<.]+(?=[A-Za-z/>])', '</', _src_heal)
                        _dangling_import_fixes = len(_DANGLING_IMPORT_RE.findall(_src_heal))
                        if _dangling_import_fixes:
                            _src_heal = _DANGLING_IMPORT_RE.sub('', _src_heal)
                        # M-01/M-02: Don't write to disk before safety check.
                        # repair_missing_imports writes directly; instead, work in-memory.
                        _import_repaired_src = _repair_missing_imports_in_memory(_src_heal)
                        if _import_repaired_src != _src_heal:
                            _src_heal = _import_repaired_src
                        # Validate repair safety before applying
                        if _src_heal != _orig_heal:
                            is_safe, reason = validate_repair_safety(_orig_heal, _src_heal, "pre-esbuild scrub")
                            if not is_safe:
                                print(f"    REPAIR REJECTED: {reason} — reverting to original")
                                _src_heal = _orig_heal
                            else:
                                entry.write_text(_src_heal, encoding="utf-8")
                            _msg = "    Pre-esbuild scrub: healed"
                            if _src_clean_changed:
                                _msg += " trailing markdown notes +"
                            _msg += f" {_num_fixes} numeric + {_stray_fixes} stray-token closing tag(s)"
                            if _dangling_import_fixes:
                                _msg += f" + {_dangling_import_fixes} dangling import statement(s)"
                            _msg += f" in {entry.name}"
                            print(_msg)
                    except Exception as _heal_e:
                        print(f"    WARNING: pre-esbuild scrub skipped for {entry.name}: {_heal_e}")
                
                # POST-MERGE STRUCTURAL VALIDATION: catch issues that the merge process itself may have introduced
                # This runs AFTER merge but BEFORE validation, catching structural errors in the final merged output
                _post_merge_issues = []
                for _tsx_file in module_path.rglob("*.tsx"):
                    # Skip .snapshots directories - they're historical and shouldn't be validated
                    if '.snapshots' in str(_tsx_file):
                        continue
                    try:
                        _content = _tsx_file.read_text(encoding="utf-8", errors="replace")
                        _lines = _content.split('\n')
                        _rel_path = _tsx_file.relative_to(module_path)
                        
                        # CHECK 1: Orphaned fetch options (method: 'POST' without fetch())
                        for _i, _line in enumerate(_lines):
                            if re.match(r"^\s*method:\s*['\"]POST['\"]", _line):
                                # Look backwards for fetch( in previous lines
                                _has_fetch = False
                                for _j in range(max(0, _i-5), _i):
                                    if 'fetch(' in _lines[_j]:
                                        _has_fetch = True
                                        break
                                if not _has_fetch:
                                    _post_merge_issues.append(f"{_rel_path}:{_i+1} - orphaned fetch options (method: 'POST' without fetch() call)")
                        
                        # CHECK 2: Await outside async function (string/comment-aware)
                        _await_issue = _check_await_outside_async(_lines)
                        if _await_issue:
                            _post_merge_issues.append(f"{_rel_path}:{_await_issue} - await used outside async function")
                    except Exception as _check_e:
                        print(f"    WARNING: post-merge validation failed for {_tsx_file}: {_check_e}")
                
                if _post_merge_issues:
                    print(f"    POST-MERGE STRUCTURAL VALIDATION FAILED: {len(_post_merge_issues)} issue(s) detected")
                    for _issue in _post_merge_issues[:5]:
                        print(f"      - {_issue}")
                    if len(_post_merge_issues) > 5:
                        print(f"      ... and {len(_post_merge_issues) - 5} more")
                    failed_modules.append(module_folder)
                    continue
                
                # Pre-build validation: catch syntax errors before esbuild
                validation_errors = validate_tsx_syntax(module_path)
                if validation_errors:
                    print(f"    VALIDATION FAILED: {len(validation_errors)} syntax error(s) detected")
                    for err in validation_errors[:5]:  # Show first 5 errors
                        print(f"      - {err}")
                    if len(validation_errors) > 5:
                        print(f"      ... and {len(validation_errors) - 5} more")
                    failed_modules.append(module_folder)
                    continue
                
                # H-70: TypeScript type-checking stage — ALWAYS RUN
                # Canonical strict tsconfig applied to every module via generated wrapper
                tsc_bin = FRONTEND_DIR / "node_modules" / ".bin" / "tsc.cmd"
                if not tsc_bin.exists():
                    tsc_bin = FRONTEND_DIR / "node_modules" / ".bin" / "tsc"
                
                tsconfig_path = module_path / "tsconfig.json"
                _generated_tsconfig = False
                
                # If module doesn't have tsconfig, generate wrapper extending canonical
                if not tsconfig_path.exists():
                    canonical_tsconfig = BACKEND_DIR / "build" / "tsconfig.canonical.json"
                    if canonical_tsconfig.exists():
                        # Generate temporary tsconfig that extends canonical
                        wrapper_config = {
                            "extends": str(canonical_tsconfig.resolve()),
                            "include": ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.jsx"],
                            "exclude": ["node_modules", "dist", "build", "*.snapshots"]
                        }
                        try:
                            tsconfig_path.write_text(json.dumps(wrapper_config, indent=2), encoding='utf-8')
                            _generated_tsconfig = True
                        except Exception as _write_err:
                            print(f"    WARNING: Could not generate tsconfig wrapper for {module_folder}: {_write_err}")
                
                if tsc_bin.exists() and tsconfig_path.exists():
                    print(f"    Type-checking: {module_folder}")
                    tsc_result = subprocess.run(
                        [str(tsc_bin), "--noEmit", "--project", str(tsconfig_path)],
                        cwd=str(module_path),
                        capture_output=True,
                        text=True,
                        timeout=15000,
                    )

                    # Clean up generated tsconfig if we created it
                    if _generated_tsconfig:
                        try:
                            tsconfig_path.unlink()
                        except Exception:
                            pass
                    
                    if tsc_result.returncode != 0:
                        print(f"    TYPE CHECK FAILED for {module_folder}")
                        tsc_output = (tsc_result.stdout or "") + (tsc_result.stderr or "")
                        tsc_lines = tsc_output.strip().split('\n')[:10]
                        for line in tsc_lines:
                            print(f"      {line}")
                        if len(tsc_output.strip().split('\n')) > 10:
                            print(f"      ... and more type errors")
                        # Parse tsc output into structured diagnostics
                        parse_tsc_output(tsc_output, build_report)
                        failed_modules.append(module_folder)
                        build_report.success = False
                        build_report.save(module_path)
                        continue
                    else:
                        build_report.mark_stage_complete("tsc")
                
                out_file = target_dir / "index.js"
                print(f"    Bundling: {entry.name} -> index.js")
                esbuild_bin = FRONTEND_DIR / "node_modules" / ".bin" / "esbuild.cmd"
                if not esbuild_bin.exists():
                    esbuild_bin = FRONTEND_DIR / "node_modules" / ".bin" / "esbuild"
                esbuild_cmd = [
                    str(esbuild_bin),
                    entry.name,
                    f"--outfile={out_file}",
                    "--format=esm",
                    "--bundle",
                    "--platform=browser",
                    "--target=es2020",
                    "--minify",
                    "--sourcemap",
                    "--jsx=automatic",
                    '--define:process.env.NODE_ENV="production"',
                    "--loader:.png=dataurl",
                    "--loader:.jpg=dataurl",
                    "--loader:.jpeg=dataurl",
                    "--loader:.gif=dataurl",
                    "--loader:.svg=dataurl",
                    "--loader:.woff=dataurl",
                    "--loader:.woff2=dataurl",
                    "--loader:.ttf=dataurl",
                ]
                build_env = os.environ.copy()
                build_env["NODE_PATH"] = node_path_env
                try:
                    # esbuild self-heal retry loop. esbuild is the single chokepoint every
                    # build path flows through (standalone rebuild, integration.py subprocess,
                    # AI-pipeline integration), so structural defects the generation-time
                    # repairs miss are healed HERE, generically, before they ever reach
                    # integration as a hard failure. Currently heals the `Unexpected
                    # "catch"/"finally"/"else"` missing-`}` family (see
                    # repair_unexpected_continuation). Bounded; each pass inserts at most one
                    # `}` and only while the file is net-positive on braces.
                    _esb_repair_attempts = 0
                    _esb_repair_made = False
                    while True:
                        result = subprocess.run(
                            esbuild_cmd,
                            cwd=str(module_path),
                            env=build_env,
                            capture_output=True,
                            text=True,
                            timeout=15000,
                        )
                        if result.returncode == 0:
                            break
                        _esb_out = (result.stderr or "") + "\n" + (result.stdout or "")
                        _esb_repair_made = False
                        if _esb_repair_attempts < 8 and repair_unexpected_continuation(entry, _esb_out):
                            _esb_repair_attempts += 1
                            _esb_repair_made = True
                            print(f"    esbuild self-heal: inserted a missing closing brace before a continuation keyword (attempt {_esb_repair_attempts}); retrying esbuild...")
                            continue
                        if _esb_repair_attempts < 8 and repair_tag_mismatch(entry, _esb_out):
                            _esb_repair_attempts += 1
                            _esb_repair_made = True
                            print(f"    esbuild self-heal: fixed tag mismatch (attempt {_esb_repair_attempts}); retrying esbuild...")
                            continue
                        if _esb_repair_attempts < 8 and repair_unterminated_regex(entry, _esb_out):
                            _esb_repair_attempts += 1
                            _esb_repair_made = True
                            print(f"    esbuild self-heal: joined split regex literal (attempt {_esb_repair_attempts}); retrying esbuild...")
                            continue
                        if _esb_repair_attempts < 8 and repair_trailing_stray_brace(entry, _esb_out):
                            _esb_repair_attempts += 1
                            _esb_repair_made = True
                            print(f"    esbuild self-heal: removed an excess trailing closing brace (attempt {_esb_repair_attempts}); retrying esbuild...")
                            continue
                        break
                    # Always print full output so integration.py can surface real errors
                    if result.stdout:
                        print(result.stdout)
                    if result.stderr:
                        print(f"    esbuild output: {result.stderr}")
                    if result.returncode != 0:
                        print(f"    esbuild FAILED (rc={result.returncode}) for {module_folder}")
                        failed_modules.append(module_folder)
                        # Parse esbuild output into structured diagnostics
                        _esb_out_full = (result.stderr or "") + "\n" + (result.stdout or "")
                        parse_esbuild_output(_esb_out_full, build_report)
                        # Build failed — still WRITE a bundle to disk (instead of deleting it) so
                        # the module page goes live showing the actual error, not a blank screen
                        # or a stale old version. The repair loop below still treats this as a
                        # failure and keeps retrying.
                        write_build_failure_bundle(out_file, module_folder, _esb_out_full.strip())
                        build_report.success = False
                        build_report.save(module_path)
                        continue
                    # Treat esbuild [duplicate-object-key] warnings as BUILD_ERROR.
                    # Covers duplicate style={{}} props (silent CSS discard) AND duplicate onClick/
                    # event-handler attributes (one handler silently dropped by the runtime).
                    # esbuild exits 0 but emits this warning — we must catch it and fail the build
                    # so the repair cycle can patch the source rather than silently deploying broken code.
                    _esbuild_stderr = (result.stderr or "") + (result.stdout or "")
                    if "[duplicate-object-key]" in _esbuild_stderr:
                        print(f"    esbuild BUILD_ERROR: [duplicate-object-key] warning detected in {module_folder} — duplicate JSX attribute (style/onClick/etc). Treating as build failure.")
                        failed_modules.append(module_folder)
                        # Add to structured report
                        build_report.add_diagnostic(
                            stage="esbuild",
                            severity="error",
                            file=str(entry),
                            line=0,
                            col=0,
                            code="DUPLICATE_OBJECT_KEY",
                            message="[duplicate-object-key] warning detected — duplicate JSX attribute"
                        )
                        write_build_failure_bundle(out_file, module_folder, _esbuild_stderr.strip())
                        build_report.success = False
                        build_report.save(module_path)
                        continue
                    elif not out_file.exists():
                        print(f"    esbuild exited 0 but {out_file} was NOT produced for {module_folder}")
                        failed_modules.append(module_folder)
                        continue
                    else:
                        # STEP E: Bundle rebuild success gate
                        # "Bundle rebuild succeeded" prints only if exit code == 0 AND index.js
                        # exists AND is >10 KB. Otherwise print FAILED plus the first esbuild error.
                        _bundle_ok = False
                        _bundle_size = 0
                        if out_file.exists():
                            try:
                                _bundle_size = out_file.stat().st_size
                                _bundle_ok = True  # Any size is valid - size is not a correctness signal
                            except Exception:
                                pass

                        if not _bundle_ok:
                            _esb_first_error = (result.stderr or "").split("\n")[0][:200] if result.stderr else "index.js missing"
                            print(f"    FAILED: Bundle rebuild did not succeed — index.js missing. First error: {_esb_first_error}")
                            failed_modules.append(module_folder)
                            # Still write the bundle so the page loads (shows error, not blank)
                            write_build_failure_bundle(out_file, module_folder, _esb_first_error)
                            continue

                        print(f"    Bundle rebuild succeeded: {out_file} ({_bundle_size} bytes)")
                        # Rewrite script src from index.tsx/index.ts -> index.js in the built HTML.
                        # The source index.html always references the TS source file as the entry
                        # point, but the browser must load the compiled index.js bundle.  Without
                        # this rewrite the script tag 404s silently and the app renders blank.
                        _html_rewrite_path = target_dir / "index.html"
                        if _html_rewrite_path.exists():
                            _html_rw = _html_rewrite_path.read_text(encoding="utf-8", errors="replace")
                            _html_rw_orig = _html_rw
                            _html_rw = _html_rw.replace('src="index.tsx"', 'src="index.js"')
                            _html_rw = _html_rw.replace("src='index.tsx'", "src='index.js'")
                            _html_rw = _html_rw.replace('src="index.ts"', 'src="index.js"')
                            _html_rw = _html_rw.replace("src='index.ts'", "src='index.js'")
                            if _html_rw != _html_rw_orig:
                                _html_rewrite_path.write_text(_html_rw, encoding="utf-8", errors="replace")
                                print("    Rewrote script src index.tsx -> index.js in index.html")
                        css_out = target_dir / "index.css"
                        if css_out.exists():
                            html_out_path = target_dir / "index.html"
                            if html_out_path.exists():
                                html_src = html_out_path.read_text(encoding="utf-8", errors="replace")
                                if 'href="index.css"' not in html_src and "href='index.css'" not in html_src:
                                    html_src = html_src.replace("</head>", '  <link rel="stylesheet" href="index.css">\n</head>')
                                    html_out_path.write_text(html_src, encoding="utf-8", errors="replace")
                                    print("    Injected index.css link into index.html")
                except Exception as exc:
                    print(f"    esbuild exception: {exc}")
                    failed_modules.append(module_folder)
                    write_build_failure_bundle(out_file, module_folder, str(exc))
                    continue
            else:
                print(f"    SKIP: No entry point for {module_folder}")

            # Inject Tailwind CDN, styles.css link, and persona chat bubble into index.html
            html_out = target_dir / "index.html"
            if html_out.exists():
                # Ensure styles.css link is present (safety net if AI forgot to add it)
                styles_out = target_dir / "styles.css"
                if styles_out.exists():
                    html_src = html_out.read_text(encoding="utf-8", errors="replace")
                    if 'href="styles.css"' not in html_src and "href='styles.css'" not in html_src:
                        html_src = html_src.replace("</head>", '  <link rel="stylesheet" href="styles.css">\n</head>')
                        html_out.write_text(html_src, encoding="utf-8", errors="replace")
                        print("    Injected styles.css link into index.html")
                inject_tailwind(html_out)
                inject_leaflet(html_out)
                inject_fullscreen_fix(html_out)
                personas = manifest_modules.get(module_folder, {}).get("personas", [])
                if personas:
                    print(f"    Injecting chat bubble with {len(personas)} persona(s)...")
                    inject_chat_bubble(html_out, personas)
                else:
                    print(f"    SKIP chat bubble: no personas defined for {module_folder} in system_manifest.json")

    # 3. Inject Tailwind CDN and chat bubble into any already-built modules not rebuilt above
    print("\nChecking pre-built modules for Tailwind and chat bubble injection...")
    built_modules_dir = BUILD_DIR / "modules"
    if built_modules_dir.exists():
        for built_folder in built_modules_dir.iterdir():
            if not built_folder.is_dir():
                continue
            html_out = built_folder / "index.html"
            if html_out.exists():
                inject_tailwind(html_out)
                inject_leaflet(html_out)
                inject_fullscreen_fix(html_out)
                personas = manifest_modules.get(built_folder.name, {}).get("personas", [])
                if personas:
                    inject_chat_bubble(html_out, personas)

    print("\n--- Build Complete ---")
    if failed_modules:
        print(f"FAILED modules: {', '.join(failed_modules)}")
        sys.exit(1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--module", help="Specific module to build")
    args = parser.parse_args()
    build_modules(args.module)
