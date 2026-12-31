import os
import sys
import argparse
import logging
from typing import Dict, Any
from persona_logger import narrate

# Initialize logger
logger = logging.getLogger("Validator")
if not logger.handlers:
    logger.setLevel(logging.INFO)
    handler = logging.StreamHandler()
    formatter = logging.Formatter("[%(asctime)s] [VALIDATOR] %(levelname)s: %(message)s")
    handler.setFormatter(formatter)
    logger.addHandler(handler)

# Global paths for robust validation
backend_dir = os.path.dirname(os.path.abspath(__file__))

def validate_module(module_name: str, metadata: Dict[str, Any] = None, check_live: bool = False) -> bool:
    """
    Performs structural and functional validation of a module using BuildGate.
    """
    from schemas.build_gate import build_gate
    module_path = os.path.join(backend_dir, 'modules', module_name)
    
    narrate("Dr. Mira Kessler", f"Validating integrity of '{module_name}'...")
    
    if not os.path.exists(module_path):
        narrate("Marcus Hale", f"FAILED: Directory {module_name} not found.")
        return False
        
    # Read files into a blob for BuildGate — recursive to capture all subcomponents
    blob = {}
    try:
        for dirpath, dirnames, filenames in os.walk(module_path):
            dirnames[:] = [d for d in dirnames if d not in ("node_modules", "__pycache__", ".git", "venv")]
            for filename in filenames:
                if filename in build_gate.REQUIRED_FILES or filename.endswith((".py", ".tsx", ".ts", ".html", ".json", ".css", ".env")):
                    file_path = os.path.join(dirpath, filename)
                    rel_path = os.path.relpath(file_path, module_path)
                    try:
                        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                            blob[rel_path] = f.read()
                    except Exception:
                        pass
    except Exception as e:
        narrate("Dr. Mira Kessler", f"FAILED: Could not read module files: {e}")
        return False

    # Perform static structural validation
    is_valid, errors = build_gate.validate_blob(module_name, blob)
    
    if not is_valid:
        narrate("Dr. Mira Kessler", f"FAILED Structural Integrity: {'; '.join(errors)}")
        return False

    # Scan app.py and routers/*.py for route handlers (matching EndpointDiscoverer's pattern)
    route_count = 0
    app_py_path = os.path.join(module_path, "app.py")
    if os.path.exists(app_py_path):
        try:
            with open(app_py_path, "r", encoding="utf-8", errors="ignore") as f:
                route_count += sum(1 for line in f if "@app." in line or "@router." in line)
        except Exception:
            pass

    routers_dir = os.path.join(module_path, "routers")
    if os.path.isdir(routers_dir):
        for fname in os.listdir(routers_dir):
            if fname.endswith(".py"):
                try:
                    with open(os.path.join(routers_dir, fname), "r", encoding="utf-8", errors="ignore") as f:
                        route_count += sum(1 for line in f if "@router." in line)
                except Exception:
                    pass

    if route_count == 0:
        narrate("Dr. Mira Kessler", f"FAILED: No route handlers defined in app.py or routers/*.py for '{module_name}'.")
        return False

    # Optional metadata-driven check (e.g. if IntegrationEngine already loaded a router)
    if metadata and "router" not in metadata and "app" not in metadata:
         narrate("Dr. Mira Kessler", f"WARNING: Module '{module_name}' metadata missing router/app object.")

    # Check that the JS bundle was actually produced by esbuild AND is a real compiled
    # bundle, not the on-page "BUILD FAILED" error stub that build.py writes in place of
    # a failed esbuild output (see write_build_failure_bundle in build.py). Previously this
    # only checked os.path.exists(), so a module whose build failed — and which build.py
    # deliberately still writes a bundle for, so the page shows the error instead of going
    # blank — was reported here as "SUCCESS ... passed validation", hiding real failures
    # from anything that trusts this validator (deployment, repair convergence checks, etc).
    built_js = os.path.join(backend_dir, "static", "built", "modules", module_name, "index.js")
    if not os.path.exists(built_js):
        narrate("Dr. Mira Kessler", f"FAILED: Bundle missing for '{module_name}' — index.js not found in static/built.")
        return False
    try:
        with open(built_js, "r", encoding="utf-8", errors="ignore") as f:
            _built_js_head = f.read(4096)
        if "BUILD FAILED:" in _built_js_head and "console.error(" in _built_js_head:
            narrate("Dr. Mira Kessler", f"FAILED: '{module_name}' bundle is a build-failure stub, not a real compiled bundle — esbuild did not succeed.")
            return False
    except Exception as e:
        narrate("Dr. Mira Kessler", f"FAILED: Could not read bundle for '{module_name}': {e}")
        return False

    narrate("Dr. Mira Kessler", f"SUCCESS: '{module_name}' passed validation.")
    return True

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("module", help="Module name to validate")
    parser.add_argument("--live", action="store_true", help="Perform live functional checks")
    args = parser.parse_args()
    
    if validate_module(args.module, check_live=args.live):
        sys.exit(0)
    else:
        sys.exit(1)

if __name__ == "__main__":
    main()