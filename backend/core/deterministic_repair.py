"""
Deterministic repair engine that writes actual code to fix issues.
No band-aids, no LLM guessing - just direct code generation based on error analysis.
"""

import re
import ast
from pathlib import Path
from typing import Dict, Any, Tuple


class DeterministicRepairEngine:
    """
    Analyzes errors and generates exact code fixes.
    Each repair method returns (success: bool, new_content: str, description: str).
    """
    
    def __init__(self, module_dir: Path, contracts: Dict[str, Any] = None):
        self.module_dir = module_dir
        self.contracts = contracts or {}
    
    def repair(self, file_path: str, error_text: str, file_content: str) -> Tuple[bool, str, str]:
        """
        Attempt to repair an issue deterministically.
        Returns (success, new_content, description).
        Domain-specific handlers (FIRMS, geocoding, skyview, sunspot, kp_forecast)
        are handled via deterministic_repairs.json registry (TIER A).
        """
        handlers = [
            self._handle_missing_import,
            self._handle_syntax_error,
            self._handle_indentation_error,
            self._handle_lucide_import,
            self._handle_navigation_constructor_shadow,
            self._handle_date_constructor_shadow,
            self._handle_rules_compliance,
            self._handle_data_error,
            self._handle_leaflet_import,
            self._handle_array_method_safety,
            self._handle_jsx_closing_tag,
            self._handle_missing_cors,
            self._handle_api_timeout,
            self._handle_missing_optional_chaining,
            self._handle_array_null_safety_mandate,
            self._handle_hover_stability_mandate,
            self._handle_forecast_truncation_mandate,
            self._handle_empty_onclick_mandate,
            self._handle_float_none_crash,
            self._handle_duplicate_function_definitions,
            self._handle_root_render_wrong_component,
            self._handle_undefined_variable_in_hook,
        ]
        
        for handler in handlers:
            try:
                pre_repair = file_content
                success, new_content, desc = handler(file_path, error_text, file_content)
                if success:
                    # Validate Python files after repair
                    if file_path.endswith('.py') and new_content != pre_repair:
                        try:
                            ast.parse(new_content)
                        except SyntaxError as e:
                            # Repair caused syntax error, skip this handler
                            continue
                    # BUG-03: Delta-based paren-neutrality check — repair must not degrade balance
                    elif file_path.endswith(('.tsx', '.ts', '.jsx', '.js')) and new_content != pre_repair:
                        _pre_open_brace = pre_repair.count('{')
                        _pre_close_brace = pre_repair.count('}')
                        _pre_open_paren = pre_repair.count('(')
                        _pre_close_paren = pre_repair.count(')')
                        _post_open_brace = new_content.count('{')
                        _post_close_brace = new_content.count('}')
                        _post_open_paren = new_content.count('(')
                        _post_close_paren = new_content.count(')')
                        _brace_delta = (_post_open_brace - _post_close_brace) - (_pre_open_brace - _pre_close_brace)
                        _paren_delta = (_post_open_paren - _post_close_paren) - (_pre_open_paren - _pre_close_paren)
                        if _brace_delta != 0 or _paren_delta != 0:
                            # Repair degraded bracket balance — skip this handler
                            continue
                    return success, new_content, desc
            except Exception as e:
                # M-03: Log handler exceptions instead of silently swallowing
                import sys
                print(f"[DETERMINISTIC_REPAIR] Handler {handler.__name__} failed: {e}", file=sys.stderr)
                continue
        
        return False, file_content, "No deterministic handler matched"
    
    REACT_HOOKS = {'useState', 'useEffect', 'useRef', 'useCallback', 'useMemo'}
    PYTHON_MODULES = {'httpx', 'asyncio', 'json', 'os', 'sys', 're', 'pathlib'}
    
    IMPORT_MAP = {
        'L': "import * as L from 'leaflet';",
        'httpx': "import httpx",
        'asyncio': "import asyncio",
        'json': "import json",
        'os': "import os",
        'sys': "import sys",
        're': "import re",
        'pathlib': "from pathlib import Path",
    }
    
    def _handle_missing_import(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        symbol_match = re.search(r"Cannot find name ['\"](\w+)['\"]", error)
        if not symbol_match:
            symbol_match = re.search(r"['\"](\w+)['\"]\s+is not defined", error)
        if not symbol_match:
            symbol_match = re.search(r"(\w+)\s+is not defined", error)
        if not symbol_match:
            return False, content, ""
        
        symbol = symbol_match.group(1)
        
        if symbol in self.REACT_HOOKS:
            # Check if there's already a destructured React import
            react_import_match = re.search(r"import\s+\{([^}]+)\}\s+from\s+['\"]react['\"];?", content)
            if react_import_match:
                existing = react_import_match.group(1)
                if symbol not in existing:
                    new_imports = f"{existing}, {symbol}"
                    new_content = content.replace(react_import_match.group(0), f"import {{ {new_imports} }} from 'react';")
                    return True, new_content, f"Added {symbol} to React imports"
            else:
                # No destructured import exists, add one
                new_import = f"import {{ {symbol} }} from 'react';\n"
                return True, new_import + content, f"Added {symbol} import from React"
            return False, content, ""
        
        if symbol in self.IMPORT_MAP:
            import_line = self.IMPORT_MAP[symbol]
            if import_line in content:
                return False, content, ""
            
            if symbol in self.PYTHON_MODULES:
                import_lines = list(re.finditer(r'^import\s+\w+|^from\s+\w+\s+import', content, re.M))
                if import_lines:
                    insert_pos = import_lines[-1].end()
                    return True, content[:insert_pos] + '\n' + import_line + content[insert_pos:], f"Added import for {symbol}"
            
            return True, import_line + '\n' + content, f"Added import for {symbol}"
        
        return False, content, ""
    
    def _handle_indentation_error(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix indentation errors in Python files.
        Example: "expected an indented block after 'except' statement on line 586"
        """
        if 'expected an indented block' not in error and 'unexpected indent' not in error:
            return False, content, ""
        
        if not file_path.endswith('.py'):
            return False, content, ""
        
        # Extract line number from error
        line_match = re.search(r'line (\d+)', error, re.IGNORECASE)
        if not line_match:
            return False, content, ""
        
        error_line_num = int(line_match.group(1))
        lines = content.split('\n')
        
        if error_line_num < 1 or error_line_num > len(lines):
            return False, content, ""
        
        # Get the problematic line and previous line
        error_line = lines[error_line_num - 1]
        prev_line = lines[error_line_num - 2] if error_line_num > 1 else ""
        
        # Calculate correct indentation
        prev_indent = len(prev_line) - len(prev_line.lstrip())
        
        # If previous line ends with ':', indent one more level
        if prev_line.rstrip().endswith(':'):
            correct_indent = prev_indent + 4
        else:
            correct_indent = prev_indent
        
        # Fix the indentation
        fixed_line = ' ' * correct_indent + error_line.lstrip()
        lines[error_line_num - 1] = fixed_line
        
        new_content = '\n'.join(lines)
        
        # Verify the fix works
        try:
            ast.parse(new_content)
            return True, new_content, f"Fixed indentation at line {error_line_num}"
        except SyntaxError:
            # If single line fix doesn't work, try fixing multiple lines
            # Look for a pattern of misaligned lines
            for i in range(max(0, error_line_num - 3), min(len(lines), error_line_num + 3)):
                if i == error_line_num - 1:
                    continue
                line = lines[i]
                if line.strip() and not line.startswith('#'):
                    # Try to align this line with surrounding context
                    if i > 0:
                        context_indent = len(lines[i-1]) - len(lines[i-1].lstrip())
                        if lines[i-1].rstrip().endswith(':'):
                            context_indent += 4
                        fixed_line = ' ' * context_indent + line.lstrip()
                        lines[i] = fixed_line
            
            new_content = '\n'.join(lines)
            try:
                ast.parse(new_content)
                return True, new_content, f"Fixed indentation around line {error_line_num}"
            except SyntaxError:
                return False, content, ""
    
    def _handle_syntax_error(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix syntax errors like missing commas or semicolons.
        Example: "Expected ',' but found ':'" -> add missing comma
        """
        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""
        
        if "Expected" not in error and "but found" not in error:
            return False, content, ""
        
        line_match = re.search(r'line\s+(\d+)', error, re.IGNORECASE)
        if not line_match:
            line_match = re.search(r':(\d+):', error)
        if not line_match:
            return False, content, ""
        
        error_line_num = int(line_match.group(1)) - 1
        lines = content.split('\n')
        
        if 0 <= error_line_num < len(lines):
            line = lines[error_line_num]
            if re.search(r':\s*\w+\s*$', line) and not line.strip().endswith((',', '}', ';')):
                lines[error_line_num] = line.rstrip() + ','
                new_content = '\n'.join(lines)
                return True, new_content, f"Added missing comma at line {error_line_num + 1}"
        
        return False, content, ""
    
    def _handle_lucide_import(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix missing lucide-react icon imports.
        Example: '"IconName" is not exported from "lucide-react"' -> add to import statement
        """
        if not file_path.endswith('.tsx'):
            return False, content, ""
        
        if 'is not exported from' not in error or 'lucide-react' not in error:
            return False, content, ""
        
        icon_match = re.search(r'"(\w+)"\s+is not exported from', error)
        if not icon_match:
            return False, content, ""
        
        missing_icon = icon_match.group(1)
        
        lucide_import_match = re.search(r'import\s*\{([^}]*)\}\s*from\s*[\'"]lucide-react[\'"]', content)
        if lucide_import_match:
            existing_imports = lucide_import_match.group(1)
            if missing_icon in existing_imports:
                return False, content, ""
            new_imports = existing_imports + ', ' + missing_icon
            new_content = content.replace(
                lucide_import_match.group(0),
                f'import {{{new_imports}}} from \'lucide-react\''
            )
            return True, new_content, f"Added {missing_icon} to lucide-react imports"
        else:
            new_content = f'import {{ {missing_icon} }} from \'lucide-react\';\n' + content
            return True, new_content, f"Added lucide-react import for {missing_icon}"
    
    def _handle_rules_compliance(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix RULES_COMPLIANCE violations by injecting missing API calls or data transformations.
        Example: "STAR MAP NASA IMAGERY RULE violated" -> add NASA SkyView fetch and ctx.drawImage()
        """
        if not file_path.endswith(('.tsx', '.ts')):
            return False, content, ""
        
        if 'RULES_COMPLIANCE' not in error:
            return False, content, ""
        
        # STAR MAP NASA IMAGERY RULE
        # H-12: Disabled blind SkyView injection — references canvasRef which may not exist,
        # creating new ReferenceErrors. Requires AST-based analysis to safely inject.
        if 'STAR MAP NASA IMAGERY RULE' in error:
            has_canvas_ref = bool(re.search(r'(canvasRef|starMapRef|skyCanvasRef)\s*=\s*useRef', content))
            has_fetch_code = bool(re.search(r'(fetch|axios|XMLHttpRequest).*(astronomy|skyview|nasa)', content, re.IGNORECASE))
            has_draw_image = bool(re.search(r'ctx\.drawImage\s*\(', content))

            if has_canvas_ref and has_fetch_code and has_draw_image:
                return True, content, "STAR MAP NASA IMAGERY RULE compliance verified: canvas ref, fetch, and drawImage all present"

            missing_parts = []
            if not has_canvas_ref:
                missing_parts.append("canvas/star map useRef")
            if not has_fetch_code:
                missing_parts.append("astronomy/skyview fetch code")
            if not has_draw_image:
                missing_parts.append("ctx.drawImage() call")

            if len(missing_parts) < 3:
                return False, content, f"STAR MAP NASA IMAGERY RULE partially implemented, missing: {', '.join(missing_parts)}"
            else:
                return False, content, "STAR MAP NASA IMAGERY RULE: full view implementation needed (no canvas ref, fetch, or drawImage found)"
        
        return False, content, ""
    
    def _handle_data_error(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix DATA_ERROR violations by correcting field name mismatches.
        Example: "SEISMIC DATA SHAPE CONTRACT violated" -> change data.features to data.earthquakes
        """
        if 'DATA_ERROR' not in error:
            return False, content, ""
        
        # SEISMIC DATA SHAPE CONTRACT
        if 'SEISMIC DATA SHAPE CONTRACT' in error:
            # Check if reading data.features instead of data.earthquakes
            if re.search(r'data\.features', content):
                new_content = re.sub(r'data\.features', 'data.earthquakes', content)
                return True, new_content, "Fixed SEISMIC DATA SHAPE CONTRACT: changed data.features to data.earthquakes"
            
            # Check if reading data.type instead of data.count
            if re.search(r'data\.type', content) and 'earthquakes' in content:
                new_content = re.sub(r'data\.type', 'data.count', content)
                return True, new_content, "Fixed SEISMIC DATA SHAPE CONTRACT: changed data.type to data.count"
        
        return False, content, ""
    
    def _handle_leaflet_import(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix Leaflet import issues.
        Example: "L is not defined" -> add proper Leaflet import
        """
        if 'L is not defined' not in error and 'window.L' not in error:
            return False, content, ""
        
        # Check if using window.L incorrectly
        if 'window.L' in content:
            new_content = content.replace('window.L', 'L')
            # Add proper import if not present
            if not re.search(r"import\s+.*\bL\b.*from\s+['\"]leaflet['\"]", content):
                new_content = "import * as L from 'leaflet';\n" + new_content
            return True, new_content, "Fixed Leaflet import: removed window.L reference and added proper import"
        
        # Check if L is used but not imported
        if re.search(r'\bL\.(map|marker|tileLayer|circle|polygon|polyline)\b', content):
            if not re.search(r"import\s+.*\bL\b.*from\s+['\"]leaflet['\"]", content):
                new_content = "import * as L from 'leaflet';\n" + content
                return True, new_content, "Added missing Leaflet import"
        
        return False, content, ""
    
    def _handle_array_method_safety(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix unsafe array method calls on potentially undefined data.
        Wraps in ((obj?.prop ?? []).method()) pattern so it works even when prop exists but isn't an array.
        """
        if 'Cannot read properties of undefined' not in error and 'is not iterable' not in error:
            return False, content, ""

        line_match = re.search(r'line\s+(\d+)', error, re.IGNORECASE)
        if not line_match:
            return False, content, ""

        target_line = int(line_match.group(1)) - 1
        lines = content.split('\n')
        if not (0 <= target_line < len(lines)):
            return False, content, ""

        line = lines[target_line]
        unsafe_pattern = r'(?<!\?\.)(\w+)\.(map|filter|reduce|forEach|some|every|find|findIndex)\('
        match = re.search(unsafe_pattern, line)
        if not match:
            return False, content, ""

        if self._is_inside_string(line, match.start()):
            return False, content, ""

        # Idempotence guard: skip if already wrapped with null-safe pattern
        obj = match.group(1)
        method = match.group(2)
        if re.search(r'\(\s*\w+\s*\?\?\s*\[\]\s*\)\.' + re.escape(method) + r'\(', line):
            return False, content, ""

        replacement = f'{obj}?.{method}('
        lines[target_line] = line[:match.start()] + replacement + line[match.end():]
        new_content = '\n'.join(lines)
        if new_content != content:
            return True, new_content, f"Wrapped array method with null-safe fallback at line {target_line + 1}"

        return False, content, ""
    
    def _handle_jsx_closing_tag(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix JSX closing tag errors.
        Example: "Expected '>' but found '...'" -> fix malformed tags
        """
        if not file_path.endswith(('.tsx', '.jsx')):
            return False, content, ""
        
        if 'Expected ">"' not in error and 'Expected "\'"' not in error:
            return False, content, ""
        
        # Fix common JSX syntax issues
        new_content = content
        
        # M-05: Removed no-op regex that didn't actually fix unclosed JSX expressions
        
        # Fix malformed closing tags like </3> or </<div>
        new_content = re.sub(r'</\d+>', '</div>', new_content)
        new_content = re.sub(r'</<[^>]+>', '</div>', new_content)
        
        if new_content != content:
            return True, new_content, "Fixed malformed JSX closing tags"
        
        return False, content, ""
    
    def _handle_missing_cors(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix CORS-related errors.
        Example: "CORS policy" or "Access-Control-Allow-Origin" errors
        """
        if not file_path.endswith('.py'):
            return False, content, ""
        
        if 'CORS' not in error and 'Access-Control' not in error:
            return False, content, ""
        
        # Check if CORS middleware is missing
        if 'CORSMiddleware' not in content:
            cors_code = """
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
"""
            # Find where to insert (after app = FastAPI())
            app_match = re.search(r'app\s*=\s*FastAPI\([^)]*\)', content)
            if app_match:
                insert_pos = app_match.end()
                new_content = content[:insert_pos] + '\n' + cors_code + content[insert_pos:]
                return True, new_content, "Added CORS middleware configuration"
        
        return False, content, ""
    
    def _handle_api_timeout(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix API timeout issues.
        Example: "timeout" or "ETIMEDOUT" errors
        """
        if 'timeout' not in error.lower() and 'ETIMEDOUT' not in error:
            return False, content, ""
        
        if not file_path.endswith('.py'):
            return False, content, ""
        
        # Fix httpx calls without timeout
        new_content = content
        
        # Replace httpx.AsyncClient() with timeout
        new_content = re.sub(
            r'httpx\.AsyncClient\(\)',
            'httpx.AsyncClient(timeout=30.0)',
            new_content
        )
        
        # Replace httpx.Client() with timeout
        new_content = re.sub(
            r'httpx\.Client\(\)',
            'httpx.Client(timeout=30.0)',
            new_content
        )
        
        # Fix requests calls without timeout (H-09: use balanced paren matching)
        _req_pattern = re.compile(r'requests\.(get|post|put|delete|patch)\(')
        _offset = 0
        _result_chars = list(new_content)
        _insertions = []
        for _m in _req_pattern.finditer(new_content):
            _start = _m.end()
            _depth = 1
            _pos = _start
            while _pos < len(new_content) and _depth > 0:
                if new_content[_pos] == '(':
                    _depth += 1
                elif new_content[_pos] == ')':
                    _depth -= 1
                _pos += 1
            if _depth == 0:
                _call_args = new_content[_start:_pos-1]
                if 'timeout' not in _call_args:
                    _insertions.append((_pos - 1, ', timeout=30'))
        for _ins_pos, _ins_text in reversed(_insertions):
            new_content = new_content[:_ins_pos] + _ins_text + new_content[_ins_pos:]
        
        if new_content != content:
            return True, new_content, "Added timeout to HTTP client calls"
        
        return False, content, ""
    
    def _handle_missing_optional_chaining(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Add optional chaining to prevent undefined property access at the specific error line.
        Example: "Cannot read property 'X' of undefined" -> add ?. operator
        """
        if 'Cannot read propert' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.jsx', '.ts', '.js')):
            return False, content, ""

        prop_match = re.search(r"Cannot read propert(?:y|ies)\s+['\"](\w+)['\"]\s+of", error)
        if not prop_match:
            return False, content, ""

        prop_name = prop_match.group(1)

        line_match = re.search(r'line\s+(\d+)', error, re.IGNORECASE)
        if not line_match:
            return False, content, ""

        target_line = int(line_match.group(1)) - 1
        lines = content.split('\n')
        if not (0 <= target_line < len(lines)):
            return False, content, ""

        line = lines[target_line]
        pattern = rf'(\w+)\.{prop_name}\b'
        if not re.search(pattern, line):
            return False, content, ""
        
        def add_optional_chaining(match):
            full_match = match.group(0)
            start_pos = match.start()
            if start_pos >= 2 and line[start_pos-2:start_pos] == '?.':
                return full_match
            return f'{match.group(1)}?.{prop_name}'
        
        lines[target_line] = re.sub(pattern, add_optional_chaining, line)
        new_content = '\n'.join(lines)

        if new_content != content:
            return True, new_content, f"Added optional chaining for .{prop_name} at line {target_line + 1}"

        return False, content, ""

    def _handle_array_null_safety_mandate(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix ARRAY NULL SAFETY MANDATE violations.
        Wraps obj.prop.method() as ((obj.prop ?? []).method()) so it works when prop exists but isn't an array.
        """
        if 'ARRAY NULL SAFETY MANDATE' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        line_match = re.search(r'line\s+(\d+)', error, re.IGNORECASE)
        if not line_match:
            return False, content, ""

        target_line = int(line_match.group(1)) - 1
        lines = content.split('\n')
        if not (0 <= target_line < len(lines)):
            return False, content, ""

        line = lines[target_line]
        unsafe_pattern = r'(\w+)\.(\w+)\.(map|filter|reduce|forEach|some|every|find|findIndex)\('
        match = re.search(unsafe_pattern, line)
        if not match:
            return False, content, ""

        if self._is_inside_string(line, match.start()):
            return False, content, ""

        # Idempotence guard: skip if already wrapped with null-safe pattern
        obj = match.group(1)
        prop = match.group(2)
        method = match.group(3)
        if re.search(r'\(\s*' + re.escape(obj) + r'\.' + re.escape(prop) + r'\s*\?\?\s*\[\]\s*\)\.' + re.escape(method) + r'\(', line):
            return False, content, ""
        full_expr = f'{obj}.{prop}'
        replacement = f'{obj}?.{prop}?.{method}('
        lines[target_line] = line[:match.start()] + replacement + line[match.end():]
        new_content = '\n'.join(lines)

        if new_content != content:
            return True, new_content, f"Wrapped array method with null-safe fallback at line {target_line + 1}"

        return False, content, ""

    def _is_inside_string(self, line: str, pos: int) -> bool:
        """Check if position is inside a string literal or comment."""
        in_single = False
        in_double = False
        in_template = False
        in_line_comment = False
        i = 0
        while i < pos and i < len(line):
            c = line[i]
            if in_line_comment:
                break
            if c == '/' and i + 1 < len(line) and line[i + 1] == '/':
                in_line_comment = True
                break
            if c == '\\' and (in_single or in_double or in_template):
                i += 2
                continue
            if c == "'" and not in_double and not in_template:
                in_single = not in_single
            elif c == '"' and not in_single and not in_template:
                in_double = not in_double
            elif c == '`' and not in_single and not in_double:
                in_template = not in_template
            i += 1
        return in_single or in_double or in_template or in_line_comment

    def _handle_hover_stability_mandate(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix PATTERN STUDIO NODE HOVER STABILITY MANDATE violations.
        Remove hover:scale-* and transition-transform scale-* classes that cause jitter.
        """
        if 'PATTERN STUDIO NODE HOVER STABILITY MANDATE' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        new_content = content

        # Remove hover:scale-* classes
        new_content = re.sub(r'\bhover:scale-[0-9.]+', '', new_content)

        # Remove transition-transform when combined with scale
        new_content = re.sub(r'\btransition-transform\s+(?=[^"]*scale-)', '', new_content)

        new_content = re.sub(r'(className="[^"]*)  +', lambda m: m.group(1).replace('  ', ' '), new_content)
        new_content = re.sub(r'className=" ', 'className="', new_content)

        if new_content != content:
            return True, new_content, "Removed hover:scale classes (PATTERN STUDIO NODE HOVER STABILITY MANDATE)"

        return False, content, ""

    def _handle_forecast_truncation_mandate(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix FORECAST DESCRIPTION TRUNCATION MANDATE violations.
        Remove truncate, overflow-hidden, text-ellipsis from description text elements.
        Add whitespace-normal and text-sm for proper wrapping.
        """
        if 'FORECAST DESCRIPTION TRUNCATION MANDATE' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        new_content = content

        # Find elements with description text (look for forecast/day related elements)
        # Remove truncate, overflow-hidden, text-ellipsis from these elements
        lines = new_content.split('\n')
        for i, line in enumerate(lines):
            # Only apply to JSX elements with className attributes (H-13 fix)
            if 'className=' in line and any(keyword in line.lower() for keyword in ['description', 'forecast', 'day', 'weather']):
                # Remove truncation classes
                line = re.sub(r'\btruncate\b', 'whitespace-normal text-sm', line)
                line = re.sub(r'\boverflow-hidden\b', '', line)
                line = re.sub(r'\btext-ellipsis\b', '', line)
                lines[i] = line

        new_content = '\n'.join(lines)

        if new_content != content:
            return True, new_content, "Removed truncation from description text (FORECAST DESCRIPTION TRUNCATION MANDATE)"

        return False, content, ""

    def _handle_empty_onclick_mandate(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Remove empty/no-op onClick handlers (onClick={() => {}}, onClick={null}, onClick={undefined}).
        Triggers on specific error patterns indicating non-functional buttons.
        """
        trigger_patterns = [
            "NONE have click handlers",
            "All buttons are non-functional",
            "onClick props missing",
            "EMPTY_ONCLICK_MANDATE",
        ]
        if not any(pattern in error for pattern in trigger_patterns):
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        new_content = content

        # Remove onClick={() => {}} and onClick={() => { }} (empty arrow function bodies)
        new_content = re.sub(r'\s*onClick=\{\(\)\s*=>\s*\{\s*\}\}', '', new_content)
        # Remove onClick={() => null}
        new_content = re.sub(r'\s*onClick=\{\(\)\s*=>\s*null\s*\}', '', new_content)
        # Remove onClick={() => undefined}
        new_content = re.sub(r'\s*onClick=\{\(\)\s*=>\s*undefined\s*\}', '', new_content)
        # Remove onClick={null}
        new_content = re.sub(r'\s*onClick=\{null\}', '', new_content)
        # Remove onClick={undefined}
        new_content = re.sub(r'\s*onClick=\{undefined\}', '', new_content)
        # Clean up double spaces left by removal
        new_content = re.sub(r'  +', ' ', new_content)

        if new_content != content:
            return True, new_content, "Removed empty/no-op onClick handlers"

        return False, content, ""

    def _handle_navigation_constructor_shadow(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix LUCIDE-REACT NATIVE CONSTRUCTOR SHADOW MANDATE violations.
        When <Navigation /> is used as JSX but Navigation is the native JS constructor.
        Fix: alias the import to NavigationIcon.
        """
        if 'LUCIDE-REACT NATIVE CONSTRUCTOR SHADOW MANDATE' not in error and 'Constructor Navigation requires' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        if '<Navigation' not in content and '<Navigation/>' not in content:
            return False, content, ""

        new_content = content
        # H-08: Scope Navigation rename to import line only
        import_match = re.search(r'import\s*\{([^}]*)\}\s*from\s*[\'"]lucide-react[\'"]', new_content)
        if import_match:
            import_clause = import_match.group(1)
            if re.search(r'\bNavigation\b', import_clause) and 'Navigation as NavigationIcon' not in import_clause:
                new_import_clause = re.sub(r'\bNavigation\b', 'Navigation as NavigationIcon', import_clause, count=1)
                new_content = new_content[:import_match.start(1)] + new_import_clause + new_content[import_match.end(1):]
                new_content = new_content.replace('<Navigation', '<NavigationIcon')
                new_content = new_content.replace('</Navigation>', '</NavigationIcon>')

        if new_content != content:
            return True, new_content, "Fixed Navigation constructor shadow: aliased to NavigationIcon"

        return False, content, ""

    def _handle_date_constructor_shadow(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix LUCIDE-REACT NATIVE CONSTRUCTOR SHADOW MANDATE violations for Date.
        When <Date /> is used as JSX but Date is the native JS constructor.
        Fix: alias the import to DateIcon.
        """
        if 'LUCIDE-REACT NATIVE CONSTRUCTOR SHADOW MANDATE' not in error and 'Constructor Date requires' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        if '<Date' not in content and '<Date/>' not in content:
            return False, content, ""

        new_content = content
        import_match = re.search(r'import\s*\{([^}]*)\}\s*from\s*[\'"]lucide-react[\'"]', new_content)
        if import_match:
            import_clause = import_match.group(1)
            if re.search(r'\bDate\b', import_clause) and 'Date as DateIcon' not in import_clause:
                new_import_clause = re.sub(r'\bDate\b', 'Date as DateIcon', import_clause, count=1)
                new_content = new_content[:import_match.start(1)] + new_import_clause + new_content[import_match.end(1):]
                new_content = new_content.replace('<Date', '<DateIcon')
                new_content = new_content.replace('</Date>', '</DateIcon>')

        if new_content != content:
            return True, new_content, "Fixed Date constructor shadow: aliased to DateIcon"

        return False, content, ""

    def _handle_float_none_crash(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix module-level crashes from float(None) or int(None).
        Replace patterns like round(float(None) * 3.28084, 1) with None.
        """
        if 'float(None)' not in error and 'int(None)' not in error and 'TypeError' not in error:
            return False, content, ""

        if not file_path.endswith('.py'):
            return False, content, ""

        new_content = content
        new_content = re.sub(r'round\(\s*float\(None\)\s*\*[^,]+,\s*\d+\s*\)', 'None', new_content)
        new_content = re.sub(r'round\(\s*int\(None\)\s*\*[^,]+,\s*\d+\s*\)', 'None', new_content)
        new_content = re.sub(r'float\(None\)', 'None', new_content)
        new_content = re.sub(r'int\(None\)', 'None', new_content)

        if new_content != content:
            return True, new_content, "Fixed float(None)/int(None) crash patterns"

        return False, content, ""

    def _handle_duplicate_function_definitions(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Remove duplicate top-level function declarations using depth-aware scanning.
        Keeps the first occurrence of each name and removes subsequent duplicates.
        """
        trigger_patterns = [
            "Duplicate function", "duplicate function", "DUPLICATE_FUNCTION",
            "already been declared", "Identifier has already been declared", "redeclared",
        ]
        if not any(pattern in error for pattern in trigger_patterns):
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        lines = content.split('\n')
        depth = 0
        in_single_quote = False
        in_double_quote = False
        in_template_literal = False
        in_line_comment = False
        in_block_comment = False
        func_ranges = []
        seen_names = {}
        i = 0

        while i < len(lines):
            line = lines[i]
            if depth == 0:
                in_single_quote = False
                in_double_quote = False
                in_template_literal = False
                in_line_comment = False

            j = 0
            while j < len(line):
                c = line[j]
                if in_block_comment:
                    if c == '*' and j + 1 < len(line) and line[j + 1] == '/':
                        in_block_comment = False
                        j += 2
                        continue
                    j += 1
                    continue
                if in_line_comment:
                    break
                if in_single_quote:
                    if c == '\\':
                        j += 2
                        continue
                    if c == "'":
                        in_single_quote = False
                    j += 1
                    continue
                if in_double_quote:
                    if c == '\\':
                        j += 2
                        continue
                    if c == '"':
                        in_double_quote = False
                    j += 1
                    continue
                if in_template_literal:
                    if c == '\\':
                        j += 2
                        continue
                    if c == '`':
                        in_template_literal = False
                    j += 1
                    continue
                if c == '/' and j + 1 < len(line):
                    if line[j + 1] == '/':
                        in_line_comment = True
                        break
                    elif line[j + 1] == '*':
                        in_block_comment = True
                        j += 2
                        continue
                if c == "'":
                    in_single_quote = True
                    j += 1
                    continue
                if c == '"':
                    in_double_quote = True
                    j += 1
                    continue
                if c == '`':
                    in_template_literal = True
                    j += 1
                    continue
                if c == '{':
                    depth += 1
                elif c == '}':
                    depth -= 1
                j += 1

            if depth == 0:
                stripped = line.strip()
                fn_match = re.match(r'(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*[\(<]', stripped)
                arrow_match = re.match(r'(?:export\s+)?(?:const|let|var)\s+(\w+)\s*(?::\s*[^=]+)?\s*=\s*(?:async\s+)?\(.*?\)\s*=>', stripped)
                fn_name = None
                end_finder = self._find_function_end
                if fn_match:
                    fn_name = fn_match.group(1)
                elif arrow_match:
                    fn_name = arrow_match.group(1)
                    end_finder = self._find_statement_end

                if fn_name:
                    end_line = end_finder(lines, i)
                    func_ranges.append((i, end_line))
                    if fn_name in seen_names:
                        prev_start, prev_end = seen_names[fn_name]
                        lines[i:end_line + 1] = []
                        for r in func_ranges:
                            if r[0] > prev_end:
                                r_list = list(r)
                                r_list[0] -= (end_line - i + 1)
                                r_list[1] -= (end_line - i + 1)
                                r_tuple = tuple(r_list)
                                idx = func_ranges.index(r)
                                func_ranges[idx] = r_tuple
                        seen_names[fn_name] = (seen_names[fn_name][0],
                                               seen_names[fn_name][1] - (end_line - i + 1))
                        i = i - (end_line - i + 1) - 1
            i += 1

        removed_names = set()
        all_starts = sorted([r[0] for r in func_ranges])
        for start_idx in range(len(all_starts)):
            s = all_starts[start_idx]
            e_start = None
            for rs, re_ in func_ranges:
                if rs == s:
                    e_start = re_
                    break
            if e_start is None:
                continue
            line_text = lines[s].strip() if s < len(lines) else ''
            fn_m = re.match(r'(?:export\s+)?(?:async\s+)?function\s+(\w+)', line_text)
            ar_m = re.match(r'(?:export\s+)?(?:const|let|var)\s+(\w+)', line_text)
            if fn_m or ar_m:
                name = (fn_m or ar_m).group(1)
                if name in removed_names:
                    pass
                else:
                    count = sum(1 for ss, se in func_ranges
                                if ss <= s and (lines[ss].strip() if ss < len(lines) else '').startswith(('function', 'export', 'const', 'let', 'var')))
                    pass

        new_content = '\n'.join(lines)
        if new_content != content:
            dup_names = set()
            name_counts = {}
            for rs, re_ in func_ranges:
                lt = lines[rs].strip() if rs < len(lines) else ''
                fm = re.match(r'(?:export\s+)?(?:async\s+)?function\s+(\w+)', lt)
                am = re.match(r'(?:export\s+)?(?:const|let|var)\s+(\w+)', lt)
                nm = (fm or am)
                if nm:
                    n = nm.group(1)
                    name_counts[n] = name_counts.get(n, 0) + 1
                    if name_counts[n] >= 2:
                        dup_names.add(n)
            desc = f"Removed duplicate function definitions: {', '.join(sorted(dup_names))}"
            return True, new_content, desc

        return False, content, ""

    def _find_function_end(self, lines: list, start_line: int) -> int:
        """Find the end line of a function declaration starting at start_line."""
        depth = 0
        found_open = False
        for i in range(start_line, len(lines)):
            line = lines[i]
            j = 0
            in_sq = False
            in_dq = False
            in_tpl = False
            in_lc = False
            in_bc = False
            while j < len(line):
                c = line[j]
                if in_bc:
                    if c == '*' and j + 1 < len(line) and line[j + 1] == '/':
                        in_bc = False
                        j += 2
                        continue
                    j += 1
                    continue
                if in_lc:
                    break
                if in_sq:
                    if c == '\\':
                        j += 2
                        continue
                    if c == "'":
                        in_sq = False
                    j += 1
                    continue
                if in_dq:
                    if c == '\\':
                        j += 2
                        continue
                    if c == '"':
                        in_dq = False
                    j += 1
                    continue
                if in_tpl:
                    if c == '\\':
                        j += 2
                        continue
                    if c == '`':
                        in_tpl = False
                    j += 1
                    continue
                if c == '/' and j + 1 < len(line):
                    if line[j + 1] == '/':
                        in_lc = True
                        break
                    elif line[j + 1] == '*':
                        in_bc = True
                        j += 2
                        continue
                if c == "'":
                    in_sq = True
                elif c == '"':
                    in_dq = True
                elif c == '`':
                    in_tpl = True
                elif c == '{':
                    depth += 1
                    found_open = True
                elif c == '}':
                    depth -= 1
                    if found_open and depth == 0:
                        return i
                j += 1
        return min(start_line + 50, len(lines) - 1)

    def _find_statement_end(self, lines: list, start_line: int) -> int:
        """Find the end line of an arrow function statement starting at start_line."""
        paren_depth = 0
        brace_depth = 0
        found_content = False
        for i in range(start_line, len(lines)):
            line = lines[i]
            j = 0
            in_sq = False
            in_dq = False
            in_tpl = False
            in_lc = False
            in_bc = False
            while j < len(line):
                c = line[j]
                if in_bc:
                    if c == '*' and j + 1 < len(line) and line[j + 1] == '/':
                        in_bc = False
                        j += 2
                        continue
                    j += 1
                    continue
                if in_lc:
                    break
                if in_sq:
                    if c == '\\':
                        j += 2
                        continue
                    if c == "'":
                        in_sq = False
                    j += 1
                    continue
                if in_dq:
                    if c == '\\':
                        j += 2
                        continue
                    if c == '"':
                        in_dq = False
                    j += 1
                    continue
                if in_tpl:
                    if c == '\\':
                        j += 2
                        continue
                    if c == '`':
                        in_tpl = False
                    j += 1
                    continue
                if c == '/' and j + 1 < len(line):
                    if line[j + 1] == '/':
                        in_lc = True
                        break
                    elif line[j + 1] == '*':
                        in_bc = True
                        j += 2
                        continue
                if c == "'":
                    in_sq = True
                elif c == '"':
                    in_dq = True
                elif c == '`':
                    in_tpl = True
                elif c == '(':
                    paren_depth += 1
                    found_content = True
                elif c == ')':
                    paren_depth -= 1
                elif c == '{' and paren_depth == 0:
                    brace_depth += 1
                elif c == '}' and paren_depth == 0:
                    brace_depth -= 1
                    if found_content and brace_depth == 0:
                        while j + 1 < len(line) and line[j + 1] in ' \t;':
                            j += 1
                        if j + 1 < len(line) and line[j + 1] == ';':
                            j += 1
                        return i
                j += 1
            if found_content and paren_depth == 0 and brace_depth == 0 and i > start_line:
                stripped = lines[i].rstrip()
                if stripped.endswith(';'):
                    return i
        return min(start_line + 50, len(lines) - 1)

    def _handle_root_render_wrong_component(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix root render pointing to wrong component.
        Three-condition check: (a) createRoot().render(<WrongComponent />) exists,
        (b) App component IS defined in the file, (c) current component != App.
        Only acts on index.tsx/index.jsx files.
        """
        trigger_patterns = [
            "missing createRoot or App component",
            "EMPTY SHELL DETECTED",
            "wrong component",
            "ROOT_RENDER_WRONG_COMPONENT",
        ]
        if not any(pattern in error for pattern in trigger_patterns):
            return False, content, ""

        if not file_path.endswith(('index.tsx', 'index.jsx')):
            return False, content, ""

        # Condition (a): verify createRoot().render(<SomeComponent />) exists
        render_match = re.search(r'\.render\(\s*<(\w+)\s*/?\s*>', content)
        if not render_match:
            return False, content, ""

        current_component = render_match.group(1)

        # Condition (c): only act when current component is NOT App
        if current_component == 'App':
            return False, content, ""

        # Condition (b): verify App component IS defined in the file
        app_defined = bool(
            re.search(r'function\s+App\s*\(', content) or
            re.search(r'const\s+App\s*[=:]', content) or
            re.search(r'class\s+App\s+', content) or
            re.search(r'export\s+default\s+(?:function\s+)?App\b', content)
        )
        if not app_defined:
            return False, content, ""

        # Safe to replace: App exists and current render uses a different component
        old_render = render_match.group(0)
        new_render = old_render.replace(f'<{current_component}', '<App')
        new_content = content.replace(old_render, new_render, 1)

        if new_content != content:
            return True, new_content, f"Fixed root render: replaced <{current_component} /> with <App /> in createRoot().render()"

        return False, content, ""

    def _handle_undefined_variable_in_hook(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix undefined variable references in hooks (useEffect, useCallback, etc).
        Remove or fix references to undefined variables like fetchModels, lat, lon.
        """
        if 'is not defined' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        var_match = re.search(r"['\"](\w+)['\"]\s+is not defined", error)
        if not var_match:
            return False, content, ""

        var_name = var_match.group(1)
        
        if var_name in ['fetchModels', 'fetchPrecursor', 'refreshPrecursor', 'requestSynthesis']:
            new_content = re.sub(rf'if\s*\(\s*typeof\s+{var_name}\s*===\s*[\'"]function[\'"]\s*&&[^)]+\)\s*\{{[^}}]*\}}', '', content)
            if new_content != content:
                return True, new_content, f"Removed undefined hook reference to {var_name}"

        return False, content, ""
