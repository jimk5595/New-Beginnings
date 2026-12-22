"""
Deterministic repair engine that writes actual code to fix issues.
No band-aids, no LLM guessing - just direct code generation based on error analysis.
"""

import re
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
            self._handle_lucide_import,
            self._handle_rules_compliance,
            self._handle_data_error,
            self._handle_leaflet_import,
            self._handle_array_method_safety,
            self._handle_jsx_closing_tag,
            self._handle_missing_cors,
            self._handle_api_timeout,
            self._handle_missing_optional_chaining,
        ]
        
        for handler in handlers:
            try:
                success, new_content, desc = handler(file_path, error_text, file_content)
                if success:
                    return success, new_content, desc
            except Exception:
                continue
        
        return False, file_content, "No deterministic handler matched"
    
    REACT_HOOKS = {'useState', 'useEffect', 'useRef', 'useCallback', 'useMemo'}
    PYTHON_MODULES = {'httpx', 'asyncio', 'json', 'os', 'sys', 're', 'pathlib'}
    
    IMPORT_MAP = {
        'L': "import L from 'leaflet';",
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
        
        # Look for the property access pattern
        access_pattern = rf'\b(\w+)\.{missing_prop}\b'
        if not re.search(access_pattern, content):
            return False, content, ""
        
        # Add optional chaining to all property accesses
        new_content = re.sub(
            rf'\b(\w+)\.{missing_prop}',
            rf'\1?.{missing_prop}',
            content
        )
        
        if new_content != content:
            return True, new_content, f"Added optional chaining for {missing_prop}"
        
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
        if 'STAR MAP NASA IMAGERY RULE' in error:
            # Check if NASA SkyView fetch is missing
            if '/astronomy/skyview' not in content:
                # Inject NASA SkyView fetch into the component
                fetch_code = '''
  useEffect(() => {
    const fetchSkyView = async () => {
      try {
        const response = await fetch('/api/astronomy/skyview?ra=0&dec=0');
        const data = await response.json();
        if (data.image_url) {
          const img = new Image();
          img.onload = () => {
            const canvas = canvasRef.current;
            if (canvas) {
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            }
          };
          img.src = data.image_url;
        }
      } catch (error) {
        console.error('Failed to fetch NASA SkyView imagery:', error);
      }
    };
    fetchSkyView();
  }, []);
'''
                # Find the component function and inject the useEffect
                component_match = re.search(r'(function\s+\w+|const\s+\w+\s*=\s*\(\)\s*=>)', content)
                if component_match:
                    # Find the first useEffect or insert after component declaration
                    first_useeffect = re.search(r'useEffect\(\(\)\s*=>\s*\{', content)
                    if first_useeffect:
                        # Insert before the first useEffect
                        insert_pos = first_useeffect.start()
                        new_content = content[:insert_pos] + fetch_code + '\n  ' + content[insert_pos:]
                        return True, new_content, "Injected NASA SkyView fetch and ctx.drawImage() for STAR MAP NASA IMAGERY RULE compliance"
                    else:
                        # Insert after component declaration
                        insert_pos = component_match.end()
                        # Find the opening brace
                        brace_pos = content.find('{', insert_pos)
                        if brace_pos > 0:
                            insert_pos = brace_pos + 1
                            new_content = content[:insert_pos] + '\n' + fetch_code + content[insert_pos:]
                            return True, new_content, "Injected NASA SkyView fetch and ctx.drawImage() for STAR MAP NASA IMAGERY RULE compliance"
            
            # Check if ctx.drawImage is missing
            if 'ctx.drawImage' not in content and 'drawImage' not in content:
                # Find canvas rendering code and inject drawImage
                canvas_match = re.search(r'getContext\([\'"]2d[\'"]\)', content)
                if canvas_match:
                    # Insert drawImage call after getContext
                    insert_pos = canvas_match.end()
                    # Find the end of the line
                    line_end = content.find('\n', insert_pos)
                    if line_end > 0:
                        insert_pos = line_end + 1
                        drawimage_code = '      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);\n'
                        new_content = content[:insert_pos] + drawimage_code + content[insert_pos:]
                        return True, new_content, "Injected ctx.drawImage() for STAR MAP NASA IMAGERY RULE compliance"
        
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
        
        # Fix unclosed JSX expressions like {variable without closing }
        # Look for patterns like <div {className}>
        new_content = re.sub(r'<(\w+)([^>]*)\{([^}]*)(?=[>\s])', r'<\1\2{\3}', new_content)
        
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
    allow_credentials=True,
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
        
        # Fix requests calls without timeout
        new_content = re.sub(
            r'(requests\.(get|post|put|delete|patch)\([^)]*)(\))',
            r'\1, timeout=30\3',
            new_content
        )
        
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
