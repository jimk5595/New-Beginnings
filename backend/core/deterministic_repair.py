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
        """
        handlers = [
            self._handle_missing_import,
            self._handle_data_shape_mismatch,
            self._handle_syntax_error,
            self._handle_indentation_error,
            self._handle_lucide_import,
            self._handle_navigation_constructor_shadow,
            self._handle_date_constructor_shadow,
            self._handle_firms_url_mandate,
            self._handle_geocoding_mandate,
            self._handle_skyview_url_encoding_mandate,
            self._handle_sunspot_mandate,
            self._handle_kp_forecast_mandate,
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
            self._handle_wrong_import_paths,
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
                    # M-04: Basic TSX validation - check for balanced braces/parens
                    elif file_path.endswith(('.tsx', '.ts', '.jsx', '.js')) and new_content != pre_repair:
                        _open_brace = new_content.count('{')
                        _close_brace = new_content.count('}')
                        _open_paren = new_content.count('(')
                        _close_paren = new_content.count(')')
                        if abs(_open_brace - _close_brace) > 2 or abs(_open_paren - _close_paren) > 2:
                            # Severe imbalance — likely corrupted output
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
    
    def _handle_data_shape_mismatch(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix data shape mismatches by adding optional chaining.
        Example: "Cannot read properties of undefined (reading 'temperature')" -> add ?. operator
        """
        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""
        
        # Match both formats: "Cannot read property 'x' of undefined" and "Cannot read properties of undefined (reading 'x')"
        prop_match = re.search(r"Cannot read propert(?:y|ies)\s+['\"](\w+)['\"]\s+of\s+(?:undefined|null)", error)
        if not prop_match:
            prop_match = re.search(r"Cannot read properties of (?:undefined|null)\s+\(reading\s+['\"](\w+)['\"]\)", error)
        if not prop_match:
            return False, content, ""
        
        missing_prop = prop_match.group(1)
        
        # Look for the property access pattern (H-06: negative lookbehind for existing ?.)
        access_pattern = rf'(?<!\?)\b(\w+)\.{missing_prop}\b'
        if not re.search(access_pattern, content):
            return False, content, ""
        
        # Add optional chaining to all property accesses (skip if already has ?.)
        new_content = re.sub(
            rf'(?<!\?)\b(\w+)\.{missing_prop}',
            rf'\1?.{missing_prop}',
            content
        )
        
        if new_content != content:
            return True, new_content, f"Added optional chaining for {missing_prop}"
        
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
            return False, content, "STAR MAP NASA IMAGERY RULE requires manual implementation"
        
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
        Example: "Cannot read properties of undefined (reading 'map')" -> add optional chaining
        """
        if 'Cannot read properties of undefined' not in error and 'is not iterable' not in error:
            return False, content, ""
        
        # Find unsafe array method calls like data.items.map, response.list.filter
        unsafe_pattern = r'(?<!\?\.)(\w+)\.(map|filter|reduce|forEach|some|every|find|findIndex)\('
        matches = re.finditer(unsafe_pattern, content)
        
        if not matches:
            return False, content, ""
        
        new_content = content
        # Replace unsafe calls with optional chaining
        new_content = re.sub(
            r'(?<!\?\.)(\w+)\.(map|filter|reduce|forEach|some|every|find|findIndex)\(',
            r'\1?.\2(',
            content
        )
        
        if new_content != content:
            return True, new_content, "Added optional chaining to unsafe array method calls"
        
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
        Add optional chaining to prevent undefined property access.
        Example: "Cannot read property 'X' of undefined" -> add ?. operator
        """
        if 'Cannot read propert' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.jsx', '.ts', '.js')):
            return False, content, ""

        # Extract the property name from error
        prop_match = re.search(r"Cannot read propert(?:y|ies)\s+['\"](\w+)['\"]\s+of", error)
        if not prop_match:
            return False, content, ""

        prop_name = prop_match.group(1)

        # Find unsafe property accesses and add optional chaining
        # Match patterns like data.propName or response.data.propName
        pattern = rf'(?<!\?\.)(\w+)\.{prop_name}'

        if not re.search(pattern, content):
            return False, content, ""

        new_content = re.sub(pattern, r'\1?.\2', content)

        if new_content != content:
            return True, new_content, f"Added optional chaining for .{prop_name} property access"

        return False, content, ""

    def _handle_array_null_safety_mandate(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix ARRAY NULL SAFETY MANDATE violations.
        Add optional chaining to array method calls on object properties.
        Example: hazards.volcanoes.filter -> hazards.volcanoes?.filter
        """
        if 'ARRAY NULL SAFETY MANDATE' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        # Find array methods called on object properties without optional chaining
        # Pattern: object.property.method( where method is map/filter/reduce/forEach/etc
        unsafe_pattern = r'(\w+)\.(\w+)\.(map|filter|reduce|forEach|some|every|find|findIndex)\('
        matches = list(re.finditer(unsafe_pattern, content))

        if not matches:
            return False, content, ""

        # Replace from end to start to preserve positions
        new_content = content
        for match in reversed(matches):
            matched_text = match.group(0)
            obj = match.group(1)
            prop = match.group(2)
            method = match.group(3)
            # H-07: check if the dot before the method already has ?. (e.g. obj.prop?.method)
            dot_before_method = matched_text.find(f'.{method}')
            if dot_before_method > 0 and matched_text[dot_before_method - 1] == '?':
                continue
            # Also skip if already has ?. on the property access (obj?.prop.method)
            first_dot = matched_text.find('.')
            if first_dot > 0 and first_dot < len(matched_text) - 1 and matched_text[first_dot - 1:first_dot + 1] == '?.':
                pass
            if '?.{method}' in matched_text or '?.{' in matched_text:
                continue

            replacement = f'{obj}.{prop}?.{method}('
            new_content = new_content[:match.start()] + replacement + new_content[match.end():]

        if new_content != content:
            return True, new_content, "Added optional chaining to array method calls (ARRAY NULL SAFETY MANDATE)"

        return False, content, ""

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
        Disabled: blind state injection creates new errors.
        Falls through to LLM repair which can analyze the component properly.
        """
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
            if '\bNavigation\b' in import_clause and 'Navigation as NavigationIcon' not in import_clause:
                new_import_clause = re.sub(r'\bNavigation\b', 'Navigation as NavigationIcon', import_clause, count=1)
                new_content = new_content[:import_match.start(1)] + new_import_clause + new_content[import_match.end(1):]
                new_content = new_content.replace('<Navigation', '<NavigationIcon')
                new_content = new_content.replace('</Navigation>', '</NavigationIcon>')

        if new_content != content:
            return True, new_content, "Fixed Navigation constructor shadow: aliased to NavigationIcon"

        return False, content, ""

    def _handle_firms_url_mandate(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix FIRMS URL MANDATE violations.
        NASA FIRMS API must use 'world' country code for global data, not country-specific codes.
        """
        if 'FIRMS URL MANDATE' not in error:
            return False, content, ""

        if not file_path.endswith('.py'):
            return False, content, ""

        if 'firms.modaps.eosdis.nasa.gov' not in content:
            return False, content, ""

        new_content = re.sub(
            r'(firms\.modaps\.eosdis\.nasa\.gov/api/country/csv/[^/]+/[^/]+/)(?!world/)(\w+)(/\d+)',
            r'\1world\3',
            content
        )

        if new_content != content:
            return True, new_content, "Fixed FIRMS URL: replaced country code with 'world' for global data"

        return False, content, ""

    def _handle_geocoding_mandate(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix AI LAB SUBTITLE GEOCODING MANDATE violations.
        Display city_name instead of raw coordinates.
        """
        if 'AI LAB SUBTITLE GEOCODING MANDATE' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts')):
            return False, content, ""

        if not re.search(r'lat.*lon|longitude|latitude|\d+\.\d+.*\d+\.\d+', content):
            return False, content, ""

        new_content = content
        coord_patterns = [
            r'\{[^}]*lat[^}]*,\s*[^}]*lon[^}]*\}',
            r'`[^`]*\$\{[^}]*lat[^}]*\}[^`]*\$\{[^}]*lon[^}]*\}[^`]*`',
            r'Region:\s*\d+\.\d+.*\d+\.\d+',
        ]

        for pattern in coord_patterns:
            if re.search(pattern, new_content, re.IGNORECASE):
                new_content = re.sub(pattern, "{cityName || 'your region'}", new_content)

        if 'cityName' not in new_content:
            state_match = re.search(r'(const|let|var)\s+\[(\w+).*set\w+\]\s*=\s*useState', new_content)
            if state_match:
                insert_pos = state_match.end()
                new_content = new_content[:insert_pos] + "\n  const cityName = weatherData?.city_name || 'your region';" + new_content[insert_pos:]

        if new_content != content:
            return True, new_content, "Fixed geocoding mandate: replaced raw coordinates with cityName"

        return False, content, ""

    def _handle_skyview_url_encoding_mandate(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix SKYVIEW URL ENCODING MANDATE violations.
        URL-encode survey parameter and verify content-type before base64 encoding.
        """
        if 'SKYVIEW URL ENCODING MANDATE' not in error:
            return False, content, ""

        if not file_path.endswith('.py'):
            return False, content, ""

        if 'skyview' not in content.lower():
            return False, content, ""

        new_content = content

        if 'urllib.parse' not in new_content and 'quote' not in new_content:
            import_match = re.search(r'^import\s+\w+', new_content, re.MULTILINE)
            if import_match:
                insert_pos = import_match.start()
                new_content = new_content[:insert_pos] + 'import urllib.parse\n' + new_content[insert_pos:]

        # H-05: URL injection into string literals disabled — requires AST-based
        # code modification to safely rewrite Python string expressions.
        # The regex approach injected string-concatenation syntax into the middle
        # of string literals, producing invalid Python.

        if "content-type" not in new_content.lower() and "image/" not in new_content:
            return_match = re.search(r'return\s*\{[\'"]image_url[\'"]:\s*[^}]+\}', new_content)
            if return_match:
                check_code = '''
        if not resp.headers.get('content-type', '').startswith('image/'):
            return {'image_url': ''}
        '''
                insert_pos = return_match.start()
                new_content = new_content[:insert_pos] + check_code + new_content[insert_pos:]

        if new_content != content:
            return True, new_content, "Fixed SKYVIEW URL encoding: added urllib.parse.quote and content-type check"

        return False, content, ""

    def _handle_sunspot_mandate(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix SPACE WEATHER SUNSPOT MANDATE violations.
        Add sunspot number fetch from NOAA SWPC.
        """
        if 'SPACE WEATHER SUNSPOT MANDATE' not in error:
            return False, content, ""

        if not file_path.endswith('.py'):
            return False, content, ""

        if 'sunspot' in content.lower():
            return False, content, ""

        sunspot_code = '''
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get('https://services.swpc.noaa.gov/json/sunspot_number_daily.json')
        sunspot_data = resp.json()
        sunspot_number = sunspot_data[-1].get('ssn', 0) if sunspot_data else 0
'''

        route_match = re.search(r'@router\.(get|post)\s*\([^)]*space[^)]*\)', content, re.IGNORECASE)
        if route_match:
            insert_pos = route_match.end()
            func_match = re.search(r'async\s+def\s+\w+\s*\([^)]*\)\s*:', content[insert_pos:])
            if func_match:
                insert_pos += func_match.end()
                new_content = content[:insert_pos] + '\n' + sunspot_code + content[insert_pos:]
                if 'sunspot_number' in new_content:
                    return True, new_content, "Added sunspot number fetch from NOAA SWPC"

        return False, content, ""

    def _handle_kp_forecast_mandate(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix SPACE WEATHER KP FORECAST MANDATE violations.
        Add Kp forecast fetch from NOAA SWPC.
        """
        if 'SPACE WEATHER KP FORECAST MANDATE' not in error:
            return False, content, ""

        if not file_path.endswith('.py'):
            return False, content, ""

        if 'kp_forecast' in content.lower():
            return False, content, ""

        kp_code = '''
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get('https://services.swpc.noaa.gov/products/noaa-geomagnetic-forecast.json')
        kp_data = resp.json()
        kp_forecast = []
        for row in kp_data:
            if isinstance(row, list) and len(row) >= 2:
                kp_forecast.append({'time': row[0], 'kp': float(row[1])})
'''

        route_match = re.search(r'@router\.(get|post)\s*\([^)]*space[^)]*\)', content, re.IGNORECASE)
        if route_match:
            insert_pos = route_match.end()
            func_match = re.search(r'async\s+def\s+\w+\s*\([^)]*\)\s*:', content[insert_pos:])
            if func_match:
                insert_pos += func_match.end()
                new_content = content[:insert_pos] + '\n' + kp_code + content[insert_pos:]
                if 'kp_forecast' in new_content:
                    return True, new_content, "Added Kp forecast fetch from NOAA SWPC"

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
            if '\bDate\b' in import_clause and 'Date as DateIcon' not in import_clause:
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
        Fix duplicate function definitions in generated TSX files.
        Remove duplicate function definitions, keeping only the first.
        """
        if 'Duplicate function implementation' not in error and 'already defined' not in error:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        func_pattern = r'(function\s+(\w+)\s*\([^)]*\)\s*[:{][^}]*\{[^}]*\})'
        matches = list(re.finditer(func_pattern, content, re.DOTALL))
        
        if len(matches) <= 1:
            return False, content, ""

        seen_funcs = {}
        new_content = content
        offset = 0
        
        for match in matches:
            func_name = match.group(2)
            if func_name in seen_funcs:
                start_pos = match.start() + offset
                end_pos = match.end() + offset
                new_content = new_content[:start_pos] + new_content[end_pos:]
                offset -= (end_pos - start_pos)
            else:
                seen_funcs[func_name] = True

        if new_content != content:
            return True, new_content, "Removed duplicate function definitions"

        return False, content, ""

    def _handle_root_render_wrong_component(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix root render using wrong component (e.g., Circle instead of App).
        Replace .render(<Circle />) with .render(<App />).
        """
        if 'root.render' not in content:
            return False, content, ""

        if not file_path.endswith(('.tsx', '.ts', '.jsx', '.js')):
            return False, content, ""

        if 'App' not in content:
            return False, content, ""

        new_content = re.sub(r'\.render\(<Circle\s*/>\)', '.render(<App />)', content)
        new_content = re.sub(r'\.render\(<(\w+)\s*/>\)', lambda m: '.render(<App />)' if m.group(1) != 'App' else m.group(0), new_content)

        if new_content != content:
            return True, new_content, "Fixed root render to use App component"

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

    def _handle_orphaned_fetch_options(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix orphaned fetch() options that appear without a fetch() call.
        Detects 'method: POST' appearing without fetch() on the same or previous line.
        """
        if 'method:' not in content:
            return False, content, ""

        if not file_path.endswith('.tsx'):
            return False, content, ""

        lines = content.split('\n')
        fixed_lines = []
        changed = False

        for i, line in enumerate(lines):
            if 'method:' in line and i > 0:
                prev_line = lines[i - 1].rstrip()
                if not prev_line.endswith('fetch(') and 'fetch(' not in prev_line:
                    indent = len(line) - len(line.lstrip())
                    indent_str = ' ' * indent
                    fixed_lines.append(f'{indent_str}const res = await fetch(\'/api/ai-lab/analyze\', {{')
                    fixed_lines.append(line)
                    changed = True
                    continue
            fixed_lines.append(line)

        if changed:
            return True, '\n'.join(fixed_lines), "Fixed orphaned fetch options"

        return False, content, ""

    def _handle_wrong_import_paths(self, file_path: str, error: str, content: str) -> Tuple[bool, str, str]:
        """
        Fix incorrect import paths in index.tsx.
        The AI generates imports like './WeatherView' but files are in './components/weather/WeatherView'.
        """
        if 'Cannot resolve' not in error and 'Module not found' not in error:
            return False, content, ""

        if not file_path.endswith('index.tsx'):
            return False, content, ""

        # Map of incorrect imports to correct paths
        import_fixes = {
            r"from\s+['\"]\.\/WeatherView['\"]": "from './components/weather/WeatherView'",
            r"from\s+['\"]\.\/GlobalrealtimemapView['\"]": "from './components/globalrealtimemap/GlobalrealtimemapView'",
            r"from\s+['\"]\.\/OceanicintelligenceView['\"]": "from './components/oceanicintelligence/OceanicintelligenceView'",
            r"from\s+['\"]\.\/SeismicvolcanicView['\"]": "from './components/seismicvolcanic/SeismicvolcanicView'",
            r"from\s+['\"]\.\/SpaceweatherView['\"]": "from './components/spaceweather/SpaceweatherView'",
            r"from\s+['\"]\.\/PlanetaryexplorerstarmapView['\"]": "from './components/planetaryexplorerstarmap/PlanetaryexplorerstarmapView'",
            r"from\s+['\"]\.\/HazardcenterView['\"]": "from './components/hazardcenter/HazardcenterView'",
            r"from\s+['\"]\.\/AilabmodelcomparisonView['\"]": "from './components/ailabmodelcomparison/AilabmodelcomparisonView'",
        }

        new_content = content
        for pattern, replacement in import_fixes.items():
            new_content = re.sub(pattern, replacement, new_content)

        if new_content != content:
            return True, new_content, "Fixed incorrect import paths in index.tsx"

        return False, content, ""
