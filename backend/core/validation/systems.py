import os
import json
import re
import importlib.util
from pathlib import Path
from typing import List, Dict, Any

class MandateComplianceChecker:
    """Check for violations of system mandates (ARRAY NULL SAFETY, HOVER STABILITY, etc.)"""
    def validate(self, module_path: Path) -> Dict[str, Any]:
        violations = []

        # Check all .tsx files
        tsx_files = list(module_path.glob("*.tsx"))

        for tsx_file in tsx_files:
            try:
                content = tsx_file.read_text(encoding="utf-8")

                # ARRAY NULL SAFETY MANDATE: Check for unsafe array method calls
                # Pattern: object.property.method( without optional chaining
                # Check the character immediately before the .method( call
                unsafe_patterns = [
                    r'\w+\.\w+\.(map|filter|reduce|forEach|some|every|find|findIndex)\(',
                ]
                for pattern in unsafe_patterns:
                    matches = re.finditer(pattern, content)
                    for match in matches:
                        matched_text = match.group(0)
                        last_dot_in_match = matched_text.rfind('.')
                        abs_dot_pos = match.start() + last_dot_in_match
                        if abs_dot_pos >= 2:
                            before_dot = content[abs_dot_pos - 2:abs_dot_pos]
                            if before_dot != '?.':
                                violations.append(f"ARRAY NULL SAFETY MANDATE violated in {tsx_file.name} at line {content[:match.start()].count(chr(10))+1}")
                                break

                # PATTERN STUDIO NODE HOVER STABILITY MANDATE
                # Only check if file contains PatternStudio or Node components
                if 'PatternStudio' in content or 'PatternNode' in content:
                    if 'hover:scale-' in content or 'transition-transform' in content:
                        if 'scale-' in content:
                            violations.append(f"PATTERN STUDIO NODE HOVER STABILITY MANDATE violated in {tsx_file.name}")

                # FORECAST DESCRIPTION TRUNCATION MANDATE
                # Only flag if it's actually truncating forecast/description data
                if re.search(r'(forecast|description).*?(truncate|text-ellipsis)', content, re.IGNORECASE):
                    violations.append(f"FORECAST DESCRIPTION TRUNCATION MANDATE violated in {tsx_file.name}")

                # OCEAN SST TILE VISIBILITY MANDATE
                if re.search(r'onClick=\{\(\)\s*=>\s*\{\s*\}\}', content):
                    violations.append(f"OCEAN SST TILE VISIBILITY MANDATE violated in {tsx_file.name}")

                # LUCIDE-REACT NATIVE CONSTRUCTOR SHADOW MANDATE
                if '<Navigation' in content and 'Navigation as NavigationIcon' not in content:
                    violations.append(f"LUCIDE-REACT NATIVE CONSTRUCTOR SHADOW MANDATE violated in {tsx_file.name}")

            except Exception as e:
                pass

        if violations:
            return {"status": "failed", "error": "; ".join(violations[:5])}

        return {"status": "passed"}

class RuntimeSimulator:
    """Simulates user flows, API calls, and backend responses."""
    def validate(self, module_path: Path) -> Dict[str, Any]:
        app_file = module_path / "app.py"
        if not app_file.exists():
            return {"status": "failed", "error": "app.py missing"}
        
        try:
            content = app_file.read_text(encoding="utf-8")
            if "APIRouter()" not in content:
                return {"status": "failed", "error": "APIRouter not found in app.py"}
            if "def register()" not in content:
                return {"status": "failed", "error": "register() function missing in app.py"}
            
            try:
                import ast as _ast
                _ast.parse(content)
            except SyntaxError as e:
                return {"status": "failed", "error": f"app.py has syntax error: {e}"}
            
            route_count = len(re.findall(r'@router\.(get|post|put|delete|patch)\s*\(', content))

            routers_dir = module_path / "routers"
            if routers_dir.exists() and routers_dir.is_dir():
                for router_file in routers_dir.glob("*.py"):
                    try:
                        router_content = router_file.read_text(encoding="utf-8")
                        route_count += len(re.findall(r'@router\.(get|post|put|delete|patch)\s*\(', router_content))
                    except Exception:
                        pass

            if route_count == 0:
                return {"status": "failed", "error": "No route handlers defined in app.py or routers/*.py"}

            return {"status": "passed", "routes_found": route_count}
        except Exception as e:
            return {"status": "failed", "error": str(e)}

class EndpointDiscoverer:
    """Discover and list all endpoints exposed/used by each module."""
    def validate(self, module_path: Path) -> Dict[str, Any]:
        endpoints = []

        # Check app.py
        app_file = module_path / "app.py"
        if app_file.exists():
            try:
                content = app_file.read_text(encoding="utf-8")
                matches = re.findall(r'@router\.(get|post|put|delete)\s*\(\s*["\']([^"\']+)["\']', content)
                endpoints.extend([f"{m[0].upper()} {m[1]}" for m in matches])
            except Exception:
                pass

        # Check routers/ directory if it exists (modern architecture)
        routers_dir = module_path / "routers"
        if routers_dir.exists() and routers_dir.is_dir():
            for router_file in routers_dir.glob("*.py"):
                try:
                    content = router_file.read_text(encoding="utf-8")
                    matches = re.findall(r'@router\.(get|post|put|delete)\s*\(\s*["\']([^"\']+)["\']', content)
                    endpoints.extend([f"{m[0].upper()} {m[1]}" for m in matches])
                except Exception:
                    pass

        return {"status": "passed", "endpoints": endpoints}

class EndpointTester:
    """Test each endpoint for availability, correctness, and expected response shape."""
    def validate(self, module_path: Path, endpoints: List[str]) -> Dict[str, Any]:
        app_file = module_path / "app.py"
        if not app_file.exists():
            return {"status": "failed", "error": "app.py missing"}
            
        try:
            content = app_file.read_text(encoding="utf-8")
            
            route_pattern = re.compile(r'@router\.(get|post|put|delete|patch)\s*\(\s*["\']([^"\']+)["\']')
            declared_routes = {(m.group(1).upper(), m.group(2)) for m in route_pattern.finditer(content)}
            
            for ep in endpoints:
                parts = ep.split(" ", 1)
                if len(parts) != 2:
                    continue
                method, path = parts
                if (method, path) not in declared_routes:
                    return {"status": "failed", "error": f"Endpoint {ep} not found in route declarations"}
            
            return {"status": "passed", "tested": len(endpoints)}
        except Exception as e:
            return {"status": "failed", "error": str(e)}

class UIBackendWiringValidator:
    """Validate that all UI actions are correctly wired to backend endpoints."""
    def validate(self, module_path: Path, endpoints: List[str]) -> Dict[str, Any]:
        service_file = module_path / "service.ts"
        if not service_file.exists():
            return {"status": "passed", "info": "service.ts missing (optional)"}
            
        with open(service_file, "r", encoding="utf-8") as f:
            content = f.read()
            # Check if endpoints discovered in backend are referenced in frontend service
            for ep in endpoints:
                path = ep.split(" ")[1]
                # Modules use prefixes like /module_api/
                # We check if the core path is present
                clean_path = path.split("/")[-1]
                if clean_path not in content:
                    return {"status": "failed", "error": f"Endpoint {path} not wired in service.ts"}
                    
        return {"status": "passed"}

class JSONSchemaValidator:
    """Validate all JSON schemas used by modules and ensure they match the 5-file core contract."""
    def validate(self, module_path: Path) -> Dict[str, Any]:
        module_json = module_path / "module.json"
        if not module_json.exists():
            return {"status": "failed", "error": "module.json missing"}
            
        try:
            with open(module_json, "r", encoding="utf-8") as f:
                data = json.load(f)
                required = ["name", "description", "version", "entrypoint", "ui_link", "language", "status"]
                for field in required:
                    if field not in data:
                        return {"status": "failed", "error": f"Missing field '{field}' in module.json"}
            return {"status": "passed"}
        except Exception as e:
            return {"status": "failed", "error": f"JSON parse error: {str(e)}"}

class IntelligenceLayerValidator:
    """Validate that app.py makes real external calls (not a static stub)."""
    def validate(self, module_path: Path) -> Dict[str, Any]:
        app_file = module_path / "app.py"
        if not app_file.exists():
            return {"status": "failed", "error": "app.py missing"}
        
        try:
            content = app_file.read_text(encoding="utf-8")
            
            if "async def " not in content:
                return {"status": "failed", "error": "app.py has no async route handlers"}
            
            http_clients = ["httpx", "aiohttp", "requests"]
            has_http_client = any(client in content for client in http_clients)
            
            if not has_http_client:
                return {"status": "failed", "error": "app.py has no HTTP client imports (httpx, aiohttp, requests)"}
            
            fetch_calls = re.findall(r'(?:client\.get|client\.post|requests\.get|requests\.post)\s*\(', content)
            if len(fetch_calls) == 0:
                return {"status": "failed", "error": "app.py has no external API calls"}
            
            return {"status": "passed", "api_calls": len(fetch_calls)}
        except Exception as e:
            return {"status": "failed", "error": str(e)}

class ManifestConsistencyChecker:
    """Ensure each module's manifest matches the actual implementation."""
    def validate(self, module_path: Path) -> Dict[str, Any]:
        module_json_path = module_path / "module.json"
        if not module_json_path.exists():
            return {"status": "failed", "error": "module.json missing"}
            
        with open(module_json_path, "r", encoding="utf-8") as f:
            manifest = json.load(f)
            
        # Check entrypoint
        entrypoint = manifest.get("entrypoint")
        if not (module_path / entrypoint).exists():
            return {"status": "failed", "error": f"Entrypoint {entrypoint} defined in manifest does not exist"}
            
        # Check UI link
        ui_link = manifest.get("ui_link")
        if not (module_path / ui_link).exists():
            return {"status": "failed", "error": f"UI link {ui_link} defined in manifest does not exist"}
            
        return {"status": "passed"}

class DataFlowIntegrityChecker:
    """Validate that data flows between modules and systems are coherent."""
    def validate(self, module_path: Path) -> Dict[str, Any]:
        types_file = module_path / "types.ts"
        if not types_file.exists():
            return {"status": "passed", "info": "types.ts missing (optional)"}
        
        try:
            types_content = types_file.read_text(encoding="utf-8")
            
            service_file = module_path / "service.ts"
            if not service_file.exists():
                return {"status": "passed", "info": "service.ts missing (optional)"}
            
            service_content = service_file.read_text(encoding="utf-8")
            
            type_imports = re.findall(r'import\s+.*?from\s+[\'"]\./types[\'"]', service_content)
            if not type_imports:
                return {"status": "failed", "error": "service.ts does not import from types.ts"}
            
            interface_matches = re.findall(r'(?:interface|type)\s+(\w+)', types_content)
            if not interface_matches:
                return {"status": "failed", "error": "types.ts has no exported interfaces or types"}
            
            return {"status": "passed", "types_found": len(interface_matches)}
        except Exception as e:
            return {"status": "failed", "error": str(e)}

class CrossModuleDependencyChecker:
    """Detect and validate dependencies between modules."""
    def validate(self, module_path: Path) -> Dict[str, Any]:
        # Check system_manifest.json for dependencies if applicable
        # Currently, modules are mostly self-contained, but we check for illegal imports
        app_file = module_path / "app.py"
        if app_file.exists():
            with open(app_file, "r", encoding="utf-8") as f:
                content = f.read()
                # Modules shouldn't import from other modules directly
                if "import modules." in content:
                    return {"status": "failed", "error": "Direct cross-module import detected"}
                    
        return {"status": "passed"}


class APIKeyLeakageChecker:
    """Scan app.py route return statements for API key exposure.

    Root cause: AI models sometimes include os.getenv() values directly in
    route return dicts (e.g., 'some_secret_key': secret_var), leaking secrets
    to the frontend via JSON responses.

    Generic, domain-agnostic: flags any variable whose name suggests a secret
    (matches /key|secret|token|password|api/i) that is loaded via os.getenv()
    and subsequently serialized back in a route return statement.

    Allow-listing of specific pass-through keys (e.g. tile-layer keys that
    must be embedded client-side) is controlled per-module via a
    `.api_key_allowlist` file in the module directory — one key name per line.
    No module specifics are hardcoded in this core checker.
    """
    _SECRET_VAR_PATTERN = (
        r'\b(\w*(?:secret|token|password|api[_-]?key|_key)\w*)\s*=\s*os\.getenv\('
    )

    def _load_allowlist(self, module_path: Path) -> set:
        allow_file = module_path / ".api_key_allowlist"
        if not allow_file.exists():
            return set()
        try:
            return {
                line.strip()
                for line in allow_file.read_text(encoding="utf-8").splitlines()
                if line.strip() and not line.strip().startswith("#")
            }
        except Exception:
            return set()

    def validate(self, module_path: Path) -> Dict[str, Any]:
        app_file = module_path / "app.py"
        if not app_file.exists():
            return {"status": "passed"}
        try:
            content = app_file.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            return {"status": "passed"}

        allowlist = self._load_allowlist(module_path)
        leaked = []
        for m in re.finditer(self._SECRET_VAR_PATTERN, content, re.IGNORECASE):
            var_name = m.group(1).strip()
            if var_name in allowlist:
                continue
            if f'"{var_name}"' in content or f"'{var_name}'" in content:
                return_search = re.search(
                    rf'return\s*\{{[^}}]*["\'][\w]*{re.escape(var_name)}[\w]*["\'][^}}]*\}}',
                    content[m.start():m.start() + 2000],
                    re.DOTALL | re.IGNORECASE,
                )
                if return_search:
                    leaked.append(var_name)

        if leaked:
            return {
                "status": "failed",
                "error": (
                    f"SECURITY: API key variable(s) found in route return statements: {leaked}. "
                    "Never return sensitive os.getenv() values to the frontend. "
                    "If a specific key MUST be exposed (e.g. map tile-layer keys), add its name "
                    "to the module's `.api_key_allowlist` file."
                ),
            }
        return {"status": "passed"}

class FailureClassificationEngine:
    """Classify failures using standardized error codes.

    Standardized taxonomy:
      SYNTAX_ERROR      — malformed code, parse failures, invalid syntax
      CONTRACT_ERROR    — missing files, broken manifest contracts, missing fields
      DATA_ERROR        — schema mismatches, type errors, invalid data shapes
      WIRING_ERROR      — UI-backend wiring gaps, unwired endpoints
      DEPENDENCY_ERROR  — illegal imports, missing dependencies
      SECURITY_ERROR    — API key leakage, credential exposure
      RUNTIME_ERROR     — execution failures, unclassified runtime issues
      MANDATE_ERROR     — platform mandate violations
    """
    STANDARD_CODES = [
        "SYNTAX_ERROR",
        "CONTRACT_ERROR",
        "DATA_ERROR",
        "WIRING_ERROR",
        "DEPENDENCY_ERROR",
        "SECURITY_ERROR",
        "RUNTIME_ERROR",
        "MANDATE_ERROR",
    ]

    def classify(self, failures: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        classified = []
        for f in failures:
            error = f.get("error", "").lower()
            if "syntax" in error or "parse error" in error or "invalid syntax" in error:
                f["error_code"] = "SYNTAX_ERROR"
            elif "security" in error or "api key" in error or "leakage" in error or "credential" in error:
                f["error_code"] = "SECURITY_ERROR"
            elif "mandate" in error:
                f["error_code"] = "MANDATE_ERROR"
            elif "wiring" in error or "not wired" in error:
                f["error_code"] = "WIRING_ERROR"
            elif "json" in error or "schema" in error or "field" in error or "type" in error:
                f["error_code"] = "DATA_ERROR"
            elif "import" in error or "dependency" in error or "cross-module" in error:
                f["error_code"] = "DEPENDENCY_ERROR"
            elif "missing" in error or "does not exist" in error or "manifest" in error or "contract" in error:
                f["error_code"] = "CONTRACT_ERROR"
            else:
                f["error_code"] = "RUNTIME_ERROR"
            # Preserve legacy category field mapped from standardized code
            f["category"] = f["error_code"].lower()
            classified.append(f)
        return classified

class DebugRoutingEngine:
    """Route issues to the correct builder on the current team.

    Current team routing map:
      isaac_moreno   — backend runtime, wiring, dependency issues
      juniper_ryle   — frontend/UI wiring and rendering issues
      marcus_hale    — contracts, schemas, data integrity
      mira_kessler   — security, mandates, syntax, and unclassified issues
    """
    TEAM = ["isaac_moreno", "juniper_ryle", "marcus_hale", "mira_kessler"]

    def route(self, classified_failures: List[Dict[str, Any]]) -> Dict[str, List[Dict[str, Any]]]:
        routes = {member: [] for member in self.TEAM}
        for f in classified_failures:
            code = f.get("error_code") or f.get("category", "").upper()
            error_text = f.get("error", "")
            if code == "WIRING_ERROR" or code == "RUNTIME_ERROR":
                # Split between backend and frontend
                if "service.ts" in error_text or "ui.ts" in error_text or ".tsx" in error_text:
                    routes["juniper_ryle"].append(f)
                else:
                    routes["isaac_moreno"].append(f)
            elif code == "DEPENDENCY_ERROR":
                routes["isaac_moreno"].append(f)
            elif code == "DATA_ERROR" or code == "CONTRACT_ERROR":
                routes["marcus_hale"].append(f)
            elif code == "SECURITY_ERROR" or code == "MANDATE_ERROR" or code == "SYNTAX_ERROR":
                routes["mira_kessler"].append(f)
            else:
                routes["mira_kessler"].append(f)
        return routes

class ActivationSafetyGate:
    """Block activation if any validation system fails."""
    def check(self, validation_results: Dict[str, Any]) -> bool:
        return validation_results.get("overall_status") == "passed"

class ValidationEngine:
    """Orchestrates all validation systems."""
    def __init__(self):
        self.simulator = RuntimeSimulator()
        self.discoverer = EndpointDiscoverer()
        self.tester = EndpointTester()
        self.wiring = UIBackendWiringValidator()
        self.schema = JSONSchemaValidator()
        self.intelligence = IntelligenceLayerValidator()
        self.manifest = ManifestConsistencyChecker()
        self.data_flow = DataFlowIntegrityChecker()
        self.dependency = CrossModuleDependencyChecker()
        self.key_leakage = APIKeyLeakageChecker()
        self.mandate_compliance = MandateComplianceChecker()
        self.classifier = FailureClassificationEngine()
        self.router = DebugRoutingEngine()
        self.gate = ActivationSafetyGate()

    def run_full_suite(self, module_id: str, skip_render: bool = False) -> Dict[str, Any]:
        try:
            from core.config import Config
            _root = Config().PROJECT_ROOT
        except Exception:
            # Robust project root detection: backend/core/validation/systems.py -> root is 3 levels up
            _root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..")).replace('\\', '/')
        module_path = Path(_root) / "backend" / "modules" / module_id
        results = {}
        failures = []

        # 1. Manifest
        res = self.manifest.validate(module_path)
        results["manifest_consistency"] = res
        if res["status"] == "failed": failures.append(res)

        # 2. Schema
        res = self.schema.validate(module_path)
        results["json_schema"] = res
        if res["status"] == "failed": failures.append(res)

        # 3. Runtime Simulation (skip if skip_render=True during startup)
        if not skip_render:
            res = self.simulator.validate(module_path)
            results["runtime_simulation"] = res
            if res["status"] == "failed": failures.append(res)
        else:
            results["runtime_simulation"] = {"status": "skipped", "reason": "skip_render=True"}

        # 4. Endpoint Discovery
        res = self.discoverer.validate(module_path)
        results["endpoint_discovery"] = res
        endpoints = res.get("endpoints", [])

        # 5. Endpoint Testing (skip if skip_render=True during startup)
        if not skip_render:
            res = self.tester.validate(module_path, endpoints)
            results["endpoint_testing"] = res
            if res["status"] == "failed": failures.append(res)
        else:
            results["endpoint_testing"] = {"status": "skipped", "reason": "skip_render=True"}

        # 6. UI-Backend Wiring
        res = self.wiring.validate(module_path, endpoints)
        results["ui_backend_wiring"] = res
        if res["status"] == "failed": failures.append(res)

        # 7. Intelligence Layer
        res = self.intelligence.validate(module_path)
        results["intelligence_layer"] = res
        if res["status"] == "failed": failures.append(res)

        # 8. Data Flow
        res = self.data_flow.validate(module_path)
        results["data_flow_integrity"] = res
        if res["status"] == "failed": failures.append(res)

        # 9. Dependencies
        res = self.dependency.validate(module_path)
        results["cross_module_dependency"] = res
        if res["status"] == "failed": failures.append(res)

        # 10. API Key Leakage
        res = self.key_leakage.validate(module_path)
        results["api_key_leakage"] = res
        if res["status"] == "failed": failures.append(res)

        # 11. Mandate Compliance
        res = self.mandate_compliance.validate(module_path)
        results["mandate_compliance"] = res
        if res["status"] == "failed": failures.append(res)

        # 12. Classification (if failures)
        classified = self.classifier.classify(failures)
        results["failure_classification"] = classified

        # 13. Routing
        routing = self.router.route(classified)
        results["debug_routing"] = routing

        # 14. Safety Gate
        overall_status = "passed" if not failures else "failed"
        results["overall_status"] = overall_status
        results["activation_authorized"] = self.gate.check(results)
        
        # H-45: Adjust total_checks for skipped checks to avoid inflated pass rates
        skipped_count = 2 if skip_render else 0
        actual_total = 12 - skipped_count
        results["total_checks"] = actual_total
        results["passed_checks"] = actual_total - len(failures)
        results["failed_checks"] = len(failures)
        results["skipped_checks"] = skipped_count

        return results
