import json
import ast
import re
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple
from persona_logger import narrate


class ContractValidator:
    """
    Phase 3.3: Validates contracts before generation.
    Ensures every declared route has a real upstream source,
    every .env key referenced exists, and no route is declared without a consumer.
    """
    
    def __init__(self, module_dir: Path):
        self.module_dir = Path(module_dir)
        self.contract = None
        self.errors = []
        self.warnings = []
    
    def load_contract(self) -> bool:
        """Load contracts.json from module directory."""
        contract_path = self.module_dir / "contracts.json"
        if not contract_path.exists():
            self.errors.append(f"Contract file not found: {contract_path}")
            return False
        
        try:
            with open(contract_path, 'r', encoding='utf-8') as f:
                self.contract = json.load(f)
            return True
        except Exception as e:
            self.errors.append(f"Failed to parse contract: {e}")
            return False
    
    def validate(self) -> Tuple[bool, List[str], List[str]]:
        """
        Run all validation checks.
        Returns (is_valid, errors, warnings)
        """
        if not self.contract:
            if not self.load_contract():
                return False, self.errors, self.warnings
        
        self.errors = []
        self.warnings = []
        
        # Run validation checks
        self._check_routes_have_consumers()
        self._check_routes_have_data_sources()
        self._check_env_keys_exist()
        self._check_views_have_routes()
        self._check_fetch_sites_match_routes()
        
        is_valid = len(self.errors) == 0
        
        if is_valid:
            narrate("Dr. Mira Kessler", f"Contract validation passed ({len(self.warnings)} warnings)")
        else:
            narrate("Dr. Mira Kessler", f"Contract validation failed: {len(self.errors)} errors, {len(self.warnings)} warnings")
        
        return is_valid, self.errors, self.warnings
    
    def _check_routes_have_consumers(self):
        """Check that every declared route has at least one consumer (view or fetch site)."""
        route_paths = {r["path"] for r in self.contract.get("routes", [])}
        consumed_routes = set()
        
        # Check views
        for view in self.contract.get("views", []):
            consumed_routes.update(view.get("routes_consumed", []))
        
        # Check fetch sites
        for fetch_site in self.contract.get("fetch_sites", []):
            consumed_routes.add(fetch_site.get("route", ""))
        
        orphan_routes = route_paths - consumed_routes
        if orphan_routes:
            self.warnings.append(f"Routes without consumers: {', '.join(orphan_routes)}")
    
    def _check_routes_have_data_sources(self):
        """Check that every route has a data source specified."""
        for route in self.contract.get("routes", []):
            if not route.get("data_source"):
                self.errors.append(f"Route {route['method']} {route['path']} has no data_source")
    
    def _check_env_keys_exist(self):
        """Check that every .env key referenced in routes actually exists."""
        # Find .env file
        env_path = self.module_dir / ".env"
        if not env_path.exists():
            env_path = self.module_dir.parent / ".env"
        
        if not env_path.exists():
            self.warnings.append("No .env file found — cannot validate env key references")
            return
        
        try:
            with open(env_path, 'r', encoding='utf-8') as f:
                env_content = f.read()
            
            # Parse env keys
            env_keys = set()
            for line in env_content.splitlines():
                line = line.strip()
                if line and not line.startswith('#') and '=' in line:
                    key = line.split('=', 1)[0].strip()
                    env_keys.add(key)
            
            # Check data_source references
            for route in self.contract.get("routes", []):
                data_source = route.get("data_source", "")
                if isinstance(data_source, str):
                    # Look for os.getenv() or os.environ[] references
                    env_refs = re.findall(r'os\.getenv\(["\']([^"\']+)["\']\)', data_source)
                    env_refs += re.findall(r'os\.environ\["([^"]+)"\]', data_source)
                    
                    for ref in env_refs:
                        if ref not in env_keys:
                            self.errors.append(f"Route {route['path']} references undefined env key: {ref}")
        
        except Exception as e:
            self.warnings.append(f"Could not validate .env keys: {e}")
    
    def _check_views_have_routes(self):
        """Check that every view has at least one route dependency."""
        for view in self.contract.get("views", []):
            if not view.get("routes_consumed"):
                self.errors.append(f"View {view['name']} has no route dependencies")
    
    def _check_fetch_sites_match_routes(self):
        """Check that every fetch site references a valid route."""
        route_paths = {r["path"] for r in self.contract.get("routes", [])}
        
        for fetch_site in self.contract.get("fetch_sites", []):
            route = fetch_site.get("route", "")
            if route and route not in route_paths:
                self.errors.append(f"Fetch site in {fetch_site.get('file', 'unknown')} references undefined route: {route}")


class ContractDiffer:
    """
    Phase 3.4: Compares implemented routes/views against contract declarations.
    Generates a diff report showing mismatches, missing implementations, and extra implementations.
    """
    
    def __init__(self, module_dir: Path):
        self.module_dir = Path(module_dir)
        self.contract = None
    
    def load_contract(self) -> bool:
        """Load contracts.json from module directory."""
        contract_path = self.module_dir / "contracts.json"
        if not contract_path.exists():
            return False
        
        try:
            with open(contract_path, 'r', encoding='utf-8') as f:
                self.contract = json.load(f)
            return True
        except Exception as e:
            narrate("Dr. Mira Kessler", f"Failed to load contract: {e}")
            return False
    
    def diff(self) -> Dict[str, Any]:
        """
        Compare implemented code against contract.
        Returns dict with:
        - missing_routes: routes declared but not implemented
        - extra_routes: routes implemented but not declared
        - missing_views: views declared but not implemented
        - extra_views: views implemented but not declared
        - field_mismatches: routes where response fields don't match schema
        """
        if not self.contract:
            if not self.load_contract():
                return {"error": "No contract loaded"}
        
        result = {
            "missing_routes": [],
            "extra_routes": [],
            "missing_views": [],
            "extra_views": [],
            "field_mismatches": [],
            "summary": ""
        }
        
        # Extract implemented routes from backend code
        implemented_routes = self._extract_implemented_routes()
        declared_routes = {r["path"]: r for r in self.contract.get("routes", [])}
        
        # Find missing and extra routes
        for path in declared_routes:
            if path not in implemented_routes:
                result["missing_routes"].append(path)
        
        for path in implemented_routes:
            if path not in declared_routes:
                result["extra_routes"].append(path)
        
        # Extract implemented views from frontend code
        implemented_views = self._extract_implemented_views()
        declared_views = {v["name"]: v for v in self.contract.get("views", [])}
        
        # Find missing and extra views
        for view_name in declared_views:
            if view_name not in implemented_views:
                result["missing_views"].append(view_name)
        
        for view_name in implemented_views:
            if view_name not in declared_views:
                result["extra_views"].append(view_name)
        
        # Check field mismatches
        for path, route in declared_routes.items():
            if path in implemented_routes:
                implemented_fields = implemented_routes[path].get("response_fields", [])
                declared_schema = route.get("response_schema", {})
                
                if isinstance(declared_schema, dict):
                    declared_fields = set(declared_schema.keys())
                    implemented_field_set = set(implemented_fields)
                    
                    missing_fields = declared_fields - implemented_field_set
                    extra_fields = implemented_field_set - declared_fields
                    
                    if missing_fields or extra_fields:
                        result["field_mismatches"].append({
                            "route": path,
                            "missing_fields": list(missing_fields),
                            "extra_fields": list(extra_fields)
                        })
        
        # Generate summary
        total_issues = (
            len(result["missing_routes"]) +
            len(result["extra_routes"]) +
            len(result["missing_views"]) +
            len(result["extra_views"]) +
            len(result["field_mismatches"])
        )
        
        if total_issues == 0:
            result["summary"] = "Contract matches implementation perfectly."
        else:
            result["summary"] = f"Found {total_issues} contract/implementation mismatches."
        
        narrate("Dr. Mira Kessler", f"Contract diff: {result['summary']}")
        return result
    
    def _extract_implemented_routes(self) -> Dict[str, Dict[str, Any]]:
        """Extract implemented routes from backend Python files."""
        routes = {}
        
        # Find all *_routes.py files
        route_files = list(self.module_dir.glob("*_routes.py"))
        route_files += list((self.module_dir / "routers").glob("*.py")) if (self.module_dir / "routers").exists() else []
        
        for route_file in route_files:
            try:
                with open(route_file, 'r', encoding='utf-8') as f:
                    tree = ast.parse(f.read(), filename=str(route_file))
                
                # Extract routes from decorators
                for node in ast.walk(tree):
                    if isinstance(node, ast.FunctionDef):
                        for decorator in node.decorator_list:
                            if isinstance(decorator, ast.Call):
                                if isinstance(decorator.func, ast.Attribute):
                                    if decorator.func.attr in ['get', 'post', 'put', 'delete', 'patch']:
                                        if decorator.args and isinstance(decorator.args[0], ast.Constant):
                                            path = decorator.args[0].value
                                            if isinstance(path, str):
                                                # Extract response fields from return statements
                                                response_fields = self._extract_response_fields(node)
                                                routes[path] = {
                                                    "method": decorator.func.attr.upper(),
                                                    "handler": node.name,
                                                    "response_fields": response_fields
                                                }
            except Exception as e:
                narrate("Dr. Mira Kessler", f"Failed to parse {route_file}: {e}")
        
        return routes
    
    def _extract_response_fields(self, func_node: ast.FunctionDef) -> List[str]:
        """Extract field names from return statements in a function."""
        fields = []
        
        for node in ast.walk(func_node):
            if isinstance(node, ast.Return):
                if node.value and isinstance(node.value, ast.Dict):
                    for key in node.value.keys:
                        if isinstance(key, ast.Constant) and isinstance(key.value, str):
                            fields.append(key.value)
                        elif isinstance(key, ast.Str):  # Python 3.7 compatibility
                            fields.append(key.s)
        
        return fields
    
    def _extract_implemented_views(self) -> Dict[str, Dict[str, Any]]:
        """Extract implemented views from frontend TSX files."""
        views = {}
        
        # Find all *.tsx files
        tsx_files = list(self.module_dir.glob("*.tsx"))
        tsx_files += list((self.module_dir / "frontend").glob("*.tsx")) if (self.module_dir / "frontend").exists() else []
        
        for tsx_file in tsx_files:
            try:
                content = tsx_file.read_text(encoding='utf-8', errors='ignore')
                
                # Extract component names
                component_matches = re.findall(r'function\s+([A-Z][a-zA-Z0-9]+)\s*\(', content)
                for component_name in component_matches:
                    views[component_name] = {
                        "file": str(tsx_file.relative_to(self.module_dir)),
                        "name": component_name
                    }
                
                # Also check for const ComponentName = ...
                const_matches = re.findall(r'const\s+([A-Z][a-zA-Z0-9]+)\s*=\s*\(\)\s*=>', content)
                for component_name in const_matches:
                    views[component_name] = {
                        "file": str(tsx_file.relative_to(self.module_dir)),
                        "name": component_name
                    }
            
            except Exception as e:
                narrate("Dr. Mira Kessler", f"Failed to parse {tsx_file}: {e}")
        
        return views
