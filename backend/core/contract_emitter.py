import json
import re
import ast
from pathlib import Path
from typing import Dict, List, Any, Optional
from persona_logger import narrate


class ContractEmitter:
    """
    Phase 3.1: Emits machine-readable contracts from plan specifications.
    Generates contracts.json with route schemas, view definitions, fetch sites, and field mappings.
    """
    
    def __init__(self, module_dir: Path):
        self.module_dir = Path(module_dir)
        self.contract = {
            "module": self.module_dir.name,
            "routes": [],
            "views": [],
            "fetch_sites": [],
            "field_mappings": {},
            "env_keys": []
        }
    
    def emit_from_plan(self, plan: Dict[str, Any]) -> Dict[str, Any]:
        """
        Generate contract from a plan specification.
        Plan should contain: routes, views, data_sources
        """
        narrate("Dr. Mira Kessler", f"Emitting contract for {self.module_dir.name}...")
        
        # Extract routes from plan
        if "routes" in plan:
            for route_spec in plan["routes"]:
                self._add_route(route_spec)
        
        # Extract views from plan
        if "views" in plan:
            for view_spec in plan["views"]:
                self._add_view(view_spec)
        
        # Extract fetch sites from plan
        if "fetch_sites" in plan:
            for fetch_spec in plan["fetch_sites"]:
                self._add_fetch_site(fetch_spec)
        
        # Extract env keys from plan
        if "env_keys" in plan:
            self.contract["env_keys"] = plan["env_keys"]
        
        # Build field mappings
        self._build_field_mappings()
        
        # Validate contract before saving
        validation_errors = self.validate()
        if validation_errors:
            narrate("Dr. Mira Kessler", f"Contract validation failed: {validation_errors}")
            return {"error": "validation_failed", "details": validation_errors}
        
        # Save contract
        self._save_contract()
        
        narrate("Dr. Mira Kessler", f"Contract emitted: {len(self.contract['routes'])} routes, {len(self.contract['views'])} views")
        return self.contract
    
    def _add_route(self, route_spec: Dict[str, Any]):
        """Add a route to the contract with full schema."""
        route = {
            "method": route_spec.get("method", "GET").upper(),
            "path": route_spec.get("path", "/"),
            "query_params": route_spec.get("query_params", []),
            "request_body": route_spec.get("request_body"),
            "response_schema": route_spec.get("response_schema", {}),
            "data_source": route_spec.get("data_source"),
            "description": route_spec.get("description", "")
        }
        self.contract["routes"].append(route)
    
    def _add_view(self, view_spec: Dict[str, Any]):
        """Add a view definition to the contract."""
        view = {
            "name": view_spec.get("name", ""),
            "component": view_spec.get("component", ""),
            "data_dependencies": view_spec.get("data_dependencies", []),
            "state_variables": view_spec.get("state_variables", []),
            "routes_consumed": view_spec.get("routes_consumed", [])
        }
        self.contract["views"].append(view)
    
    def _add_fetch_site(self, fetch_spec: Dict[str, Any]):
        """Add a fetch site to the contract."""
        fetch_site = {
            "file": fetch_spec.get("file", ""),
            "line": fetch_spec.get("line", 0),
            "route": fetch_spec.get("route", ""),
            "method": fetch_spec.get("method", "GET"),
            "expected_fields": fetch_spec.get("expected_fields", [])
        }
        self.contract["fetch_sites"].append(fetch_site)
    
    def _build_field_mappings(self):
        """Build field name mappings between routes and views."""
        for route in self.contract["routes"]:
            path = route["path"]
            schema = route.get("response_schema", {})
            
            # Find which views consume this route
            for view in self.contract["views"]:
                if path in view.get("routes_consumed", []):
                    view_name = view["name"]
                    if view_name not in self.contract["field_mappings"]:
                        self.contract["field_mappings"][view_name] = {}
                    self.contract["field_mappings"][view_name][path] = list(schema.keys()) if isinstance(schema, dict) else []
    
    def validate(self) -> List[str]:
        """Validate the contract before generation."""
        errors = []
        
        # Check that every route has a consumer
        route_paths = {r["path"] for r in self.contract["routes"]}
        consumed_routes = set()
        for view in self.contract["views"]:
            consumed_routes.update(view.get("routes_consumed", []))
        
        orphan_routes = route_paths - consumed_routes
        if orphan_routes:
            errors.append(f"Orphan routes (no consumer): {orphan_routes}")
        
        # Check that every view has at least one route
        for view in self.contract["views"]:
            if not view.get("routes_consumed"):
                errors.append(f"View {view['name']} has no route dependencies")
        
        # Check that data sources are specified
        for route in self.contract["routes"]:
            if not route.get("data_source"):
                errors.append(f"Route {route['path']} has no data source")

        # Scan routers/*.py files for route handlers (matching EndpointDiscoverer's pattern)
        routers_dir = self.module_dir / "routers"
        router_route_count = 0
        if routers_dir.is_dir():
            for py_file in routers_dir.glob("*.py"):
                with open(py_file, 'r', encoding='utf-8') as f:
                    content = f.read()
                router_route_count += len(re.findall(r'@router\.(get|post|put|delete|patch)\(', content))

        if not self.contract["routes"] and router_route_count == 0:
            errors.append("No route handlers defined in app.py or routers/*.py")

        return errors
    
    def _save_contract(self):
        """Save contract to contracts.json in the module directory."""
        contract_path = self.module_dir / "contracts.json"
        with open(contract_path, 'w', encoding='utf-8') as f:
            json.dump(self.contract, f, indent=2)
        narrate("Dr. Mira Kessler", f"Contract saved to {contract_path}")
    
    @staticmethod
    def load_contract(module_dir: Path) -> Optional[Dict[str, Any]]:
        """Load existing contract from contracts.json."""
        contract_path = Path(module_dir) / "contracts.json"
        if not contract_path.exists():
            return None
        try:
            with open(contract_path, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception as e:
            narrate("Dr. Mira Kessler", f"Failed to load contract: {e}")
            return None
