import json
from pathlib import Path
from typing import Dict, Any, List, Optional
from persona_logger import narrate


class APIClientGenerator:
    """
    Phase 3.2: Generates typed API client (types.ts + fetch wrappers) from contracts.json.
    Frontend code imports the generated client; tsc then enforces the contract at build time.
    """
    
    def __init__(self, module_dir: Path):
        self.module_dir = Path(module_dir)
        self.contract = None
    
    def load_contract(self) -> bool:
        """Load contracts.json from module directory."""
        contract_path = self.module_dir / "contracts.json"
        if not contract_path.exists():
            narrate("Dr. Mira Kessler", f"No contract found at {contract_path}")
            return False
        
        try:
            with open(contract_path, 'r', encoding='utf-8') as f:
                self.contract = json.load(f)
            return True
        except Exception as e:
            narrate("Dr. Mira Kessler", f"Failed to load contract: {e}")
            return False
    
    def generate_types_ts(self) -> str:
        """Generate TypeScript type definitions from contract schemas."""
        if not self.contract:
            return "// No contract loaded"
        
        lines = [
            "// AUTO-GENERATED from contracts.json — DO NOT EDIT",
            "// Phase 3.2: Typed API client",
            "",
        ]
        
        # Generate types for each route's response schema
        for route in self.contract.get("routes", []):
            path = route["path"]
            schema = route.get("response_schema", {})
            method = route.get("method", "GET")
            
            # Create type name from path
            type_name = self._path_to_type_name(path)
            
            lines.append(f"// {method} {path}")
            if isinstance(schema, dict):
                lines.append(f"export interface {type_name}Response {{")
                for field_name, field_type in schema.items():
                    ts_type = self._python_type_to_ts(field_type)
                    lines.append(f"  {field_name}: {ts_type};")
                lines.append("}")
            else:
                lines.append(f"export type {type_name}Response = {self._python_type_to_ts(schema)};")
            lines.append("")
        
        # Generate request types if needed
        for route in self.contract.get("routes", []):
            if route.get("request_body"):
                path = route["path"]
                type_name = self._path_to_type_name(path)
                request_schema = route["request_body"]
                
                lines.append(f"export interface {type_name}Request {{")
                if isinstance(request_schema, dict):
                    for field_name, field_type in request_schema.items():
                        ts_type = self._python_type_to_ts(field_type)
                        lines.append(f"  {field_name}: {ts_type};")
                lines.append("}")
                lines.append("")
        
        return "\n".join(lines)
    
    def generate_fetch_wrappers(self) -> str:
        """Generate fetch wrapper functions from contract routes."""
        if not self.contract:
            return "// No contract loaded"
        
        lines = [
            "// AUTO-GENERATED from contracts.json — DO NOT EDIT",
            "// Phase 3.2: Typed fetch wrappers",
            "import type {",
        ]
        
        # Import all generated types
        type_imports = []
        for route in self.contract.get("routes", []):
            type_name = self._path_to_type_name(route["path"])
            type_imports.append(f"  {type_name}Response")
            if route.get("request_body"):
                type_imports.append(f"  {type_name}Request")
        
        lines.extend(type_imports)
        lines.extend([
            "} from './types';",
            "",
        ])
        
        # Generate fetch function for each route
        for route in self.contract.get("routes", []):
            path = route["path"]
            method = route.get("method", "GET").upper()
            query_params = route.get("query_params", [])
            type_name = self._path_to_type_name(path)
            
            # Build function signature
            func_name = self._path_to_func_name(path)
            params = []
            
            if query_params:
                params.append(f"params: {{ {', '.join([f'{p}: string' for p in query_params])} }}")
            if route.get("request_body"):
                params.append(f"body: {type_name}Request")
            
            params_str = ", ".join(params) if params else ""
            
            lines.append(f"export async function {func_name}({params_str}): Promise<{type_name}Response> {{")
            
            # Build URL with query params
            if query_params:
                lines.append(f"  const queryString = new URLSearchParams(params).toString();")
                lines.append(f"  const url = `{path}?${{queryString}}`;")
            else:
                lines.append(f"  const url = `{path}`;")
            
            # Build fetch options
            lines.append(f"  const options: RequestInit = {{")
            lines.append(f"    method: '{method}',")
            lines.append(f"    headers: {{ 'Content-Type': 'application/json' }},")
            
            if route.get("request_body"):
                lines.append(f"    body: JSON.stringify(body),")
            
            lines.append(f"  }};")
            lines.append("")
            lines.append(f"  const response = await fetch(url, options);")
            lines.append(f"  if (!response.ok) {{")
            lines.append(f"    throw new Error(`HTTP ${{response.status}}: ${{response.statusText}}`);")
            lines.append(f"  }}")
            lines.append("")
            lines.append(f"  return response.json();")
            lines.append(f"}}")
            lines.append("")
        
        return "\n".join(lines)
    
    def _path_to_type_name(self, path: str) -> str:
        """Convert route path to TypeScript type name."""
        # Remove leading slash and split by /
        parts = path.strip("/").split("/")
        # Convert to PascalCase
        return "".join(part.capitalize() for part in parts if part and not part.startswith("{"))
    
    def _path_to_func_name(self, path: str) -> str:
        """Convert route path to function name."""
        # Remove leading slash and split by /
        parts = path.strip("/").split("/")
        # Filter out path parameters
        parts = [p for p in parts if p and not p.startswith("{")]
        # Convert to camelCase
        if not parts:
            return "fetchRoot"
        return "fetch" + "".join(part.capitalize() for part in parts)
    
    def _python_type_to_ts(self, python_type: Any) -> str:
        """Convert Python type annotation to TypeScript type."""
        if isinstance(python_type, str):
            type_map = {
                "str": "string",
                "int": "number",
                "float": "number",
                "bool": "boolean",
                "list": "any[]",
                "dict": "Record<string, any>",
                "None": "null",
            }
            return type_map.get(python_type, "any")
        elif isinstance(python_type, dict):
            return "Record<string, any>"
        elif isinstance(python_type, list):
            if python_type:
                return f"{self._python_type_to_ts(python_type[0])}[]"
            return "any[]"
        return "any"
    
    def save_generated_files(self):
        """Save generated types.ts and api.ts to module's frontend directory."""
        if not self.contract:
            narrate("Dr. Mira Kessler", "No contract loaded — cannot generate API client")
            return False
        
        # Find frontend directory
        frontend_dir = self.module_dir / "frontend"
        if not frontend_dir.exists():
            frontend_dir = self.module_dir
            narrate("Dr. Mira Kessler", f"No frontend/ subdirectory, generating in {frontend_dir}")
        
        try:
            # Generate and save types.ts
            types_content = self.generate_types_ts()
            types_path = frontend_dir / "types.ts"
            with open(types_path, 'w', encoding='utf-8') as f:
                f.write(types_content)
            
            # Generate and save api.ts
            api_content = self.generate_fetch_wrappers()
            api_path = frontend_dir / "api.ts"
            with open(api_path, 'w', encoding='utf-8') as f:
                f.write(api_content)
            
            narrate("Dr. Mira Kessler", f"Generated {types_path.name} and {api_path.name}")
            return True
            
        except Exception as e:
            narrate("Dr. Mira Kessler", f"Failed to generate API client: {e}")
            return False
