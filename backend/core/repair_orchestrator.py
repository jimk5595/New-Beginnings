import json
import ast
import logging
import asyncio
import os
import time
import re
import re as _re
from pathlib import Path
from typing import List, Dict, Tuple
from persona_logger import narrate
from core.system_status import system_monitor
from core.integration_engine import get_registry, run_discovery_and_registration
from validator import validate_module
from core.validation.systems import ValidationEngine
from core.deterministic_repair import DeterministicRepairEngine

logger = logging.getLogger("RepairOrchestrator")

# FIX 4: Error deduplication helper
def _deduplicate_errors(errors: List[Dict]) -> List[Dict]:
    """
    Deduplicate errors by normalizing error messages and grouping by (error_type, target_file).
    Strips [ErrorBoundary] prefixes, line numbers, and stack traces for comparison.
    """
    if not errors:
        return []

    def _normalize_error(err: Dict) -> Tuple[str, str, str]:
        """Returns (error_type, normalized_message, target_file) for grouping."""
        msg = err.get('text', '')
        msg = re.sub(r'^\[ErrorBoundary\]\s*', '', msg)
        
        # BUG-04 FIX: Format-complete normalization that handles all error location formats
        # Strip 'at line N' format
        msg = re.sub(r'\s+at\s+line\s+\d+', '', msg)
        
        # Strip ':LINE:COL' format (esbuild style)
        msg = re.sub(r':\d+:\d+', '', msg)
        
        # Strip standalone ':LINE' format
        msg = re.sub(r':\d+(?!\d)', '', msg)
        
        # Strip 'at file:LINE:COL' format
        msg = re.sub(r'\s*at\s+\S+:\d+:\d+', '', msg)
        
        msg = msg.strip()

        error_type = err.get('category', 'unknown')
        target_file = err.get('file', 'unknown')
        return (error_type, msg[:200], target_file)

    seen = {}
    deduped = []
    for err in errors:
        key = _normalize_error(err)
        if key not in seen:
            seen[key] = err
            deduped.append(err)

    # BUG-04 FIX: Sort by category/file/message but DO NOT modify IDs
    # Original IDs are preserved from the input list
    deduped.sort(key=lambda e: (e.get('category', ''), e.get('file', ''), _normalize_error(e)[1]))
    return deduped


def _count_build_errors(build_output: str) -> int:
    """
    Count actual build failures from build.py output.
    Only counts real failure markers, not warnings or persona narration.
    """
    if not build_output:
        return 0
    
    failure_markers = [
        "FAILED modules:",
        "IMPORT_FAILED",
        "esbuild FAILED",
        "Bundle rebuild did not succeed",
        "TYPE CHECK FAILED",
        "VALIDATION FAILED",
        "POST-MERGE STRUCTURAL VALIDATION FAILED",
        "VERIFICATION GATE FAILED",
        "PYTHON SEMANTIC FAILED",
        "IMPORT SMOKE TEST FAILED",
    ]
    
    count = 0
    for marker in failure_markers:
        count += build_output.count(marker)
    return count


def _build_succeeded(build_output: str) -> bool:
    """
    Check if build succeeded (no failure markers).
    """
    return _count_build_errors(build_output) == 0


def _extract_esbuild_error_blocks(build_out: str, max_blocks: int = 10, block_chars: int = 2000) -> List[str]:
    """
    esbuild's real diagnostics are multi-line: a 'X [ERROR] <message>' line, then a
    SEPARATE 'index.tsx:LINE:COL:' location line, then a code-frame snippet. A naive
    per-line keyword filter (the old approach here) captured only the bare message
    line and threw away the line:col + code frame — the exact information a targeted
    patch needs to find the right spot in a large file, which is why esbuild repairs
    kept failing. This mirrors the proven extraction in tools/integration.py: find
    each error marker and keep everything from the marker up to the next marker (or
    end of output), so the message, location, and code frame travel together.
    """
    if not build_out:
        return []
    markers = []
    for marker in ("[ERROR]", "[duplicate-object-key]"):
        start = 0
        while True:
            i = build_out.find(marker, start)
            if i == -1:
                break
            markers.append(i)
            start = i + len(marker)
    if not markers:
        return []
    markers = sorted(set(markers))
    blocks = []
    for idx, m in enumerate(markers):
        next_m = markers[idx + 1] if idx + 1 < len(markers) else len(build_out)
        start = max(0, m - 4)  # keep the leading glyph ("X " / "✘ ") before the marker
        block = build_out[start:min(next_m, start + block_chars)].strip()
        if block and block not in blocks:
            blocks.append(block)
        if len(blocks) >= max_blocks:
            break
    return blocks


class RuntimeSimulator:
    """Simulates runtime behavior to validate route registration."""

    def __init__(self, module_path):
        self.module_path = Path(module_path)

    def validate(self):
        app_file = self.module_path / "app.py"
        if not app_file.exists():
            return {"valid": False, "error": "No app.py found"}

        # Count routes in app.py
        route_count = 0
        with open(app_file, "r") as f:
            for line in f:
                if re.match(r'^@app\.(get|post|put|delete|patch)\(', line.strip()):
                    route_count += 1

        # Scan routers/*.py files for additional @router decorators
        routers_dir = self.module_path / "routers"
        if routers_dir.is_dir():
            for router_file in routers_dir.glob("*.py"):
                with open(router_file, "r") as f:
                    for line in f:
                        if re.match(r'^@router\.(get|post|put|delete|patch)\(', line.strip()):
                            route_count += 1

        if route_count == 0:
            return {"valid": False, "error": "No route handlers defined in app.py or routers/*.py"}

        return {"valid": True, "route_count": route_count}


def _normalize_error_signature(error_text: str) -> str:
    """Extract normalized error signature for retry tracking.
    
    MERGE-STEP HARDENING: Strips line numbers, file paths, and variable details
    to create a stable signature for grouping identical error types.
    """
    import re as _re
    
    # Remove line numbers
    sig = _re.sub(r'line \d+', 'line N', error_text)
    # Remove column numbers
    sig = _re.sub(r'column \d+', 'column N', sig)
    # Remove file paths
    sig = _re.sub(r'[/\\][\w./\\-]+', 'PATH', sig)
    # Remove variable names in quotes
    sig = _re.sub(r"'[^']*'", "'VAR'", sig)
    sig = _re.sub(r'"[^"]*"', '"VAR"', sig)
    # Remove numbers
    sig = _re.sub(r'\b\d+\b', 'N', sig)
    # Truncate to first 200 chars
    return sig[:200].strip()


class RepairOrchestrator:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(RepairOrchestrator, cls).__new__(cls)
            cls._instance.is_monitoring = False
            cls._instance._modules_being_repaired = set()
            cls._instance.backend_dir = Path(__file__).parent.parent
            cls._instance.root_dir = cls._instance.backend_dir.parent
            cls._instance.validation_engine = ValidationEngine()
            cls._instance._monitoring_task = None
            # Tracks last repair attempt time and failure count per module.
            # Prevents infinite repair loops when a bundle is consistently broken.
            cls._instance._repair_attempts = {}  # name → [last_time, count]
            # Queue of modules whose build pipeline terminated with BUILD FAILED.
            # Populated by mark_build_failed() (called from llm_router.py at every
            # terminal failure point). Drained by the monitoring loop, which runs a
            # render check + targeted repair on each queued module.
            # Format: {module_name: {"error": str, "queued_at": float}}
            cls._instance._failed_build_queue = {}
            # Per-module timestamps of the last deep-health render check.
            # Sections 1-3 of the monitoring loop only catch file changes, missing
            # bundles, and terminal build failures — a module whose routes return
            # HTTP 200 with all-empty payloads (swallowed upstream exceptions,
            # expired API keys, dead upstream URLs) passes every one of those
            # checks while its pages render with no data. The deep-health sweep
            # re-runs the full render check (including API empty-data detection)
            # against one due module per cycle.
            cls._instance._deep_health_last = {}
            # Lifetime repair-attempt counter per module, independent of the
            # sliding 5-minute throttle in _repair_attempts. Without this, a
            # module that is fundamentally broken (can never reach HEALTHY)
            # gets re-queued forever by the missing-bundle check and the
            # 30-minute deep-health sweep — costing a fresh batch of LLM calls
            # every few minutes, indefinitely, with no backstop, for as long
            # as the server stays up. Once a module exceeds
            # _MAX_LIFETIME_REPAIR_ATTEMPTS total cycles, it is quarantined
            # and skipped by auto-repair until manually cleared.
            cls._instance._repair_lifetime_attempts = {}  # name → int
            cls._instance._quarantined_modules = set()
            # Timestamp (time.time()) each module was quarantined at. Quarantine
            # previously had NO expiry — a module that hit 8 lifetime repair
            # attempts (e.g. during a bad run of LLM outputs, or while a now-fixed
            # upstream dependency was down) stayed blacklisted from auto-repair
            # FOREVER until someone manually called clear_quarantine(). Combined
            # with _QUARANTINE_TTL_SECONDS below, quarantine now auto-expires so a
            # single bad patch window doesn't permanently blacklist a module.
            cls._instance._quarantine_timestamps = {}  # name → float
            # Set True transiently inside _trigger_repair_routine when a render-check
            # failure is due to tooling (Playwright missing/crashed), not a code defect,
            # so the just-incremented lifetime-attempt counter can be reverted. Initialized
            # here defensively in case any future code path reads it before it's first set.
            cls._instance._last_repair_env_error = False
        return cls._instance

    _MAX_LIFETIME_REPAIR_ATTEMPTS = 8
    # How long a module stays quarantined before auto-repair is re-enabled for it
    # automatically. Quarantine is a circuit-breaker against burning LLM calls on
    # an unfixable module, not a permanent sentence — after this window, whatever
    # caused the 8 failed cycles (a bad LLM output streak, a since-fixed upstream
    # API, a since-patched sibling file) may no longer apply, so it's worth one
    # more automatic attempt rather than requiring a human to remember to call
    # clear_quarantine() forever.
    _QUARANTINE_TTL_SECONDS = int(os.getenv("REPAIR_QUARANTINE_TTL_HOURS", "24")) * 60 * 60

    
    def _check_build_lock(self, module_name: str) -> bool:
        """
        Returns True if module_name has an ACTIVE (non-stale) .building lock — a
        build/repair is genuinely in progress and the caller should leave it alone.
        FIX 6: Uses PID + heartbeat system. A lock is stale only if:
        1. Heartbeat timestamp is older than 5 minutes AND
        2. The owning PID is no longer alive
        """
        from core.build_lock import is_build_lock_active, read_build_lock, remove_build_lock
        
        lock_path = self.backend_dir / "modules" / module_name / ".building"
        if not lock_path.exists():
            return False
        
        if is_build_lock_active(str(lock_path)):
            return True
        
        lock_data = read_build_lock(str(lock_path))
        if lock_data is None:
            return False
        
        heartbeat_age = time.time() - lock_data.get("heartbeat", lock_data.get("timestamp", time.time()))
        
        remove_build_lock(str(lock_path))
        narrate(
            "Integrity Monitor",
            f"STALE LOCK: '{module_name}' had an orphaned .building lock "
            f"({heartbeat_age / 60:.0f} min old) — removed, module is no longer stuck.",
        )
        try:
            from memory_system.memory_core import MemoryEngine
            MemoryEngine().log_repair_attempt(
                module_name=module_name,
                category="build_lock",
                issue_text=(
                    f"Orphaned .building lock detected and auto-cleared after "
                    f"{heartbeat_age / 60:.0f} minutes — the build/repair that created it never "
                    "completed cleanly (crash or an exit path with no lock cleanup)."
                ),
                outcome="stale_lock",
            )
        except Exception:
            pass
        return False

    def clear_quarantine(self, module_name: str) -> None:
        """Manually re-enable auto-repair for a module that was quarantined."""
        self._quarantined_modules.discard(module_name)
        self._repair_lifetime_attempts.pop(module_name, None)
        self._quarantine_timestamps.pop(module_name, None)
        narrate("System", f"Quarantine cleared for '{module_name}' — auto-repair re-enabled.")

    def _is_quarantined(self, module_name: str) -> bool:
        """Checks quarantine status, auto-expiring it after _QUARANTINE_TTL_SECONDS
        so a module isn't blacklisted forever by one bad patch window."""
        if module_name not in self._quarantined_modules:
            return False
        quarantined_at = self._quarantine_timestamps.get(module_name, 0)
        if (time.time() - quarantined_at) >= self._QUARANTINE_TTL_SECONDS:
            self._quarantined_modules.discard(module_name)
            self._repair_lifetime_attempts.pop(module_name, None)
            self._quarantine_timestamps.pop(module_name, None)
            narrate("System", f"Quarantine for '{module_name}' auto-expired after {self._QUARANTINE_TTL_SECONDS // 3600}h — auto-repair re-enabled for one more attempt.")
            return False
        return True

    def mark_build_failed(self, module_name: str, error: str) -> None:
        """
        Called by the build pipeline (llm_router.py) when a module build terminates
        with BUILD FAILED after exhausting all internal repair strategies.
        The monitoring loop drains this queue and attempts repair via the
        render-check → targeted-LLM path (a different strategy from the build-time
        repair, which uses deterministic handlers + layout/ui LLM patch).
        """
        self._failed_build_queue[module_name] = {
            "error": error[:500],
            "queued_at": time.time(),
            "retry_count": 0,
        }
        narrate("Integrity Monitor", f"BUILD FAILURE QUEUED for '{module_name}': {error[:120]}. Monitoring loop will attempt post-build repair.")

    async def _verify_tooling_availability(self) -> None:
        """
        ENVIRONMENT HYGIENE: Startup self-test that verifies Playwright, esbuild, and tsc availability.
        Runs once at startup, loudly reports missing tools, and prevents repair attempts from consuming
        lifetime attempts when tooling is missing (BUG-16).
        """
        import subprocess
        import shutil
        
        tools_status = {}
        
        # Check esbuild
        frontend_bin = self.backend_dir / "frontend" / "node_modules" / ".bin"
        esbuild_path = None
        for name in ["esbuild.cmd", "esbuild"]:
            candidate = frontend_bin / name
            if candidate.exists():
                esbuild_path = str(candidate)
                break
        if not esbuild_path:
            esbuild_path = shutil.which("esbuild")
            
        if esbuild_path:
            try:
                result = subprocess.run([esbuild_path, "--version"], capture_output=True, text=True, timeout=5)
                tools_status["esbuild"] = result.returncode == 0
            except Exception:
                tools_status["esbuild"] = False
        else:
            tools_status["esbuild"] = False
        
        # Check tsc (TypeScript compiler)
        tsc_path = None
        for name in ["tsc.cmd", "tsc"]:
            candidate = frontend_bin / name
            if candidate.exists():
                tsc_path = str(candidate)
                break
        if not tsc_path:
            tsc_path = shutil.which("tsc")
            
        if tsc_path:
            try:
                result = subprocess.run([tsc_path, "--version"], capture_output=True, text=True, timeout=5)
                tools_status["tsc"] = result.returncode == 0
            except Exception:
                tools_status["tsc"] = False
        else:
            tools_status["tsc"] = False
        
        # Check Playwright (Python package) - use async API to avoid blocking the event loop
        try:
            import playwright
            from playwright.async_api import async_playwright
            async with async_playwright() as p:
                try:
                    browser = await p.chromium.launch(headless=True)
                    await browser.close()
                    tools_status["playwright"] = True
                except Exception:
                    tools_status["playwright"] = False
        except ImportError:
            tools_status["playwright"] = False
        
        # Report status
        missing_tools = [tool for tool, available in tools_status.items() if not available]
        if missing_tools:
            narrate("System", f"WARNING: Missing or broken tooling detected: {', '.join(missing_tools)}. Repair attempts may fail due to environment issues, not code defects.")
            narrate("System", "Environment errors will NOT consume lifetime repair attempts (BUG-16 protection active).")
        else:
            narrate("System", f"Tooling self-test passed: esbuild, tsc, Playwright all available.")
        
        # Store status for later use
        self._tooling_available = tools_status

    async def run_startup_repair_sequence(self):
        """Triggered at platform startup. Full repair sequence led by the debugging team."""
        narrate("System", "Initiating automatic startup repair sequence...")
        
        # 0. ENVIRONMENT SELF-TEST: Verify tooling availability before any repair attempts
        # This prevents discovering missing tools per-module and burning lifetime attempts
        await self._verify_tooling_availability()
        
        # 1. Alex's Startup Runtime Checks
        narrate("Eliza", "Detecting unmounted components and missing tools...")
        registry = get_registry()
        missing_modules = []
        for name, info in registry.items():
            if info.get("status") == "active":
                mod_path = Path(info.get("module_path", "")) if info.get("module_path") else self.backend_dir / "modules" / name
                if not mod_path.exists():
                    missing_modules.append(name)
        
        if missing_modules:
            narrate("Eliza", f"FAILURE: Detected missing modules in registry: {', '.join(missing_modules)}")
            for mod in missing_modules:
                await self._trigger_repair_routine(mod, "module")
        else:
            narrate("Eliza", "Startup runtime checks passed. No immediate unmounted components detected.")

        # 2. Mira's Deep Code-Level Validation (ValidationEngine — all registered modules)
        # NOTE: Defer render checks during startup - server isn't ready yet (ERR_CONNECTION_REFUSED)
        # Render checks will run in the monitoring loop after startup completes and server is accepting connections
        narrate("Dr. Mira Kessler", "Running deep ValidationEngine suite on all registered modules (render checks deferred until server ready)...")
        for mod_name, info in registry.items():
            if info.get("status") == "active":
                try:
                    # Run static validation only - render checks deferred
                    vresult = self.validation_engine.run_full_suite(mod_name, skip_render=True)
                    if not vresult.get("activation_authorized"):
                        failures = vresult.get("failure_classification", [])
                        narrate("Dr. Mira Kessler", f"Module '{mod_name}' failed deep validation: {[f.get('error') for f in failures]}")
                        # Pass validation failures to repair routine so they can be fixed
                        await self._trigger_repair_routine(mod_name, "module", skip_render=True, validation_failures=failures)
                    else:
                        narrate("Dr. Mira Kessler", f"Module '{mod_name}' passed deep validation.")
                except Exception as e:
                    narrate("Dr. Mira Kessler", f"ValidationEngine error for '{mod_name}': {e}")

        # 3. Marcus Hale's Structural Validation
        narrate("Marcus Hale", "Verifying structural integrity and platform contracts...")
        registry = get_registry()
        for mod_name, info in registry.items():
            if info.get("status") == "error":
                narrate("Marcus Hale", f"FAILURE: Module '{mod_name}' has error status. Running build_gate validation to collect mandate violations...")
                # Use build_gate to detect mandate violations (ARRAY NULL SAFETY, etc.)
                try:
                    from schemas.build_gate import build_gate
                    import os
                    
                    module_path = self.backend_dir / "modules" / mod_name
                    blob = {}
                    
                    # Read all module files into blob
                    for dirpath, dirnames, filenames in os.walk(module_path):
                        dirnames[:] = [d for d in dirnames if d not in ("node_modules", "__pycache__", ".git", "venv")]
                        for filename in filenames:
                            if filename.endswith((".py", ".tsx", ".ts", ".html", ".json", ".css", ".env")):
                                file_path = os.path.join(dirpath, filename)
                                rel_path = os.path.relpath(file_path, module_path)
                                try:
                                    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                                        blob[rel_path] = f.read()
                                except Exception:
                                    pass
                    
                    # Run build_gate validation
                    is_valid, errors = build_gate.validate_blob(mod_name, blob)
                    
                    if not is_valid and errors:
                        # Convert errors to failure format
                        failures = [{"error": err, "category": "mandate_violation"} for err in errors]
                        narrate("Marcus Hale", f"Collected {len(failures)} mandate violation(s) for '{mod_name}'")
                        await self._trigger_repair_routine(mod_name, "module", skip_render=True, validation_failures=failures)
                    else:
                        narrate("Marcus Hale", f"No mandate violations found for '{mod_name}', skipping repair (healthy module).")
                except Exception as e:
                    narrate("Marcus Hale", f"BuildGate validation error for '{mod_name}': {e}. Triggering repair without specific failures...")
                    await self._trigger_repair_routine(mod_name, "module", skip_render=True, validation_failures=None)

        narrate("System", "Startup repair sequence complete. Render checks will run in monitoring loop once server is ready.")

    async def stop_monitoring(self):
        """Cancel the monitoring loop task on server shutdown."""
        self.is_monitoring = False
        if self._monitoring_task and not self._monitoring_task.done():
            self._monitoring_task.cancel()
            try:
                await self._monitoring_task
            except (asyncio.CancelledError, Exception):
                pass
        self._monitoring_task = None

    async def start_continuous_monitoring(self):
        """Alex's continuous monitoring loop."""
        if self.is_monitoring:
            return
        self._validate_monitoring_methods()
        self.is_monitoring = True
        narrate("Eliza", "Starting continuous runtime monitoring...")
        self._monitoring_task = asyncio.create_task(self._monitoring_loop())

    def _validate_monitoring_methods(self) -> None:
        """Startup self-test: verify all methods the monitoring loop calls exist."""
        required_methods = [
            '_trigger_repair_routine', '_run_render_check', '_ensure_live_mount',
            '_check_build_lock', '_is_quarantined', 'mark_build_failed',
        ]
        missing = [m for m in required_methods if not hasattr(self, m) or not callable(getattr(self, m))]
        if missing:
            raise RuntimeError(f"CRITICAL: RepairOrchestrator missing methods required by monitoring loop: {missing}")
        narrate("System", f"Monitoring method validation passed: {len(required_methods)} methods verified.")

    async def _monitoring_loop(self):
        # Track last modified times of module files
        last_mtimes = {}
        # Backoff + max-attempts: if the monitoring loop itself raises unhandled errors
        # repeatedly (e.g., a method missing, a persistent import error), back off and
        # eventually exit rather than spinning forever every 15s.
        _consecutive_errors = 0
        _MAX_CONSECUTIVE_ERRORS = 10
        _BASE_BACKOFF_S = 15
        _MAX_BACKOFF_S = 300

        _MTIMES_SKIP_DIRS = {"node_modules", "venv", ".git", "__pycache__", "dist", "build"}

        def get_all_mtimes():
            mtimes = {}
            modules_path = self.backend_dir / "modules"
            if not modules_path.exists():
                return mtimes
            for root, dirs, files in os.walk(modules_path):
                dirs[:] = [d for d in dirs if d not in _MTIMES_SKIP_DIRS]
                for file in files:
                    if file.endswith(('.py', '.json', '.ts', '.tsx', '.html', '.css')):
                        p = Path(root) / file
                        try:
                            mtimes[str(p)] = p.stat().st_mtime
                        except Exception:
                            pass
            return mtimes

        # Initialize mtimes
        last_mtimes = get_all_mtimes()

        while self.is_monitoring:
            try:
                # 1. Check for file changes (Hot Reloading)
                current_mtimes = get_all_mtimes()
                if current_mtimes != last_mtimes:
                    # ONLY trigger re-sync if a module configuration or entrypoint changed
                    # This prevents the feedback loop of the build process itself
                    all_keys = set(current_mtimes.keys()) | set(last_mtimes.keys())
                    changed_files = [f for f in all_keys if current_mtimes.get(f) != last_mtimes.get(f)]
                    critical_changes = [f for f in changed_files if f.endswith(('module.json', 'app.py'))]
                    
                    if critical_changes:
                        # FILTER: Only re-sync if the folder already contains a module.json
                        # This prevents the monitor from jumping the gun while expansion is still creating the directory.
                        registry = get_registry()
                        ready_to_sync = []
                        for f in critical_changes:
                            # Extract module name from path: .../modules/{name}/module.json
                            mod_match = os.path.basename(os.path.dirname(f))
                            # Skip if a .building lock is active — build is in progress
                            if self._check_build_lock(mod_match):
                                continue
                            if mod_match in registry or os.path.exists(f):
                                ready_to_sync.append(f)
                        
                        if ready_to_sync:
                            # Skip re-sync if repair is in progress for any of these modules
                            if self._modules_being_repaired:
                                narrate("Integrity Monitor", f"Detected file changes in {len(ready_to_sync)} modules, but repair in progress for {len(self._modules_being_repaired)} module(s) — deferring re-sync.")
                            else:
                                # Debounce/Delay to allow batch changes
                                await asyncio.sleep(2)
                                narrate("Integrity Monitor", f"Detected critical file changes in {len(ready_to_sync)} modules. Re-syncing platform...")
                                run_discovery_and_registration()
                                self._ensure_live_mount("*")
                                if hasattr(self, 'on_refresh_callback') and self.on_refresh_callback:
                                    await self.on_refresh_callback()
                    
                    last_mtimes = get_all_mtimes() # Refresh after sync

                # 2. Check for missing bundles (black screen detection)
                registry = get_registry()
                for mod_name, info in registry.items():
                    if info.get("status") == "active":
                        built_js = self.backend_dir / "static" / "built" / "modules" / mod_name / "index.js"
                        if not built_js.exists():
                            # Skip if build is actively in progress
                            if self._check_build_lock(mod_name):
                                continue
                            # Skip if module was just built (files exist on disk)
                            module_dir = self.backend_dir / "modules" / mod_name
                            if module_dir.exists() and (module_dir / "module.json").exists():
                                narrate("Integrity Monitor", f"Bundle not yet generated for '{mod_name}' — deferring (module files exist on disk).")
                                continue
                            narrate("Integrity Monitor", f"MISSING BUNDLE DETECTED for '{mod_name}'. Triggering repair...")
                            system_monitor.update_mount(mod_name, success=False, log="Missing index.js (Bundle Failure)")
                            await self._trigger_repair_routine(mod_name, "module")

                # 3. Drain the failed-build queue — modules whose build pipeline
                # terminated with BUILD FAILED are queued by mark_build_failed().
                # We attempt repair here using a different strategy from the build-
                # time path: render check → RUN_TARGETED_REPAIR_TASK with actual
                # browser errors.  Entries older than 30 minutes are discarded
                # (stale; the user would have retried manually by then).
                _queue_snapshot = list(self._failed_build_queue.items())
                for _fbq_mod, _fbq_info in _queue_snapshot:
                    _fbq_age = time.time() - _fbq_info.get("queued_at", 0)
                    if _fbq_age > 1800:
                        self._failed_build_queue.pop(_fbq_mod, None)
                        narrate("Integrity Monitor", f"FAILED BUILD QUEUE: Discarding stale entry for '{_fbq_mod}' ({_fbq_age/60:.0f} min old).")
                        continue
                    if self._check_build_lock(_fbq_mod):
                        continue
                    narrate("Integrity Monitor", f"FAILED BUILD QUEUE: Attempting post-build repair for '{_fbq_mod}' (build error: {_fbq_info.get('error','?')[:80]})...")
                    # Mount BEFORE diagnostics — otherwise every live API route check
                    # 404s regardless of what app.py actually contains, since the
                    # module was never attached to the running FastAPI app after its
                    # build failed validation (see _ensure_live_mount docstring).
                    self._ensure_live_mount(_fbq_mod)
                    _fbq_ok = await self._trigger_repair_routine(_fbq_mod, "module")
                    if _fbq_ok:
                        narrate("Integrity Monitor", f"FAILED BUILD QUEUE: Post-build repair SUCCEEDED for '{_fbq_mod}'.")
                        # Only remove from queue after successful repair
                        self._failed_build_queue.pop(_fbq_mod, None)
                    else:
                        # Repair failed — check retry count and either re-queue or discard
                        _fbq_retry_count = _fbq_info.get("retry_count", 0)
                        if _fbq_retry_count < 2:
                            # Re-queue with incremented retry count and updated timestamp
                            _fbq_info["retry_count"] = _fbq_retry_count + 1
                            _fbq_info["queued_at"] = time.time()
                            narrate("Integrity Monitor", f"FAILED BUILD QUEUE: Post-build repair FAILED for '{_fbq_mod}' (attempt {_fbq_retry_count + 1}/3). Re-queued for retry.")
                        else:
                            # Exhausted retries — discard
                            self._failed_build_queue.pop(_fbq_mod, None)
                            narrate("Integrity Monitor", f"FAILED BUILD QUEUE: Post-build repair FAILED for '{_fbq_mod}' after 3 attempts. Module discarded.")

                # 4. Periodic deep-health sweep — runtime data-quality detection.
                # Sections 1-3 cannot see a module that builds fine and renders a
                # page whose data routes all return HTTP 200 with empty payloads
                # (the swallowed-exception / dead-upstream / expired-key failure
                # class). Once per cycle, run the full render check (which now
                # includes API empty-data detection) against ONE active module
                # whose last deep check is older than the interval. Failures go
                # through the standard targeted repair routine.
                _dh_now = time.time()
                _DEEP_HEALTH_INTERVAL_S = 1800  # 30 minutes per module
                for _dh_mod, _dh_info in registry.items():
                    if _dh_info.get("status") != "active":
                        continue
                    if self._check_build_lock(_dh_mod):
                        continue
                    if _dh_mod in self._failed_build_queue:
                        continue  # already queued for repair
                    if _dh_now - self._deep_health_last.get(_dh_mod, 0) < _DEEP_HEALTH_INTERVAL_S:
                        continue
                    self._deep_health_last[_dh_mod] = _dh_now
                    narrate("Integrity Monitor", f"DEEP HEALTH: Running render/data-quality check on '{_dh_mod}'...")
                    _dh_result = await self._run_render_check(_dh_mod)
                    _dh_failures = _dh_result.get("functional_failures", [])
                    # A module that FAILED TO RENDER AT ALL (root element missing, blank
                    # page, navigation error, Playwright crash) never reaches the functional
                    # smoke-test pass in render_check.py, so functional_failures stays empty
                    # even though the module is completely broken. Gating only on
                    # functional_failures silently reported these as "passed" forever,
                    # permanently hiding dead modules from auto-repair. Treat rendered=False
                    # as a failure too.
                    if not _dh_result.get("rendered", False):
                        _dh_failures = [_dh_result.get("error_summary") or "Render check failed (page did not render)"] + _dh_failures
                    if _dh_failures:
                        narrate("Integrity Monitor", f"DEEP HEALTH: '{_dh_mod}' has {len(_dh_failures)} functional issue(s) (first: {_dh_failures[0][:110]}). Triggering repair...")
                        system_monitor.update_mount(_dh_mod, success=False, log=f"Deep health: {_dh_failures[0][:120]}")
                        await self._trigger_repair_routine(_dh_mod, "module")
                    else:
                        narrate("Integrity Monitor", f"DEEP HEALTH: '{_dh_mod}' passed.")

            except asyncio.CancelledError:
                break
            except Exception as e:
                _consecutive_errors += 1
                logger.error(f"Monitoring loop error ({_consecutive_errors}/{_MAX_CONSECUTIVE_ERRORS}): {e}")
                if _consecutive_errors >= _MAX_CONSECUTIVE_ERRORS:
                    narrate("System", f"CRITICAL: Monitoring loop exited after {_MAX_CONSECUTIVE_ERRORS} consecutive errors. Last error: {e}")
                    self.is_monitoring = False
                    break
            else:
                _consecutive_errors = 0

            _sleep_time = _BASE_BACKOFF_S if _consecutive_errors == 0 else min(_BASE_BACKOFF_S * (2 ** (_consecutive_errors - 1)), _MAX_BACKOFF_S)
            try:
                await asyncio.sleep(_sleep_time)
            except asyncio.CancelledError:
                break

    async def _handle_runtime_failure(self, target: str, failure_type: str):
        # Initiated by Alex, handled by Mira and Marcus
        narrate("Dr. Mira Kessler", f"Classifying runtime failure in '{target}': {failure_type}")
        # Classification
        category = "module" # Assume module for now
        
        # Mira triggers repair
        narrate("Dr. Mira Kessler", f"Repair routine triggered for '{target}'. Target: {category}")
        success = await self._trigger_repair_routine(target, category)
        
        if success:
            # Marcus validates structural outcome
            narrate("Marcus Hale", f"Confirming repaired component '{target}' mounts correctly and respects contracts...")
            # Re-sync registry, then actually attach the router to the live app
            # (see _ensure_live_mount docstring — registry refresh alone does not mount).
            run_discovery_and_registration()
            self._ensure_live_mount(target)
            narrate("Marcus Hale", f"Structural validation for '{target}' passed. Platform contracts intact.")
            return True
        else:
            narrate("Marcus Hale", f"Repair for '{target}' failed. Escalating to platform builder.")
            return False

    def _ensure_live_mount(self, target: str) -> None:
        """
        CRITICAL: run_discovery_and_registration() only rebuilds the in-memory
        REGISTRY dict (validates/loads module metadata) — it does NOT attach the
        module's router to the live, already-running FastAPI app. The actual
        mount step lives exclusively in main.py's load_modules_from_registry().
        Without this, a module repaired here (patched app.py, lock removed,
        status 'active' in module.json) remains permanently un-mounted on the
        live server — every API call the frontend makes 404s forever, no matter
        how many code patches are applied, because the route simply doesn't
        exist in the running app.router. This caused hours-long repair loops
        that could never succeed, since the 404s being "fixed" weren't missing
        code — they were a missing mount. Call this after any repair/registry
        sync so the module's routes actually become reachable.
        """
        try:
            import sys as _sys
            # H-62: Search all loaded modules for load_modules_from_registry,
            # not just __main__ (which may not be the app module under uvicorn/gunicorn)
            # BUG-27: Snapshot sys.modules to avoid RuntimeError during iteration
            # when other threads may be importing
            modules_snapshot = list(_sys.modules.items())
            for _mod_name, _mod in modules_snapshot:
                if _mod and hasattr(_mod, "load_modules_from_registry"):
                    _mod.load_modules_from_registry()
                    return
            narrate("Integrity Monitor", f"WARNING: Could not find load_modules_from_registry in any loaded module for '{target}'")
        except Exception as _mount_e:
            narrate("Integrity Monitor", f"WARNING: Failed to remount live routes for '{target}': {_mount_e}")

    async def _run_render_check(self, module_name: str) -> dict:
        """Run render check asynchronously in the current event loop."""
        try:
            from tools.render_check import check_module_renders
            # check_module_renders is already async, just await it
            result = await check_module_renders(module_name)
            
            # Detect connection errors (server not ready yet)
            error_summary = result.get("error_summary", "")
            if "ERR_CONNECTION_REFUSED" in error_summary or "net::ERR_CONNECTION_REFUSED" in error_summary:
                # Server isn't ready yet - defer this check
                narrate("Dr. Mira Kessler", f"Render check deferred for '{module_name}': server not ready yet (connection refused). Will retry after startup completes.")
                return {
                    "rendered": False, "error_summary": "Server not ready (deferred)", "console_errors": [], "console_warnings": [],
                    "functional_failures": [], "environment_error": True, "deferred": True,
                }
            
            return result
        except Exception as e:
            # Treat an exception raised while invoking the check itself (import error,
            # crash inside check_module_renders before it could return its own result
            # dict) as an environment/tooling failure, NOT a code defect — same
            # reasoning as the environment_error flag inside render_check.py.
            return {
                "rendered": False, "error_summary": str(e), "console_errors": [], "console_warnings": [],
                "functional_failures": [], "environment_error": True,
            }

    def _check_python_syntax(self, module_dir: Path) -> list:
        """
        Returns list of dicts with file, line, col, message for Python syntax errors.
        Checks app.py, *_routes.py, and routers/*.py files in the module directory.
        Accepts either a directory path or a single .py file path defensively.
        Returns an explicit gate_error entry when no Python files are found.
        """
        # BUG-01 FIX: Normalize input — accept both directory and file paths
        if isinstance(module_dir, Path) and module_dir.is_file():
            base_dir = module_dir.parent
            single_file = module_dir
        elif isinstance(module_dir, Path) and module_dir.is_dir():
            base_dir = module_dir
            single_file = None
        else:
            # Path doesn't exist or is neither file nor dir — report as error
            return [{
                "file": str(module_dir),
                "line": 0,
                "col": 0,
                "message": f"Path does not exist or is not a valid file/directory: {module_dir}",
                "frame": ""
            }]

        errors = []

        # Discover candidate files (deduplicated by resolved path)
        seen_paths = set()
        py_files = []

        if single_file is not None:
            py_files.append(single_file.resolve())
            seen_paths.add(single_file.resolve())
        else:
            # app.py
            app_py = (base_dir / "app.py").resolve()
            if app_py not in seen_paths:
                py_files.append(app_py)
                seen_paths.add(app_py)

            # Legacy *_routes.py at top level
            for p in base_dir.glob("*_routes.py"):
                rp = p.resolve()
                if rp not in seen_paths:
                    py_files.append(rp)
                    seen_paths.add(rp)

            # Modern routers/*.py layout (aligns with build.py convention)
            routers_dir = base_dir / "routers"
            if routers_dir.is_dir():
                for p in routers_dir.glob("*.py"):
                    rp = p.resolve()
                    if rp not in seen_paths:
                        py_files.append(rp)
                        seen_paths.add(rp)

        # Empty-set guard: explicit non-pass error so callers don't treat vacuous success as PASS
        existing_py_files = [f for f in py_files if f.exists()]
        if not existing_py_files:
            errors.append({
                "file": "<none>",
                "line": 0,
                "col": 0,
                "message": f"No Python files found in {base_dir} (checked app.py, *_routes.py, routers/*.py)",
                "frame": "",
                "gate_error": True,
            })
            return errors

        for py_path in py_files:
            path = Path(py_path)
            if not path.exists():
                continue
            try:
                src = path.read_text(encoding="utf-8", errors="ignore")
            except Exception:
                continue
            try:
                compile(src, str(path), "exec")
            except SyntaxError as se:
                line_no = se.lineno or 1
                lines = src.splitlines()
                start = max(0, line_no - 3)
                end = min(len(lines), line_no + 2)
                frame = "\n".join(
                    f"{'>>> ' if i + 1 == line_no else '    '}{i + 1}: {lines[i]}"
                    for i in range(start, end)
                )
                errors.append({
                    "file": path.name,
                    "line": line_no,
                    "col": se.offset or 1,
                    "message": se.msg,
                    "frame": frame
                })
            except Exception as e:
                errors.append({
                    "file": path.name,
                    "line": 1,
                    "col": 1,
                    "message": str(e),
                    "frame": ""
                })

        return errors
    
    def _strip_strings_and_comments_for_tsx(self, content: str) -> str:
        """
        BUG-15 FIX: Strip strings, JSX text, template literals, and comments from TSX content
        so brace/paren counting only sees actual structural syntax.
        """
        result = []
        _i = 0
        _n = len(content)
        while _i < _n:
            _c = content[_i]
            # Line comments
            if _c == '/' and _i + 1 < _n and content[_i + 1] == '/':
                while _i < _n and content[_i] != '\n':
                    _i += 1
                continue
            # Block comments
            if _c == '/' and _i + 1 < _n and content[_i + 1] == '*':
                _i += 2
                while _i + 1 < _n and not (content[_i] == '*' and content[_i + 1] == '/'):
                    _i += 1
                _i += 2
                continue
            # Template literals
            if _c == '`':
                _i += 1
                while _i < _n and content[_i] != '`':
                    if content[_i] == '\\' and _i + 1 < _n:
                        _i += 2
                    else:
                        _i += 1
                _i += 1
                result.append(' ')
                continue
            # String literals
            if _c in ('"', "'"):
                _quote = _c
                _i += 1
                while _i < _n and content[_i] != _quote:
                    if content[_i] == '\\' and _i + 1 < _n:
                        _i += 2
                    else:
                        _i += 1
                _i += 1
                result.append(' ')
                continue
            # JSX text: skip anything that's not a brace, paren, or bracket
            # (simplified — real JSX text detection would need full parser)
            result.append(_c)
            _i += 1
        return ''.join(result)

    def _detect_comprehensive_errors(self, module_dir: Path) -> list:
        """
        Comprehensive error detection beyond esbuild/Python syntax.
        Detects: typos, missing characters, malformed JSON, broken imports, etc.
        Returns list of {type, file, line, message, severity}.
        """
        errors = []
        
        # Check all Python files for common issues
        for py_file in module_dir.rglob("*.py"):
            if "venv" in str(py_file) or "__pycache__" in str(py_file):
                continue
            try:
                content = py_file.read_text(encoding='utf-8', errors='ignore')
                lines = content.splitlines()
                
                for i, line in enumerate(lines, 1):
                    # H-20: Removed dead missing_colon check — the regex required the line
                    # to end with ':' then tested if it didn't end with ':', making it
                    # logically unreachable. Python syntax errors are caught by ast.parse.
                    
                    # Detect common typos
                    typos = {
                        'reuqest': 'request',
                        'resposne': 'response',
                        'retrun': 'return',
                        'funciton': 'function',
                        'paramter': 'parameter',
                    }
                    for typo, correct in typos.items():
                        if re.search(rf'\b{typo}\b', line, re.IGNORECASE):
                            errors.append({
                                'type': 'typo',
                                'file': py_file.name,
                                'line': i,
                                'message': f"Possible typo '{typo}' -> '{correct}'",
                                'severity': 'warning'
                            })
            except Exception:
                pass
        
        # Check all TSX/TS files for common issues
        for tsx_file in module_dir.rglob("*.tsx"):
            try:
                content = tsx_file.read_text(encoding='utf-8', errors='ignore')
                lines = content.splitlines()

                # Check for undefined variables (missing imports)
                for i, line in enumerate(lines, 1):
                    # Skip comments and strings
                    stripped = line.strip()
                    if stripped.startswith('//') or stripped.startswith('*') or stripped.startswith('/*'):
                        continue

                    # Check for common undefined patterns: "const x = someVar" where someVar isn't declared
                    # Simple heuristic: look for identifiers used but not declared locally
                    # This is a basic check - the deterministic repair engine handles the actual fix
                    if re.search(r'\b(?:useState|useEffect|useRef|useCallback|useMemo)\s*\(', content):
                        # Check if React hooks are imported
                        if 'from \'react\'' not in content and 'from "react"' not in content:
                            errors.append({
                                'type': 'missing_import',
                                'file': tsx_file.name,
                                'line': i,
                                'message': f"React hooks used but 'react' not imported",
                                'severity': 'error'
                            })
                            break

                # Check for unbalanced braces/parens (syntax errors)
                # BUG-15 FIX: Count on stripped content, not raw content
                # Raw counting includes braces/parens in strings, JSX text, regex, CSS-in-JS
                # which causes false positives
                _stripped_content = _strip_strings_and_comments_for_tsx(content)
                open_braces = _stripped_content.count('{')
                close_braces = _stripped_content.count('}')
                if abs(open_braces - close_braces) > 2:
                    errors.append({
                        'type': 'syntax_error',
                        'file': tsx_file.name,
                        'line': 1,
                        'message': f"Unbalanced braces: {open_braces} open, {close_braces} close",
                        'severity': 'error'
                    })

                open_parens = _stripped_content.count('(')
                close_parens = _stripped_content.count(')')
                if abs(open_parens - close_parens) > 2:
                    errors.append({
                        'type': 'syntax_error',
                        'file': tsx_file.name,
                        'line': 1,
                        'message': f"Unbalanced parentheses: {open_parens} open, {close_parens} close",
                        'severity': 'error'
                    })

            except Exception:
                pass
        
        # Check JSON files for syntax errors
        for json_file in module_dir.rglob("*.json"):
            try:
                content = json_file.read_text(encoding='utf-8', errors='ignore')
                json.loads(content)
            except json.JSONDecodeError as e:
                errors.append({
                    'type': 'invalid_json',
                    'file': json_file.name,
                    'line': e.lineno,
                    'message': f"Invalid JSON: {e.msg}",
                    'severity': 'error'
                })
            except Exception:
                pass
        
        return errors

    def _detect_endpoint_mismatches(self, module_dir: Path) -> list:
        """
        Detect mismatches between frontend fetch calls and backend route definitions.
        Returns list of {type, file, line, message, severity}.
        
        BUG-09 FIX: 
        - Strips query strings and fragments before path comparison
        - Implements wildcard matching (:param matches {param})
        - Suppresses missing_endpoint for unresolvable dynamic segments (marks as unknown)
        """
        errors = []

        # Extract backend endpoints
        backend_endpoints = self._extract_endpoint_map(module_dir)

        # Extract frontend fetch calls
        frontend_links = self._extract_frontend_links(module_dir)

        # Detect module name from directory
        module_name = module_dir.name

        # Normalize frontend paths by stripping /api/{module_name}/ prefix, query string, and fragment
        normalized_frontend = {}
        for endpoint, refs in frontend_links.items():
            # Strip /api/{module_name}/ prefix if present
            normalized = endpoint
            if endpoint.startswith(f'/api/{module_name}/'):
                normalized = endpoint[len(f'/api/{module_name}/'):]
                if not normalized.startswith('/'):
                    normalized = '/' + normalized
            
            # BUG-09: Strip query string (?...) and fragment (#...) before comparison
            # Split on '?' first to remove query params, then on '#' to remove fragment
            path_part = normalized.split('?', 1)[0]
            path_part = path_part.split('#', 1)[0]
            
            # Ensure leading slash
            if not path_part.startswith('/'):
                path_part = '/' + path_part
            
            normalized_frontend[path_part] = refs

        # Build a set of backend route patterns for wildcard matching
        # Backend routes may use {param} syntax; convert to regex for matching
        backend_route_patterns = {}
        for ep_path in backend_endpoints.keys():
            # Convert {param} to a regex pattern that also matches :param
            # e.g., /weather/{city} becomes ^/weather/(?:[^/]+)$
            pattern_parts = ep_path.split('/')
            regex_parts = []
            for part in pattern_parts:
                if part.startswith('{') and part.endswith('}'):
                    # Parameterized segment - match any non-slash characters
                    regex_parts.append(r'[^/]+')
                else:
                    # Literal segment - escape special regex chars
                    regex_parts.append(re.escape(part))
            full_pattern = '^' + '/'.join(regex_parts) + '$'
            backend_route_patterns[ep_path] = re.compile(full_pattern)

        def _matches_backend_route(frontend_path: str) -> bool:
            """Check if a frontend path matches any backend route, including parameterized ones."""
            # Exact match first
            if frontend_path in backend_endpoints:
                return True
            
            # Check against parameterized patterns
            for ep_path, pattern in backend_route_patterns.items():
                if pattern.match(frontend_path):
                    return True
            
            return False

        def _has_unresolvable_dynamics(path: str) -> bool:
            """Check if path contains :param placeholders that couldn't be resolved."""
            return ':param' in path

        # Check for frontend calls to non-existent endpoints
        for endpoint, refs in normalized_frontend.items():
            # BUG-09: Skip assertion of missing_endpoint if path has unresolvable dynamics
            # These are "unknown" not "missing" — suppress to avoid phantom gaps
            if _has_unresolvable_dynamics(endpoint):
                continue
            
            if not _matches_backend_route(endpoint):
                first_ref = refs[0]
                errors.append({
                    'type': 'missing_endpoint',
                    'file': first_ref['file'],
                    'line': first_ref['line'],
                    'message': f"Frontend calls '{endpoint}' but no backend route found",
                    'severity': 'error'
                })

        # Check for backend endpoints not called by frontend (warning level)
        # For this check, we need to see if ANY frontend link could match each backend route
        matched_backend_routes = set()
        for frontend_path in normalized_frontend.keys():
            # Skip paths with unresolvable dynamics when checking unused endpoints
            if _has_unresolvable_dynamics(frontend_path):
                continue
            
            # Find which backend routes this frontend path matches
            for ep_path in backend_endpoints.keys():
                if frontend_path == ep_path or backend_route_patterns[ep_path].match(frontend_path):
                    matched_backend_routes.add(ep_path)

        for endpoint, backend_info in backend_endpoints.items():
            if endpoint not in matched_backend_routes:
                errors.append({
                    'type': 'unused_endpoint',
                    'file': backend_info['file'],
                    'line': backend_info['line'],
                    'message': f"Backend defines '{endpoint}' but frontend never calls it",
                    'severity': 'warning',
                    'count_in_total': False
                })

        return errors

    def _save_todo(self, todo_path: Path, target: str, todo: list) -> None:
        """Persist the repair todo list to disk after every item so it's inspectable
        in real time (backend/modules/<module>/repair_todo.json) instead of only
        existing transiently in logs."""
        try:
            todo_path.write_text(
                json.dumps({"module": target, "updated": time.time(), "items": todo}, indent=2),
                encoding="utf-8",
            )
        except Exception:
            pass

    def _log_repair_attempt(self, module_name: str, item: dict, outcome: str) -> None:
        """
        Records a single repair-cycle patch attempt to memory (repair_attempts table)
        so future repair cycles — on this run or after a restart — can see that this
        exact module+issue was already tried and what happened, instead of blindly
        repeating the same failed patch forever. Best-effort: a memory/DB outage must
        never block or fail the repair cycle itself.
        """
        try:
            from memory_system.memory_core import MemoryEngine
            MemoryEngine().log_repair_attempt(
                module_name=module_name,
                issue_text=item.get("text", ""),
                category=item.get("category"),
                target_file=item.get("file"),
                patch_summary=item.get("fix_summary") or item.get("error"),
                outcome=outcome,
            )
        except Exception:
            pass

    def _load_architecture_contract(self, module_name: str) -> dict:
        """
        Load the architecture contract (contracts.json) for a module if it exists.
        Contains exact route schemas, response shapes, and data flow mappings from
        the build planner. Injected into repair prompts so the LLM knows exact
        field names and types instead of guessing.
        """
        try:
            contracts_path = self.backend_dir / "modules" / module_name / "contracts.json"
            if contracts_path.exists():
                return json.loads(contracts_path.read_text(encoding="utf-8"))
        except Exception:
            pass
        return {}

    def _lint_contracts_at_plan_time(self, module_name: str, module_dir: Path) -> list:
        """
        STAGE 1 GATE: Validate contracts.json against actual code at plan time.
        Checks:
        - Every route in contracts.json has a corresponding @router decorator
        - Every env key referenced in contracts.json is present in .env
        - Every response schema field is actually returned by the route handler
        Returns list of contract violations.
        """
        violations = []
        contract = self._load_architecture_contract(module_name)
        if not contract:
            return violations
        
        routes = contract.get("routes", [])
        env_keys = contract.get("env_keys", [])
        
        # Check 1: Every contract route has a @router decorator
        endpoint_map = self._extract_endpoint_map(module_dir)
        contract_paths = {r.get("path") for r in routes if r.get("path")}
        actual_paths = set(endpoint_map.keys())
        
        missing_routes = contract_paths - actual_paths
        for path in missing_routes:
            violations.append(f"CONTRACT VIOLATION: Route '{path}' defined in contracts.json but not implemented in code")
        
        # Check 2: Every env key in contract exists in .env
        env_path = self.backend_dir / ".env"
        if env_path.exists() and env_keys:
            try:
                env_content = env_path.read_text(encoding="utf-8", errors="ignore")
                env_vars = set()
                for line in env_content.splitlines():
                    if "=" in line and not line.strip().startswith("#"):
                        key = line.split("=", 1)[0].strip()
                        env_vars.add(key)
                
                missing_env = set(env_keys) - env_vars
                for key in missing_env:
                    violations.append(f"CONTRACT VIOLATION: Env key '{key}' required by contracts.json but not in .env")
            except Exception:
                pass
        
        # Check 3: Response schema fields are actually returned (static analysis)
        for route in routes:
            path = route.get("path")
            schema = route.get("response_schema", "")
            if not path or not schema:
                continue
            
            route_info = endpoint_map.get(path)
            if not route_info:
                continue
            
            route_file = route_info.get("file", "")
            route_line = route_info.get("line", 0)
            
            # Read the route handler and check if schema fields appear in return statements
            file_path = module_dir / route_file
            if not file_path.exists():
                continue
            
            try:
                content = file_path.read_text(encoding="utf-8", errors="ignore")
                lines = content.splitlines()
                
                # Find the route handler (from decorator to next decorator or end)
                handler_start = route_line - 1
                handler_end = len(lines)
                for i in range(handler_start + 1, len(lines)):
                    if i < len(lines) and lines[i].strip().startswith("@router."):
                        handler_end = i
                        break
                
                handler_content = "\n".join(lines[handler_start:handler_end])
                
                # Parse schema to extract field names
                # Schema format: {"field1": type, "field2": type, ...}
                import ast as py_ast
                try:
                    schema_dict = py_ast.literal_eval(schema)
                    if isinstance(schema_dict, dict):
                        for field_name in schema_dict.keys():
                            if field_name not in handler_content:
                                violations.append(f"CONTRACT VIOLATION: Route '{path}' schema requires field '{field_name}' but it's not in the handler")
                except Exception:
                    pass
            except Exception:
                pass
        
        return violations

    async def _probe_all_contract_routes(self, module_name: str, module_dir: Path) -> list:
        """
        STAGE 5 GATE: Live-route probe hitting EVERY contract route with valid params.
        Asserts schema-shaped non-empty response.
        Returns list of probe failures.
        """
        import httpx
        failures = []
        contract = self._load_architecture_contract(module_name)
        if not contract:
            return failures
        
        routes = contract.get("routes", [])
        base_url = "http://localhost:8000"
        
        async with httpx.AsyncClient(timeout=10.0) as client:
            for route in routes:
                path = route.get("path")
                method = route.get("method", "GET").upper()
                params = route.get("params", [])
                schema = route.get("response_schema", "")
                
                if not path:
                    continue
                
                # Build URL with /api/{module_name} prefix
                if not path.startswith(f'/api/{module_name}'):
                    path = f'/api/{module_name}{path}'
                
                # Build URL with sample params
                url = base_url + path
                for param in params:
                    param_name = param.get("name")
                    param_type = param.get("type", "string")
                    sample_value = "test" if param_type == "string" else "1"
                    url = url.replace(f"{{{param_name}}}", sample_value)
                
                try:
                    if method == "GET":
                        response = await client.get(url)
                    elif method == "POST":
                        response = await client.post(url, json={})
                    elif method == "PUT":
                        response = await client.put(url, json={})
                    elif method == "DELETE":
                        response = await client.delete(url)
                    else:
                        response = await client.get(url)
                    
                    # Check response status
                    if response.status_code >= 400:
                        failures.append(f"Route {method} {path} returned {response.status_code}")
                        continue
                    
                    # Check response is non-empty
                    try:
                        data = response.json()
                        if not data:
                            failures.append(f"Route {method} {path} returned empty response")
                            continue
                        
                        # Check schema fields exist
                        if schema:
                            import ast as py_ast
                            try:
                                schema_dict = py_ast.literal_eval(schema)
                                if isinstance(schema_dict, dict):
                                    for field_name in schema_dict.keys():
                                        if field_name not in data:
                                            failures.append(f"Route {method} {path} missing schema field '{field_name}'")
                            except Exception:
                                pass
                    except Exception as e:
                        failures.append(f"Route {method} {path} returned non-JSON: {str(e)[:100]}")
                
                except Exception as e:
                    failures.append(f"Route {method} {path} probe failed: {str(e)[:100]}")
        
        return failures

    def _assemble_surgical_repair_context(self, module_name: str, item: dict, module_dir: Path) -> str:
        """
        Build a targeted repair context packet for the LLM containing:
        1. The exact file content (or relevant slice if large)
        2. The exact error message with line/column
        3. The architecture contract (route schemas + response shapes)
        4. Cross-side schema pairing for data-shape mismatches
        
        This replaces the old approach of dumping the whole codebase + generic error
        string, which overwhelmed the 35B model and caused blind patching.
        """
        context_parts = []
        
        # 1. Load architecture contract
        contract = self._load_architecture_contract(module_name)
        if contract:
            context_parts.append("ARCHITECTURE CONTRACT (exact route schemas you must match):\n")
            # Extract routes relevant to this repair
            target_file = item.get("file", "")
            relevant_routes = []
            for route in contract.get("routes", []):
                route_file = route.get("file", "")
                # Match if route is in the target file or if target is a TSX that consumes it
                if target_file in route_file or (target_file.endswith(".tsx") and route.get("view")):
                    relevant_routes.append(route)
            
            if relevant_routes:
                for r in relevant_routes[:10]:  # Limit to prevent bloat
                    context_parts.append(f"- {r.get('method', 'GET')} {r.get('path', '/unknown')}")
                    if r.get("response_schema"):
                        context_parts.append(f"  Response schema: {r.get('response_schema')}")
                    if r.get("query_params"):
                        context_parts.append(f"  Query params: {r.get('query_params')}")
                context_parts.append("\nCRITICAL: You MUST use these exact field names in your fix.\n")
        
        # 2. Extract exact error coordinates
        error_text = item.get("text", "")
        line_match = _re.search(r'line\s+(\d+)', error_text, _re.IGNORECASE)
        col_match = _re.search(r'column\s+(\d+)', error_text, _re.IGNORECASE)
        if line_match:
            error_line = int(line_match.group(1))
            context_parts.append(f"\nERROR LOCATION: line {error_line}" + (f", col {col_match.group(1)}" if col_match else ""))
        
        # 3. Load target file content (or slice around error)
        target_path = module_dir / item.get("file", "")
        if target_path.exists():
            try:
                content = target_path.read_text(encoding="utf-8", errors="ignore")
                lines = content.splitlines()
                
                # If file is large (>500 lines) and we have an error location, slice around it
                if len(lines) > 500 and line_match:
                    error_line = int(line_match.group(1))
                    start = max(0, error_line - 30)
                    end = min(len(lines), error_line + 30)
                    context_parts.append(f"\nFILE CONTENT (lines {start+1}-{end} of {len(lines)}):\n")
                    for i in range(start, end):
                        marker = ">>> " if i + 1 == error_line else "    "
                        context_parts.append(f"{marker}{i+1}: {lines[i]}")
                else:
                    context_parts.append(f"\nFILE CONTENT ({len(lines)} lines):\n{content[:8000].rsplit('\n', 1)[0]}")
            except Exception:
                pass
        
        return "\n".join(context_parts)

    def _get_prior_unresolved_attempts(self, module_name: str, issue_text: str) -> int:
        """
        Counts how many times this exact module+issue has previously been attempted
        and NOT fixed (outcome in 'kept'/'reverted'/'no_patch'). Used to stop the
        repair loop from re-running the same doomed LLM patch cycle indefinitely —
        this is the core of "don't repeat mistakes it already made." Best-effort:
        returns 0 (i.e. "try it") if memory is unavailable, since that's the
        pre-existing behavior and must not block repair on a DB outage.
        """
        try:
            from memory_system.memory_core import MemoryEngine
            attempts = MemoryEngine().get_repair_attempts(module_name, issue_text=issue_text, limit=10)
            return sum(1 for a in attempts if a.get("outcome") in ("reverted", "no_patch"))
        except Exception:
            return 0

    def _persist_signature_attempt(self, target_file: str, error_signature: str, attempt_count: int) -> None:
        """
        BUG-18 FIX: Persist signature-based retry counts to repair_attempts table
        so the retry memory survives across restarts. Currently _repair_signature_attempts
        is only in-memory and lost on restart, making the retry cap fictional.
        """
        try:
            from memory_system.memory_core import MemoryEngine
            mem = MemoryEngine()
            mem.log_repair_attempt(
                module_name=target_file.split("/modules/")[-1].split("/")[0] if "/modules/" in target_file else "unknown",
                category="signature_retry",
                issue_text=f"Retry for {target_file}: {error_signature[:200]}",
                outcome=f"attempt_{attempt_count}",
                patch_text="",
                target_file=target_file,
                error_signature=error_signature,
                attempt_count=attempt_count
            )
        except Exception:
            pass

    async def _build_repair_todo(self, diagnostic: dict, target: str = "") -> list:
        """
        Flattens a full diagnostic report into a list of single, discrete repair
        items — one concrete issue each — so the repair loop can fix them ONE AT A
        TIME instead of handing the LLM one giant blob of every error at once
        (which is what was overwhelming repairs on large/complex modules).
        """

        _fe_signals = (
            "react", "jsx", "hook", "useeffect", "usestate", "useref",
            "is not defined", "typeerror", "cannot read properties",
            "recharts", "leaflet", "svg", "component", "esbuild",
        )
        _be_signals = (
            "nameerror", "attributeerror", "fastapi", "app.py",
            "python", "uvicorn", "starlette", "pydantic",
        )

        def _target_file(text: str, default: str = "index.tsx") -> str:
            t = (text or "").lower()
            if any(s in t for s in _be_signals) and not any(s in t for s in _fe_signals):
                # SPLIT ARCHITECTURE: Check if module uses domain route files
                # Supports both legacy *_routes.py and modern routers/*.py layouts
                module_dir = self.backend_dir / "modules" / target
                domain_route_files = list(module_dir.glob("*_routes.py"))
                routers_dir = module_dir / "routers"
                if routers_dir.is_dir():
                    domain_route_files.extend(routers_dir.glob("*.py"))
                if domain_route_files:
                    # Try to determine which domain file owns this route
                    # Extract route path from error text (e.g., "Route '/weather/current'")
                    route_match = _re.search(r"Route\s+'?/([^'/]+)", text or "")
                    if route_match:
                        route_prefix = route_match.group(1).lower()
                        # Match route prefix to domain file name
                        for domain_file in domain_route_files:
                            domain_name = domain_file.stem.lower()  # e.g., "weather_routes" -> "weather"
                            if route_prefix in domain_name or domain_name.replace("_routes", "") in route_prefix:
                                return domain_file.name
                    # Default to first domain route file if can't determine
                    return domain_route_files[0].name
                return "app.py"
            elif any(s in t for s in _fe_signals):
                # SPLIT ARCHITECTURE: Check ALL .tsx files in module directory
                # Errors can be in subcomponents (*Layout_02.tsx, *Section_03.tsx, etc.)
                # not just *View.tsx files
                module_dir = self.backend_dir / "modules" / target
                
                # FIX 5: Build case-insensitive file map for filename resolution
                # Error messages may reference files with different casing than actual filesystem
                # e.g., "AiLabView.tsx" in error but "AilabView.tsx" on disk
                # Use rglob to find files in subdirectories (components/weather/, etc.)
                all_tsx_files = list(module_dir.rglob("*.tsx"))
                tsx_file_map = {f.name.lower(): str(f.relative_to(module_dir)) for f in all_tsx_files}
                
                # First, try to extract exact filename from error message
                # Error format: "[filename.tsx]" or "filename.tsx:LINE:COL"
                _exact_match = _re.search(r'\[([\w\-]+\.tsx)\]', text or "")
                if _exact_match:
                    _error_file = _exact_match.group(1)
                    # Verify file exists (case-sensitive)
                    if (module_dir / _error_file).exists():
                        return _error_file
                    # FIX 5: Try case-insensitive match
                    _lower_name = _error_file.lower()
                    if _lower_name in tsx_file_map:
                        return tsx_file_map[_lower_name]
                
                # Try to extract from error location format
                _loc_match = _re.search(r'([\w\-/]+\.tsx):\d+:\d+', text or "")
                if _loc_match:
                    _error_file = _loc_match.group(1)
                    if (module_dir / _error_file).exists():
                        return _error_file
                    # FIX 5: Try case-insensitive match
                    _lower_name = _error_file.lower()
                    if _lower_name in tsx_file_map:
                        return tsx_file_map[_lower_name]
                
                # Fallback: scan all .tsx files and try to match by component name
                if all_tsx_files:
                    # Try to match component names in error text
                    for tsx_file in all_tsx_files:
                        # Extract base name without suffix (e.g., "Layout_02" from "PlanetaryExplorerAndStarMapLayout_02.tsx")
                        base_name = tsx_file.stem
                        # Check if this base name appears in the error text
                        if base_name.lower() in t:
                            return str(tsx_file.relative_to(module_dir))
                    # Default to index.tsx if can't determine
                    return "index.tsx"
            return default

        items = []
        for err in diagnostic.get("python_errors", []):
            # Python SyntaxError in app.py — see _check_python_syntax. Always app.py,
            # never index.tsx (esbuild doesn't touch Python).
            items.append({"category": "build_py", "file": "app.py", "text": err})
        for err in diagnostic.get("build_errors", []):
            # SPLIT ARCHITECTURE: Parse esbuild error to find the actual failing file
            # esbuild errors include the filename in the format "filename.tsx:LINE:COL:"
            _build_error_file = "index.tsx"
            _file_match = _re.search(r'([\w\-]+\.tsx):\d+:\d+:', err)
            if _file_match:
                _build_error_file = _file_match.group(1)
            elif "error" in err.lower() and ".tsx" in err:
                # Try to extract any .tsx filename from the error
                _any_tsx = _re.search(r'([\w\-]+\.tsx)', err)
                if _any_tsx:
                    _build_error_file = _any_tsx.group(1)
            items.append({"category": "build", "file": _build_error_file, "text": err})
        for err in diagnostic.get("render_errors", []):
            items.append({"category": "render", "file": _target_file(err), "text": err})
        for failure in diagnostic.get("functional_failures", []):
            items.append({"category": "functional", "file": _target_file(failure), "text": failure})
        for mf in diagnostic.get("mock_files", []):
            items.append({
                "category": "mock",
                "file": mf,
                "text": f"Remove mock/placeholder/TODO pattern from {mf} and replace with real production logic.",
            })
        # Add validation errors from ValidationEngine
        for validation_error in diagnostic.get("validation_errors", []):
            items.append({"category": "validation", "file": _target_file(validation_error), "text": validation_error})

        # Add comprehensive errors (typos, missing chars, JSON validation, TSX issues)
        for comp_err in diagnostic.get("comprehensive_errors", []):
            if comp_err.get("severity") == "error":
                err_file = comp_err.get("file", "index.tsx")
                err_msg = comp_err.get("message", "")
                err_line = comp_err.get("line", "")
                items.append({
                    "category": "comprehensive",
                    "file": err_file,
                    "text": f"{err_msg} (line {err_line})" if err_line else err_msg,
                })

        # Add endpoint mismatches (frontend fetch calls with no matching backend route)
        for mismatch in diagnostic.get("endpoint_mismatches", []):
            if mismatch.get("type") != "unused_endpoint":
                mismatch_file = mismatch.get("file", "index.tsx")
                mismatch_msg = mismatch.get("message", "")
                mismatch_line = mismatch.get("line", "")
                items.append({
                    "category": "endpoint_mismatch",
                    "file": mismatch_file,
                    "text": f"{mismatch_msg} (line {mismatch_line})" if mismatch_line else mismatch_msg,
                })

        # Add blocking issues (LLM calls in data routes)
        for blocking_issue in diagnostic.get("blocking_issues", []):
            items.append({
                "category": "blocking",
                "file": "app.py",
                "text": blocking_issue,
            })

        api_errors = diagnostic.get("api_errors", {})
        for status, paths in (api_errors or {}).items():
            for p in (paths or []):
                if status == "hang":
                    desc = f"Route '/{p}' hangs / never completes — fix the slow or blocking call so it returns promptly."
                elif status == "empty":
                    desc = f"Route '/{p}' returns HTTP 200 with an empty/zero payload — fix the swallowed upstream error so real data (or a proper error) is returned."
                elif status == "404":
                    # A 404 means this route does NOT exist in app.py yet — there is
                    # nothing to "fix" via find/replace. The path given here is already
                    # normalized to the route's real path relative to the module's
                    # router (module-name mount prefix and query string stripped) —
                    # use it exactly as the @router decorator path, e.g. @router.get("/{p}").
                    desc = (
                        f"Route '/{p}' does not exist in app.py — add a NEW @router.get (or @router.post, "
                        f"matching how the frontend calls it) handler decorated with the EXACT path '/{p}' "
                        f"(this is already the correct relative path for this module's router — do NOT add "
                        f"the module name or any query string to the decorator). The handler must call the "
                        f"appropriate real external API and return real data, never a stub or placeholder."
                    )
                elif status == "request_failed":
                    # BUG-11 FIX: Request-level failure (no HTTP status — network error, CORS block,
                    # connection reset, DNS failure). These are NOT status-code errors and need
                    # different debugging approach than 404/500/422.
                    failure_detail = paths.get(p, "network error") if isinstance(paths, dict) else "network error"
                    desc = (
                        f"Route '/{p}' failed at the network level ({failure_detail}) — the request never completed "
                        f"(no HTTP status received). This is NOT a 404/500/422 error. Check: (1) backend server is "
                        f"running and reachable at the expected port, (2) CORS headers allow the frontend origin, "
                        f"(3) no firewall/proxy blocking the connection, (4) DNS resolves correctly. The route handler "
                        f"in app.py may be correct, but the request cannot reach it."
                    )
                elif status == "slow":
                    desc = f"Route '/{p}' responds but takes too long (>6s) — move heavy computation or LLM calls out of this data route to an on-demand /ai/ endpoint."
                elif status == "auto_stub":
                    desc = f"Route '/{p}' is an auto-generated placeholder stub (never implemented) — replace with a real implementation that fetches from the appropriate upstream API."
                else:
                    desc = f"Route '/{p}' returns HTTP {status} — fix the handler so it returns a successful response."
                # Store the exact path + status alongside the text so verification can
                # check the SAME api_* list the diagnostic used, instead of falling back
                # to a generic substring match against console/functional errors (which
                # never contain structured API status info and always looked "fixed").
                
                # SPLIT ARCHITECTURE: Determine which file owns this route
                # Check if module uses domain route files, and match route path to domain
                _target_py_file = "app.py"
                module_dir = self.backend_dir / "modules" / target
                domain_route_files = list(module_dir.glob("*_routes.py"))
                routers_dir = module_dir / "routers"
                if routers_dir.is_dir():
                    domain_route_files.extend(routers_dir.glob("*.py"))
                if domain_route_files:
                    # Try to match route path to domain file name
                    route_prefix = p.split('/')[0].lower() if '/' in p else p.lower()
                    for domain_file in domain_route_files:
                        domain_name = domain_file.stem.lower().replace("_routes", "")
                        if route_prefix in domain_name or domain_name in route_prefix:
                            _target_py_file = domain_file.name
                            break
                    # Default to first domain file if no match
                    if _target_py_file == "app.py":
                        _target_py_file = domain_route_files[0].name
                
                items.append({"category": "api", "file": _target_py_file, "text": desc, "api_path": p, "api_status": status})

        # TIERED REPAIR ORDER: Syntax → Contract → Data/Mandate
        # Fix syntax errors first because they block all other validations
        items.sort(key=lambda x: self._get_repair_priority(x))

        # BUG-04 FIX: Assign stable hash-based IDs based on content fingerprint
        # This ensures IDs remain consistent even if items are reordered or filtered
        import hashlib
        for item in items:
            # Create a stable fingerprint from category + file + text (first 500 chars)
            fingerprint_src = f"{item.get('category', '')}|{item.get('file', '')}|{item.get('text', '')[:500]}"
            stable_hash = hashlib.sha256(fingerprint_src.encode('utf-8')).hexdigest()[:16]
            item["id"] = stable_hash
            item["status"] = "pending"
            item["error"] = None

        return items
    
    def _get_repair_priority(self, item: dict) -> int:
        """
        Returns priority for repair ordering. Lower = higher priority.
        Tier 1: Syntax errors (must fix first, block everything else)
        Tier 2: Contract errors (structural issues)
        Tier 3: Data/Mandate errors (runtime behavior)
        """
        text = item.get("text", "").lower()
        category = item.get("category", "")
        
        # Tier 1: Syntax errors
        if any(kw in text for kw in ["syntax", "unbalanced", "unclosed", "missing import"]):
            return 1
        
        # Tier 2: Contract errors
        if category in ["contract", "validation"] or "contract" in text:
            return 2
        
        # Tier 3: Data/Mandate errors
        return 3

    def _extract_endpoint_map(self, module_dir: Path) -> dict:
        """
        Extract all API endpoints and their routes from app.py, *_routes.py, and routers/*.py files.
        Returns a map of {endpoint_path: {method, file, line, handler}} for Marcus's planning context.
        """
        endpoint_map = {}
        route_pattern = re.compile(r'@(router|app)\.(get|post|put|delete|patch|head|options)\s*\(\s*["\']([^"\']+)["\']', re.IGNORECASE)
        
        # Check app.py
        app_py = module_dir / "app.py"
        if app_py.exists():
            try:
                content = app_py.read_text(encoding='utf-8', errors='ignore')
                lines = content.splitlines()
                for i, line in enumerate(lines, 1):
                    match = route_pattern.search(line)
                    if match:
                        router_type, method, path = match.groups()
                        endpoint_map[path] = {
                            'method': method.upper(),
                            'file': 'app.py',
                            'line': i,
                            'handler': lines[i-1].strip() if i-1 < len(lines) else ''
                        }
            except Exception:
                pass
        
        # Check *_routes.py files (legacy layout)
        for route_file in module_dir.glob("*_routes.py"):
            try:
                content = route_file.read_text(encoding='utf-8', errors='ignore')
                lines = content.splitlines()
                for i, line in enumerate(lines, 1):
                    match = route_pattern.search(line)
                    if match:
                        router_type, method, path = match.groups()
                        endpoint_map[path] = {
                            'method': method.upper(),
                            'file': route_file.name,
                            'line': i,
                            'handler': lines[i-1].strip() if i-1 < len(lines) else ''
                        }
            except Exception:
                pass
        
        # Check routers/*.py files (modern layout)
        routers_dir = module_dir / "routers"
        if routers_dir.is_dir():
            for route_file in routers_dir.glob("*.py"):
                if route_file.name == "__init__.py":
                    continue
                try:
                    content = route_file.read_text(encoding='utf-8', errors='ignore')
                    lines = content.splitlines()
                    for i, line in enumerate(lines, 1):
                        match = route_pattern.search(line)
                        if match:
                            router_type, method, path = match.groups()
                            endpoint_map[path] = {
                                'method': method.upper(),
                                'file': f"routers/{route_file.name}",
                                'line': i,
                                'handler': lines[i-1].strip() if i-1 < len(lines) else ''
                            }
                except Exception:
                    pass
        
        return endpoint_map
    
    def _resolve_template_endpoint(self, raw: str) -> str:
        """Resolve template-literal interpolations in an endpoint string.

        Known module-name patterns (${module}, ${MODULE}) are resolved to their
        literal value. Unresolvable expressions become :param placeholders so
        they can be matched against parameterised route definitions.
        """
        def _replace(m):
            expr = m.group(1).strip()
            # Resolve known module-name identifiers (e.g. ${module}, ${MODULE})
            if expr.lower() == 'module':
                return 'module'
            # Mark anything else as a parameterised segment
            return ':param'
        return re.sub(r'\$\{([^}]+)\}', _replace, raw)

    def _extract_frontend_links(self, module_dir: Path) -> dict:
        """
        Extract all fetch() calls and API links from TSX files.
        Returns a map of {endpoint_path: [{file, line, context}]} for cross-referencing.
        M-07: Stores list of references per endpoint to preserve multi-call sites.
        BUG-09: Handles template-literal interpolation and multi-line fetch calls.
        """
        frontend_links = {}
        fetch_pattern = re.compile(
            r'fetch\s*\(\s*(?:`([^`]+)`|["\']([^"\']+)["\'])',
            re.IGNORECASE | re.DOTALL
        )

        for tsx_file in module_dir.rglob("*.tsx"):
            try:
                content = tsx_file.read_text(encoding='utf-8', errors='ignore')
                lines = content.splitlines()
                for match in fetch_pattern.finditer(content):
                    raw_endpoint = match.group(1) or match.group(2)
                    if not raw_endpoint:
                        continue
                    endpoint = self._resolve_template_endpoint(raw_endpoint)
                    if endpoint.startswith('/api/'):
                        char_pos = match.start()
                        line_num = content.count('\n', 0, char_pos) + 1
                        ctx = lines[line_num - 1].strip() if line_num <= len(lines) else ''
                        ref = {'file': tsx_file.name, 'line': line_num, 'context': ctx}
                        frontend_links.setdefault(endpoint, []).append(ref)
            except Exception:
                pass

        return frontend_links
    
    async def _create_rowan_repair_plan(self, target: str, todo: list, module_dir: Path) -> dict:
        """
        ROWAN HALE PLANNING PHASE: System Architect traces root causes and creates RepairPlan.
        Uses split architecture: Part A (module-level analysis) + per-view route analysis in parallel.
        """
        from llm_router import call_llm_async
        from core.config import Config
        
        # Extract endpoint and link mappings for context
        endpoint_map = self._extract_endpoint_map(module_dir)
        frontend_links = self._extract_frontend_links(module_dir)
        
        # Collect all files involved in the errors
        involved_files = set()
        for item in todo:
            if item.get('file'):
                involved_files.add(item['file'])
        
        # Read all involved files for context
        file_contents = {}
        for file_path in involved_files:
            full_path = module_dir / file_path
            if full_path.exists():
                try:
                    content = full_path.read_text(encoding='utf-8', errors='ignore')
                    file_contents[file_path] = content[:8000].rsplit('\n', 1)[0]
                except Exception:
                    pass
        
        # Build the planning prompt
        issues_summary = "\n".join([
            f"  [{item['id']}] {item['category']}/{item['file']}: {item['text'][:200]}"
            for item in todo
        ])
        
        files_summary = "\n".join([
            f"  {path}: {len(content)} chars"
            for path, content in file_contents.items()
        ])
        
        endpoint_summary = "\n".join([
            f"  {info['method']} {path} -> {info['file']}:{info['line']}"
            for path, info in endpoint_map.items()
        ]) if endpoint_map else "  (No endpoints found)"
        
        frontend_summary = "\n".join([
            f"  {path} <- {refs[0]['file']}:{refs[0]['line']}" + (f" (+{len(refs)-1} more)" if len(refs) > 1 else "")
            for path, refs in frontend_links.items()
        ]) if frontend_links else "  (No frontend links found)"
        
        # SPLIT ARCHITECTURE: Group errors by view/domain for parallel analysis
        # Extract view information from contracts.json or error file paths
        views_list = []
        try:
            contract_path = module_dir / "contracts.json"
            if contract_path.exists():
                with open(contract_path, 'r', encoding='utf-8') as f:
                    contract = json.load(f)
                    views_list = contract.get('views', [])
        except Exception:
            pass
        
        # If no views in contract, infer from error files
        if not views_list:
            view_files = set()
            for item in todo:
                file = item.get('file', '')
                if 'View.tsx' in file:
                    view_name = file.split('View.tsx')[0] + 'View'
                    view_files.add(view_name)
            views_list = [{'name': v, 'component_filename': f'{v}.tsx'} for v in view_files]
        
        narrate("Rowan Hale", f"Split architecture: {len(views_list)} views detected for parallel repair planning")
        
        # Part A: Module-level analysis (cross-file invariants, shared dependencies)
        part_a_prompt = f"""You are Rowan Hale, System Architect. Analyze these {len(todo)} errors at the MODULE level.

ERRORS TO FIX:
{issues_summary}

FILES INVOLVED:
{files_summary}

BACKEND ENDPOINTS (from app.py, *_routes.py, and routers/*.py):
{endpoint_summary}

FRONTEND LINKS (fetch calls in TSX files):
{frontend_summary}

Your task (Part A - Module-Level Analysis):
1. Trace root cause for each error - what specifically failed and why
2. Identify CROSS-FILE INVARIANTS - connections spanning multiple files (backend returns X AND frontend reads X)
3. Match frontend fetch() calls to backend endpoints - identify path mismatches
4. List deterministic repair matches - which existing patterns apply
5. Create validation checklist - what Dr. Mira Kessler must verify after repair

Output format (JSON object):
{{
  "root_cause_analysis": [
    {{
      "error_id": "1",
      "root_cause": "Specific explanation of what failed and why",
      "impacted_files": ["file1.py", "file2.tsx"],
      "cross_file_invariants": ["backend returns X AND frontend reads X"],
      "deterministic_repair_match": "PATTERN_NAME or 'none - new repair needed'"
    }}
  ],
  "file_impact_summary": {{
    "file1.py": ["error_id_1", "error_id_3"],
    "file2.tsx": ["error_id_2"]
  }},
  "validation_checklist": [
    "Check that endpoint /weather/current returns proper data structure"
  ]
}}

Generate the module-level analysis now:"""

        # Per-view route analysis (one call per view)
        view_tasks = []
        for view_info in views_list:
            view_name = view_info.get('name', '')
            view_file = view_info.get('component_filename', f'{view_name}View.tsx')
            
            # Filter errors relevant to this view
            view_errors = [
                item for item in todo
                if view_name.lower() in item.get('file', '').lower() or
                   view_name.lower() in item.get('text', '').lower()
            ]
            
            if not view_errors:
                continue
            
            view_errors_summary = "\n".join([
                f"  [{item['id']}] {item['category']}/{item['file']}: {item['text'][:200]}"
                for item in view_errors
            ])
            
            # Find routes for this view
            view_routes = [
                f"  {info['method']} {path} -> {info['file']}:{info['line']}"
                for path, info in endpoint_map.items()
                if view_name.lower() in path.lower() or view_name.lower() in info.get('file', '').lower()
            ]
            view_routes_summary = "\n".join(view_routes) if view_routes else "  (No specific routes found)"
            
            view_prompt = f"""You are Rowan Hale, System Architect. Analyze errors specific to the '{view_name}' view.

VIEW: {view_name}
COMPONENT FILE: {view_file}

ERRORS IN THIS VIEW:
{view_errors_summary}

ROUTES FOR THIS VIEW:
{view_routes_summary}

Your task (Per-View Analysis):
1. Identify view-specific root causes (data flow, state management, API calls)
2. Map view's data dependencies (what endpoints it calls, what data it expects)
3. Identify view-specific validation requirements
4. Suggest targeted repair strategies for this view

Output format (JSON object):
{{
  "view_name": "{view_name}",
  "view_specific_issues": [
    {{
      "error_id": "1",
      "view_root_cause": "View-specific root cause",
      "data_dependencies": ["endpoint1", "endpoint2"],
      "repair_strategy": "surgical_patch or full_rewrite"
    }}
  ],
  "view_validation_requirements": [
    "Verify view correctly renders data from endpoint1"
  ]
}}

Generate the view-specific analysis now:"""
            
            view_tasks.append((view_name, view_prompt))
        
        # Execute all in parallel (Part A + per-view analyses)
        parallel_tasks = [
            asyncio.wait_for(
                call_llm_async(
                    model_name=Config().MODEL_QWEN_MAX,
                    prompt=part_a_prompt,
                    system_instruction="You are Rowan Hale, System Architect. Output ONLY valid JSON.",
                    persona_name="Rowan Hale",
                    max_tokens=150000
                ),
                timeout=180.0
            )
        ]
        
        for view_name, view_prompt in view_tasks:
            parallel_tasks.append(
                asyncio.wait_for(
                    call_llm_async(
                        model_name=Config().MODEL_QWEN_MAX,
                        prompt=view_prompt,
                        system_instruction="You are Rowan Hale, System Architect. Output ONLY valid JSON.",
                        persona_name="Rowan Hale",
                        max_tokens=150000
                    ),
                    timeout=120.0
                )
            )
        
        try:
            parallel_results = await asyncio.gather(*parallel_tasks, return_exceptions=True)
            
            # Parse Part A (module-level analysis)
            part_a_result = {}
            if not isinstance(parallel_results[0], Exception):
                part_a_text = parallel_results[0].get("text", "") if isinstance(parallel_results[0], dict) else str(parallel_results[0])
                json_start = part_a_text.find('{')
                json_end = part_a_text.rfind('}') + 1
                if json_start >= 0 and json_end > json_start:
                    json_str = part_a_text[json_start:json_end]
                    part_a_result = json.loads(json_str)
                    narrate("Rowan Hale", f"Part A complete: {len(part_a_result.get('root_cause_analysis', []))} root causes identified")
            
            # Parse per-view analyses
            view_analyses = []
            for i, result in enumerate(parallel_results[1:], 1):
                if not isinstance(result, Exception):
                    view_text = result.get("text", "") if isinstance(result, dict) else str(result)
                    json_start = view_text.find('{')
                    json_end = view_text.rfind('}') + 1
                    if json_start >= 0 and json_end > json_start:
                        json_str = view_text[json_start:json_end]
                        view_analysis = json.loads(json_str)
                        view_analyses.append(view_analysis)
            
            if view_analyses:
                narrate("Rowan Hale", f"Per-view analysis complete: {len(view_analyses)} views analyzed in parallel")
            
            # Merge Part A + per-view analyses into final repair plan
            final_plan = {
                "root_cause_analysis": part_a_result.get("root_cause_analysis", []),
                "file_impact_summary": part_a_result.get("file_impact_summary", {}),
                "validation_checklist": part_a_result.get("validation_checklist", []),
                "view_analyses": view_analyses
            }
            
            # Add view-specific insights to validation checklist
            for view_analysis in view_analyses:
                view_reqs = view_analysis.get("view_validation_requirements", [])
                final_plan["validation_checklist"].extend(view_reqs)
            
            return final_plan
            
        except asyncio.TimeoutError:
            narrate("Rowan Hale", "RepairPlan TIMEOUT — falling back to single-call analysis")
            return {}
        except Exception as e:
            narrate("Rowan Hale", f"RepairPlan failed: {e}")
            return {}

    async def _create_repair_plan(self, target: str, todo: list, module_dir: Path, rowan_plan: dict = None) -> list:
        """
        STEP 2 (PLAN): Marcus receives Rowan's RepairPlan and creates task assignments.
        Groups related issues, determines dependencies, and assigns work to specific personas.
        Returns a list of tasks with assigned personas and cross-file context.
        """
        from llm_router import call_llm_async
        
        # Extract endpoint and link mappings for Marcus's context
        endpoint_map = self._extract_endpoint_map(module_dir)
        frontend_links = self._extract_frontend_links(module_dir)
        
        # Collect all files involved in the errors
        involved_files = set()
        for item in todo:
            if item.get('file'):
                involved_files.add(item['file'])
        
        # Read all involved files for context
        file_contents = {}
        for file_path in involved_files:
            full_path = module_dir / file_path
            if full_path.exists():
                try:
                    content = full_path.read_text(encoding='utf-8', errors='ignore')
                    file_contents[file_path] = content[:8000].rsplit('\n', 1)[0]  # Limit to 8KB per file, truncated at line boundary
                except Exception:
                    pass
        
        # Build the planning prompt with endpoint/link context
        issues_summary = "\n".join([
            f"  [{item['id']}] {item['category']}/{item['file']}: {item['text'][:200]}"
            for item in todo
        ])
        
        files_summary = "\n".join([
            f"  {path}: {len(content)} chars"
            for path, content in file_contents.items()
        ])
        
        endpoint_summary = "\n".join([
            f"  {info['method']} {path} -> {info['file']}:{info['line']}"
            for path, info in endpoint_map.items()
        ]) if endpoint_map else "  (No endpoints found)"
        
        frontend_summary = "\n".join([
            f"  {path} <- {refs[0]['file']}:{refs[0]['line']}" + (f" (+{len(refs)-1} more)" if len(refs) > 1 else "")
            for path, refs in frontend_links.items()
        ]) if frontend_links else "  (No frontend links found)"
        
        # Include Rowan's RepairPlan if available
        rowan_plan_section = ""
        if rowan_plan:
            rowan_plan_section = f"""
ROWAN HALE'S REPAIR PLAN (System Architect):
{json.dumps(rowan_plan, indent=2)}

Rowan has traced root causes and mapped cross-file invariants. Use this plan to create task assignments.
"""
        
        planning_prompt = f"""You are Marcus Hale, Lead Engineer. Rowan Hale (System Architect) has analyzed these {len(todo)} errors and created a RepairPlan. Your job is to create task assignments based on Rowan's analysis.

ERRORS TO FIX:
{issues_summary}

FILES INVOLVED:
{files_summary}

BACKEND ENDPOINTS (from app.py, *_routes.py, and routers/*.py):
{endpoint_summary}

FRONTEND LINKS (fetch calls in TSX files):
{frontend_summary}
{rowan_plan_section}
CROSS-REFERENCE ANALYSIS:
- Match frontend fetch() calls to backend endpoints
- Identify missing endpoints (frontend calls but backend doesn't define)
- Identify unused endpoints (backend defines but frontend doesn't call)
- Check for path mismatches (e.g., frontend calls /api/weather but backend defines /weather)

Your task:
1. Use Rowan's root cause analysis to guide your task assignments
2. Group related errors that should be fixed together
3. Determine the optimal repair order (dependencies)
4. Assign each task to the most appropriate persona:
   - Isaac Moreno (Backend): Python routes, API endpoints, database logic
   - Elliot Shea (Logic): Business logic, calculations, data processing
   - Juniper (UI): React components, styling, user interface
   - Dr. Mira Kessler (Validation): Testing and verification
5. Identify cross-file dependencies (e.g., "fix route first, then update component")
6. Include endpoint/link mapping context in your plan so builders know exact paths
7. Reference Rowan's validation checklist in your task descriptions

Output format (JSON array):
[
  {{
    "task_id": 1,
    "persona": "Isaac Moreno",
    "issue_ids": [1, 3],
    "description": "Fix API route to return proper data structure",
    "files": ["app.py", "routers/weather.py"],
    "dependencies": [],
    "context": "Must include timeout: 8000 in geolocation calls",
    "endpoint_mapping": {{
      "GET /weather/current": "weather_routes.py:45",
      "frontend_fetch": "WeatherView.tsx:123"
    }},
    "validation_notes": "Verify endpoint returns correct data structure per Rowan's checklist"
  }},
  ...
]

Generate the repair plan now:"""

        try:
            from core.config import Config
            response = await call_llm_async(
                model_name=Config().MODEL_QWEN_MAX,
                prompt=planning_prompt,
                system_instruction="You are Marcus Hale, Lead Engineer. Output ONLY valid JSON.",
                persona_name="Marcus Hale"
            )
            
            # Parse the JSON response
            import json
            # Extract text from response dict (call_llm_async returns {"text": ..., "thought_signature": ...})
            response_text = response.get("text", "") if isinstance(response, dict) else str(response)
            # Extract JSON from response (might be wrapped in markdown)
            json_start = response_text.find('[')
            json_end = response_text.rfind(']') + 1
            if json_start >= 0 and json_end > json_start:
                json_str = response_text[json_start:json_end]
                repair_plan = json.loads(json_str)
                
                # Validate structure
                for task in repair_plan:
                    if not all(k in task for k in ['task_id', 'persona', 'issue_ids', 'description', 'files']):
                        raise ValueError("Missing required fields in repair plan")
                
                return repair_plan
            else:
                narrate("Marcus Hale", "Failed to parse repair plan JSON from LLM response")
                return None
                
        except Exception as e:
            narrate("Marcus Hale", f"Failed to create repair plan: {e}")
            return None

    async def _run_sequential_repair_cycle(self, target: str, skip_render: bool = False, validation_failures: list = None) -> bool:
        """
        The platform's repair strategy for a module, in five coordinated steps:
          1. SCAN — Full diagnostics (build, render, functional tests)
          2. PLAN — Marcus analyzes all errors and creates a coordinated repair plan
          3. DELEGATE — Marcus assigns work to specific personas with cross-file context
          4. EXECUTE — Personas execute their assigned repairs
          5. TEST — Full verification pass to confirm all issues resolved
        """
        from tools.repair import RUN_SINGLE_ISSUE_PATCH, MOCK_PATTERNS
        from core.toolset import RUN_BUILD_SCRIPT
        from core.module_snapshot import RepairTransaction
        import re as _re

        module_dir = self.backend_dir / "modules" / target
        todo_path = module_dir / "repair_todo.json"
        loop = asyncio.get_running_loop()

        # Phase 2.1: Create repair transaction with snapshot/rollback support
        transaction = RepairTransaction(module_dir)
        transaction.begin(label=target)

        # A module can reach the repair pipeline with its router never mounted onto
        # the live FastAPI app (only the successful-build path in tools/integration.py
        # performs that mount). Without this, every render/API check below will 404
        # forever, regardless of how many patches are applied to app.py's source.
        self._ensure_live_mount(target)

        # ── STEP 1: SCAN — Full diagnostics ─────────────────────────────────
        narrate("Dr. Mira Kessler", f"STEP 1/5 (SCAN) — Running full diagnostics for '{target}' (build, render, every button/link/function)...")
        diagnostic_before = await self.run_diagnostic(target, skip_render=skip_render, validation_failures=validation_failures)
        if diagnostic_before.get("overall_health") == "HEALTHY":
            narrate("Dr. Mira Kessler", f"'{target}' is already healthy — no repair needed.")
            return True
        if diagnostic_before.get("environment_error"):
            # The render check couldn't run (Playwright/browser tooling issue), not a
            # code defect. Running the repair loop here would feed the LLM fabricated
            # "issues" and burn repair attempts (and quarantine lifetime) on code that
            # was never actually broken. Skip the repair cycle entirely and flag this
            # attempt so the caller does NOT count it toward lifetime quarantine.
            self._last_repair_env_error = True
            narrate("System", f"Skipping repair for '{target}' — diagnostic reported an environment/tooling error, not a code defect: {diagnostic_before.get('summary')}")
            return False

        # ── STEP 2: Build todo list ─────────────────────────────────────────
        todo = await self._build_repair_todo(diagnostic_before, target)
        # FIX 4: Deduplicate errors before processing
        todo = _deduplicate_errors(todo)
        narrate("System", f"SCAN complete — found {len(todo)} issue(s) for '{target}':")
        for item in todo:
            narrate("System", f"  [{item['id']}] ({item['category']}/{item['file']}) {item['text'][:150]}")
        
        if not todo:
            narrate("System", f"No discrete issues could be extracted from diagnostics for '{target}' despite non-healthy status: {diagnostic_before.get('summary')}")
            # BUG-16 FIX: Signal this is a NON-ATTEMPT (no patch generated, no file touched)
            # so the caller does NOT count it toward lifetime quarantine.
            self._last_repair_non_attempt = True
            return False

        # H-64: Truncate BEFORE creating the repair plan so plan issue_ids
        # only reference items that will actually be in the working set.
        MAX_ITEMS_PER_CYCLE = 15
        if len(todo) > MAX_ITEMS_PER_CYCLE:
            narrate("Marcus Hale", f"Limiting to {MAX_ITEMS_PER_CYCLE} issues this cycle (had {len(todo)}).")
            todo = todo[:MAX_ITEMS_PER_CYCLE]

        # ── STEP 2: PLAN — Contract lint + Rowan traces root causes, then Marcus assigns tasks ──
        # STAGE 1 GATE: Validate contracts.json against actual code before planning
        contract_violations = self._lint_contracts_at_plan_time(target, module_dir)
        if contract_violations:
            narrate("Rowan Hale", f"CONTRACT LINT: Found {len(contract_violations)} contract violation(s) — adding to repair queue")
            for violation in contract_violations[:5]:
                narrate("Rowan Hale", f"  - {violation[:150]}")
            # Add contract violations to todo as high-priority items
            import hashlib
            for violation in contract_violations:
                fingerprint_src = f"contract|{target}|{violation[:500]}"
                stable_hash = hashlib.sha256(fingerprint_src.encode('utf-8')).hexdigest()[:16]
                todo.append({
                    "id": stable_hash,
                    "category": "contract",
                    "file": "contracts.json",
                    "text": violation,
                    "status": "pending",
                    "error": None
                })
        
        narrate("Rowan Hale", f"STEP 2/5 (PLAN) — Tracing root causes for {len(todo)} issue(s)...")
        rowan_plan = await self._create_rowan_repair_plan(target, todo, module_dir)
        if rowan_plan:
            rca_count = len(rowan_plan.get("root_cause_analysis", []))
            checklist_count = len(rowan_plan.get("validation_checklist", []))
            narrate("Rowan Hale", f"RepairPlan complete: {rca_count} root cause(s), {checklist_count} validation checks. Handoff to Marcus Hale for task assignment.")
        else:
            narrate("Rowan Hale", "RepairPlan failed — Marcus will proceed without root cause analysis.")
        
        narrate("Marcus Hale", f"STEP 2/5 (PLAN) — Creating coordinated repair plan from Rowan's analysis...")
        repair_plan = await self._create_repair_plan(target, todo, module_dir, rowan_plan=rowan_plan)
        if not repair_plan:
            narrate("Marcus Hale", "Failed to create repair plan — falling back to sequential repair")
            repair_plan = [{
                "task_id": 1,
                "persona": "Eliza",
                "issue_ids": [item['id'] for item in todo],
                "description": "Sequential repair of all issues",
                "files": list(set(item['file'] for item in todo if item.get('file'))),
                "dependencies": [],
                "context": ""
            }]
        else:
            narrate("Marcus Hale", f"Repair plan created with {len(repair_plan)} assigned task(s)")
        
        self._save_todo(todo_path, target, todo)

        # ── STEP 3: DELEGATE — Assign work to personas ──
        narrate("Marcus Hale", f"STEP 3/5 (DELEGATE) — Assigning repair tasks to personas...")
        for task in repair_plan:
            narrate(task.get('persona', 'Eliza'), f"Assigned: {task.get('description', 'repair task')}")

        # ── STEP 4: EXECUTE — Personas execute assigned repairs ──
        narrate("Marcus Hale", f"STEP 4/5 (EXECUTE) — Personas executing assigned repairs...")
        fixed_count = 0
        working_set = todo
        
        # MERGE-STEP HARDENING: Per-(target_file, normalized_error_signature) retry cap
        # Tracks attempts per (file, error_signature) to prevent infinite loops on unfixable errors
        if not hasattr(self, '_repair_signature_attempts'):
            self._repair_signature_attempts = {}
            try:
                from memory_system.memory_core import MemoryEngine
                _mem = MemoryEngine()
                # Get all modules from database
                cursor = _mem.get_connection().cursor()
                cursor.execute("SELECT DISTINCT module_name FROM repair_attempts")
                for row in cursor.fetchall():
                    _module = row[0]
                    for _attempt in _mem.get_repair_attempts(_module):
                        _tf = _attempt.get("target_file", "")
                        _es = _attempt.get("error_signature", "")
                        if _tf and _es:
                            _key = (_tf, _es.strip().lower())
                            self._repair_signature_attempts[_key] = _attempt.get("attempt_count", 1)
            except Exception:
                pass
        
        # FIX 2: PROACTIVE IMPORT NORMALIZATION — Run ONCE per cycle, not per item
        # Scan ALL .tsx files in module directory and normalize imports before attempting any patches.
        # This prevents "X is not defined" errors from reaching the patch stage.
        # TRANSACTION DISCIPLINE: If import normalization makes things worse, rollback entire transaction.
        _import_norm_applied = False
        _import_norm_snapshot = {}
        _baseline_build = None
        try:
            from llm_router import _normalize_imports
            _all_tsx_files = list(module_dir.rglob("*.tsx"))
            
            # SNAPSHOT: Save all file contents before normalization
            for _tsx_file in _all_tsx_files:
                try:
                    _import_norm_snapshot[str(_tsx_file)] = _tsx_file.read_text(encoding="utf-8", errors="ignore")
                except Exception:
                    pass
            
            # Get baseline build result before normalization
            try:
                from core.toolset import RUN_BUILD_SCRIPT
                _baseline_build = await loop.run_in_executor(
                    None,
                    lambda: RUN_BUILD_SCRIPT(module_name=target)
                )
            except Exception:
                pass
            
            for _tsx_file in _all_tsx_files:
                try:
                    _tsx_content = _tsx_file.read_text(encoding="utf-8", errors="ignore")
                    _normalized = _normalize_imports(_tsx_content, is_layout=False)
                    if _normalized != _tsx_content:
                        _tsx_file.write_text(_normalized, encoding="utf-8")
                        _import_norm_applied = True
                        narrate("Eliza", f"  IMPORT NORM: Normalized imports in {_tsx_file.name} (0 LLM calls)")
                except Exception as _tsx_norm_err:
                    pass
            
            # If we normalized any imports, force a bundle rebuild and compare
            if _import_norm_applied:
                narrate("Eliza", f"  IMPORT NORM: Triggering bundle rebuild after normalizing imports across {len(_all_tsx_files)} .tsx files")
                try:
                    from core.toolset import RUN_BUILD_SCRIPT
                    _rebuild_result = await loop.run_in_executor(
                        None,
                        lambda: RUN_BUILD_SCRIPT(module_name=target)
                    )
                    
                    # Check if rebuild made things worse
                    _baseline_errors = _count_build_errors(_baseline_build) if _baseline_build else 0
                    _rebuild_errors = _count_build_errors(_rebuild_result) if _rebuild_result else 0
                    
                    if _rebuild_errors > _baseline_errors:
                        # TRANSACTION ROLLBACK: Import normalization made things worse, rollback entire transaction
                        narrate("Eliza", f"  IMPORT NORM: ROLLBACK — rebuild has {_rebuild_errors} failure(s) vs baseline {_baseline_errors}, rolling back entire transaction")
                        if transaction.rollback():
                            narrate("System", f"Transaction rolled back for '{target}' due to import normalization regression")
                        return False
                    elif _build_succeeded(_rebuild_result):
                        narrate("Eliza", f"  IMPORT NORM: Bundle rebuild succeeded")
                    else:
                        narrate("Eliza", f"  IMPORT NORM: Bundle rebuild has {_rebuild_errors} failure(s) — continuing with repair")
                except Exception as _rebuild_err:
                    narrate("Eliza", f"  IMPORT NORM: Bundle rebuild failed: {_rebuild_err} — continuing with repair")
        except Exception as _import_norm_err:
            narrate("Eliza", f"  IMPORT NORM: Proactive normalization failed: {_import_norm_err}")
        
        # Helper function to execute a single repair asynchronously
        async def _execute_single_repair_async(item, idx, total_count):
            """Execute repair for a single issue, returning (item, fixed_count_delta)"""
            from core.config import Config
            from llm_router import call_llm_async
            from tools.repair import RUN_SINGLE_ISSUE_PATCH, MOCK_PATTERNS, apply_find_replace_patches
            from core.deterministic_repair import DeterministicRepairEngine
            
            fixed_delta = 0
            
            # Normalize error signature for retry tracking
            _error_sig = _normalize_error_signature(item["text"])
            _retry_key = (item["file"], _error_sig)
            _retry_count = self._repair_signature_attempts.get(_retry_key, 0)

            if _retry_count >= 3:
                narrate("Eliza", f"  Issue {idx} BLOCKED — ({item['file']}, {_error_sig}) has already failed 3 repair attempts. Marking as unfixable.")
                item["status"] = "failed"
                item["error"] = f"Blocked: ({item['file']}, {_error_sig}) exceeded 3 repair attempts"
                self._save_todo(todo_path, target, todo)
                return (item, 0)

            # SELF-LEARNING CHECK
            _prior_unresolved = self._get_prior_unresolved_attempts(target, item["text"])
            if _prior_unresolved >= 3:
                item["status"] = "failed"
                item["error"] = (
                    f"Skipped — this exact issue has already failed {_prior_unresolved} prior "
                    "repair attempts (see memory: repair_attempts). Needs human review instead "
                    "of another automated patch cycle."
                )
                narrate("Eliza", f"  Issue {idx} SKIPPED — {_prior_unresolved} prior failed attempts logged in memory, not retrying blindly.")
                self._save_todo(todo_path, target, todo)
                return (item, 0)

            file_path = module_dir / item["file"]
            pre_patch_content = None
            true_baseline_content = None
            if file_path.exists():
                try:
                    true_baseline_content = file_path.read_text(encoding="utf-8", errors="ignore")
                    pre_patch_content = true_baseline_content
                except Exception:
                    pre_patch_content = None
                    true_baseline_content = None

            # Capture pre-patch build error set for build-category patches
            _pre_patch_build_errors: set = set()
            if item["category"] == "build" and file_path.exists():
                try:
                    _pre_build_output = await loop.run_in_executor(None, lambda: RUN_BUILD_SCRIPT(module_name=target))
                    for _line in _pre_build_output.splitlines():
                        if "esbuild FAILED" in _line or "error" in _line.lower():
                            _pre_patch_build_errors.add(_line.strip())
                except Exception:
                    pass

            # Deterministic repair engine - handles syntax errors, lucide imports, and other deterministic fixes
            if pre_patch_content:
                # PRE-PROCESSING: Fix common structural issues before LLM repair
                try:
                    _pre_fixed_content = self._pre_process_structural_fixes(pre_patch_content, item["file"], item["text"])
                    if _pre_fixed_content != pre_patch_content:
                        _pre_stripped = _strip_strings_and_comments_for_tsx(_pre_fixed_content) if item["file"].endswith(('.tsx', '.ts')) else None
                        _pre_valid = True
                        if _pre_stripped is not None and _pre_stripped.count('{') != _pre_stripped.count('}'):
                            _pre_valid = False
                            narrate("Eliza", f"  Issue {idx} pre-processing rejected: unbalanced braces in output")
                        if _pre_valid:
                            pre_patch_content = _pre_fixed_content
                            file_path.write_text(_pre_fixed_content, encoding="utf-8")
                            narrate("Eliza", f"  Issue {idx} pre-processed: applied structural fixes before deterministic repair")
                        else:
                            if true_baseline_content is not None:
                                file_path.write_text(true_baseline_content, encoding="utf-8")
                            pre_patch_content = true_baseline_content
                except Exception as _pre_err:
                    narrate("Eliza", f"  Issue {idx} pre-processing failed: {_pre_err}")
                    if true_baseline_content is not None:
                        try:
                            file_path.write_text(true_baseline_content, encoding="utf-8")
                        except Exception:
                            pass
                        pre_patch_content = true_baseline_content
                
                try:
                    contracts = self._load_architecture_contract(target)
                    engine = DeterministicRepairEngine(module_dir, contracts)
                    success, new_content, desc = engine.repair(item["file"], item["text"], pre_patch_content)
                    
                    if success:
                        if item["file"].endswith('.py'):
                            try:
                                ast.parse(new_content)
                            except SyntaxError as se:
                                narrate("Eliza", f"  Issue {idx} deterministic repair rejected: syntax error at line {se.lineno}")
                                success = False
                        elif item["file"].endswith(('.tsx', '.ts')):
                            _new_stripped = _strip_strings_and_comments_for_tsx(new_content)
                            if _new_stripped.count('{') != _new_stripped.count('}'):
                                narrate("Eliza", f"  Issue {idx} deterministic repair rejected: unbalanced braces")
                                success = False
                            elif _new_stripped.count('(') != _new_stripped.count(')'):
                                narrate("Eliza", f"  Issue {idx} deterministic repair rejected: unbalanced parentheses")
                                success = False
                            elif len(new_content) < len(pre_patch_content) * 0.8:
                                narrate("Eliza", f"  Issue {idx} deterministic repair rejected: file shrank {100 - int(len(new_content)/len(pre_patch_content)*100)}% (threshold: 20%)")
                                success = False
                        
                        if success:
                            file_path.write_text(new_content, encoding="utf-8")
                            if item["file"].endswith(('.tsx', '.ts')):
                                build_output = await loop.run_in_executor(None, lambda: RUN_BUILD_SCRIPT(module_name=target))
                                if "esbuild FAILED" in build_output:
                                    file_path.write_text(pre_patch_content, encoding="utf-8")
                                    narrate("Eliza", f"  Issue {idx} deterministic repair rejected: esbuild validation failed, reverted")
                                    success = False
                            
                            if success:
                                narrate("Eliza", f"  Issue {idx} FIXED via deterministic repair: {desc}")
                                item["status"] = "fixed"
                                item["error"] = None
                                item["fix_summary"] = desc
                                return (item, 1)
                except Exception as _det_err:
                    narrate("Eliza", f"  Issue {idx} deterministic repair failed: {_det_err} — falling through to LLM repair")

            # LLM REPAIR GUARDS
            _error_text_lower = item["text"].lower()
            _is_resolve_error = (
                "import resolution failed" in _error_text_lower or
                "cannot resolve" in _error_text_lower or
                "module not found" in _error_text_lower or
                "relative import" in _error_text_lower or
                item.get("category") == "import"
            )
            if _is_resolve_error:
                narrate("Eliza", f"  Issue {idx} SKIPPED — resolve/import errors must be fixed deterministically, not by LLM.")
                item["status"] = "failed"
                item["error"] = "Resolve errors cannot be sent to LLM — must be fixed by import normalization or deterministic repair"
                self._save_todo(todo_path, target, todo)
                self._log_repair_attempt(target, item, outcome="no_patch")
                return (item, 0)

            # ESCALATION LADDER
            if _retry_count >= 4:
                narrate("Eliza", f"  Issue {idx} QUARANTINED — ({item['file']}, {_error_sig}) has failed all 4 escalation rungs. Generating dossier for human review.")
                item["status"] = "failed"
                item["error"] = f"Quarantined: ({item['file']}, {_error_sig}) exceeded 4 escalation rungs"
                self._save_todo(todo_path, target, todo)
                self._log_repair_attempt(target, item, outcome="quarantined")
                self._repair_lifetime_attempts[target] = self._repair_lifetime_attempts.get(target, 0) + 1
                return (item, 0)

            patch_result = {"applied": False, "patch_text": "", "error": "", "rejected": []}
            
            if _retry_count == 3:
                # RUNG 4: A/B variant generation
                narrate("Eliza", f"  Issue {idx} RUNG 4 — Generating A/B variant for ({item['file']}, {_error_sig})")
                try:
                    file_content = file_path.read_text(encoding="utf-8", errors="ignore") if file_path.exists() else ""
                    variant_prompt = (
                        f"Generate an alternative implementation for {item['file']} that fixes:\n{item['text']}\n\n"
                        f"Current file content:\n{file_content[:8000]}\n\n"
                        f"Output the COMPLETE corrected file content (not patches)."
                    )
                    variant_response = await call_llm_async(
                        model_name=Config().MODEL_QWEN_MAX,
                        prompt=variant_prompt,
                        system_instruction="You are a senior developer. Output ONLY the complete corrected file content.",
                        persona_name="Eliza"
                    )
                    variant_text = variant_response.get("text", "") if isinstance(variant_response, dict) else str(variant_response)
                    if variant_text and len(variant_text) > 100:
                        ab_result = await self.run_ab_test(target, variant_text)
                        if ab_result.get("winner") == "variant":
                            narrate("Eliza", f"  Issue {idx} A/B TEST PASSED — variant wins")
                            item["status"] = "fixed"
                            item["fix_summary"] = f"A/B variant: {ab_result.get('variant_score', 0)} vs baseline {ab_result.get('baseline_score', 0)}"
                            self._log_repair_attempt(target, item, outcome="fixed")
                            return (item, 1)
                        else:
                            narrate("Eliza", f"  Issue {idx} A/B TEST FAILED — baseline wins")
                except Exception as _ab_err:
                    narrate("Eliza", f"  Issue {idx} A/B TEST ERROR: {_ab_err}")
                self._repair_signature_attempts[_retry_key] = _retry_count + 1
                self._persist_signature_attempt(str(file_path), _error_sig, _retry_count + 1)
                self._log_repair_attempt(target, item, outcome="kept")
                return (item, 0)

            elif _retry_count == 2:
                # RUNG 3: Qwen Max with full-file + contract + prior-failed-patch diffs
                narrate("Eliza", f"  Issue {idx} RUNG 3 — Qwen Max with full context and prior-failed-patch history")
                try:
                    from memory_system.memory_core import MemoryEngine
                    prior_attempts = MemoryEngine().get_repair_attempts(target, issue_text=item["text"], limit=5)
                    failed_patches = [a.get("patch_text", "") for a in prior_attempts if a.get("patch_text")]
                    full_file_content = file_path.read_text(encoding="utf-8", errors="ignore") if file_path.exists() else ""
                    contract = self._load_architecture_contract(target)
                    contract_text = json.dumps(contract, indent=2) if contract else "No contract available"
                    failed_patches_text = "\n---\n".join([f"Attempt {i+1}:\n{p[:500]}" for i, p in enumerate(failed_patches)]) if failed_patches else "No prior failed patches"
                    
                    rung3_prompt = (
                        f"MODULE: {target}\nFILE: {item['file']}\n\n"
                        f"ISSUE TO FIX:\n{item['text']}\n\n"
                        f"ARCHITECTURE CONTRACT:\n{contract_text}\n\n"
                        f"PRIOR FAILED PATCHES (DO NOT REPEAT THESE):\n{failed_patches_text}\n\n"
                        f"FULL FILE CONTENT:\n{full_file_content[:12000]}\n\n"
                        f"Generate a minimal FIND/REPLACE patch in ===PATCH=== format."
                    )
                    rung3_response = await call_llm_async(
                        model_name=Config().MODEL_QWEN_MAX,
                        prompt=rung3_prompt,
                        system_instruction="You are Eliza. Output ONLY ===PATCH=== blocks with FIND and REPLACE sections.",
                        persona_name="Eliza"
                    )
                    rung3_patch = rung3_response.get("text", "") if isinstance(rung3_response, dict) else str(rung3_response)
                    if rung3_patch and "===PATCH===" in rung3_patch:
                        original_content = file_path.read_text(encoding="utf-8", errors="ignore") if file_path.exists() else ""
                        new_content, applied_count, rejected = apply_find_replace_patches(original_content, rung3_patch)
                        if applied_count > 0:
                            file_path.write_text(new_content, encoding="utf-8")
                            patch_result = {"applied": True, "patch_text": rung3_patch, "patches_applied": applied_count}
                            narrate("Eliza", f"  Issue {idx} RUNG 3 patch applied: {applied_count} patches")
                        else:
                            patch_result = {"applied": False, "rejected": rejected, "patch_text": rung3_patch}
                    else:
                        patch_result = {"applied": False, "error": "No valid patch from Rung 3", "patch_text": ""}
                except Exception as _rung3_err:
                    narrate("Eliza", f"  Issue {idx} RUNG 3 ERROR: {_rung3_err}")
                    patch_result = {"applied": False, "error": str(_rung3_err), "patch_text": ""}
                self._repair_signature_attempts[_retry_key] = _retry_count + 1
                self._persist_signature_attempt(str(file_path), _error_sig, _retry_count + 1)

            elif _retry_count == 1:
                # RUNG 2: Qwen Plus surgical patch
                narrate("Eliza", f"  Issue {idx} RUNG 2 — Qwen Plus surgical patch")
                try:
                    surgical_ctx = self._assemble_surgical_repair_context(target, item, module_dir)
                    file_content = file_path.read_text(encoding="utf-8", errors="ignore") if file_path.exists() else ""
                    rung2_prompt = (
                        f"MODULE: {target}\nFILE: {item['file']}\n\n"
                        f"ISSUE TO FIX:\n{item['text']}\n\n"
                        f"ARCHITECTURE CONTRACT CONTEXT:\n{surgical_ctx}\n\n"
                        f"FILE CONTENT:\n{file_content[:8000]}\n\n"
                        f"Generate a minimal FIND/REPLACE patch in ===PATCH=== format."
                    )
                    rung2_response = await call_llm_async(
                        model_name=Config().MODEL_QWEN_PLUS,
                        prompt=rung2_prompt,
                        system_instruction="You are Eliza. Output ONLY ===PATCH=== blocks with FIND and REPLACE sections.",
                        persona_name="Eliza"
                    )
                    rung2_patch = rung2_response.get("text", "") if isinstance(rung2_response, dict) else str(rung2_response)
                    if rung2_patch and "===PATCH===" in rung2_patch:
                        original_content = file_path.read_text(encoding="utf-8", errors="ignore") if file_path.exists() else ""
                        new_content, applied_count, rejected = apply_find_replace_patches(original_content, rung2_patch)
                        if applied_count > 0:
                            file_path.write_text(new_content, encoding="utf-8")
                            patch_result = {"applied": True, "patch_text": rung2_patch, "patches_applied": applied_count}
                            narrate("Eliza", f"  Issue {idx} RUNG 2 patch applied: {applied_count} patches")
                        else:
                            patch_result = {"applied": False, "rejected": rejected, "patch_text": rung2_patch}
                    else:
                        patch_result = {"applied": False, "error": "No valid patch from Rung 2", "patch_text": ""}
                except Exception as _rung2_err:
                    narrate("Eliza", f"  Issue {idx} RUNG 2 ERROR: {_rung2_err}")
                    patch_result = {"applied": False, "error": str(_rung2_err), "patch_text": ""}
                self._repair_signature_attempts[_retry_key] = _retry_count + 1
                self._persist_signature_attempt(str(file_path), _error_sig, _retry_count + 1)

            else:
                # RUNG 1: Deterministic repair
                surgical_ctx = self._assemble_surgical_repair_context(target, item, module_dir)
                try:
                    from memory_system.memory_core import MemoryEngine
                    _prior_mem = MemoryEngine()
                    _prior_attempts = _prior_mem.get_repair_attempts(target, issue_text=item["text"], limit=5)
                    _failed_patches = [a.get("patch_text", "") for a in _prior_attempts if a.get("patch_text") and a.get("outcome") in ("kept", "reverted")]
                except Exception:
                    _failed_patches = []
                patch_result = await loop.run_in_executor(
                    None,
                    lambda _item=item, _ctx=surgical_ctx, _fp=_failed_patches: RUN_SINGLE_ISSUE_PATCH(target, _item["file"], _item["text"], str(module_dir), surgical_context=_ctx, prior_failed_patches=_fp),
                )
                self._repair_signature_attempts[_retry_key] = _retry_count + 1
                self._persist_signature_attempt(str(file_path), _error_sig, _retry_count + 1)

            _patch_text = patch_result.get("patch_text") or ""
            if len(_patch_text.strip()) < 20 and patch_result.get("applied"):
                narrate("Eliza", f"  Issue {idx} REJECTED — LLM reply too short ({len(_patch_text)} chars), not a valid patch")
                patch_result["applied"] = False
                patch_result["rejected"] = ["LLM reply under 20 chars — not a valid patch attempt"]
            
            if patch_result.get("applied"):
                try:
                    post_content = file_path.read_text(encoding="utf-8", errors="ignore")
                    
                    _view_imports_post = _re.findall(r'import\s+\w+View\s+from\s+[\'"]\./\w+View[\'"]', post_content)
                    _view_imports_pre = _re.findall(r'import\s+\w+View\s+from\s+[\'"]\./\w+View[\'"]', pre_patch_content) if pre_patch_content else []
                    _stub_patterns = [
                        r'view\s+is\s+loading\s+or\s+unavailable',
                        r'placeholder\s+view',
                        r'stub\s+component',
                        r'awaiting\s+implementation',
                    ]
                    _has_stubs = any(_re.search(p, post_content, _re.IGNORECASE) for p in _stub_patterns)

                    _stripped_views = len(_view_imports_pre) > len(_view_imports_post)
                    _file_shrunk = pre_patch_content and len(post_content) < len(pre_patch_content) * 0.8
                    if _stripped_views or _has_stubs or _file_shrunk:
                        reason = "file shrank >20%" if _file_shrunk else "would strip *View imports or inject stubs"
                        narrate("Eliza", f"  PATCH GUARD: Rejecting patch to {item['file']} — {reason}")
                        if pre_patch_content:
                            file_path.write_text(pre_patch_content, encoding="utf-8")
                        patch_result["applied"] = False
                        patch_result["rejected"] = [f"PATCH GUARD: {reason}"]
                except Exception as _guard_e:
                    narrate("Eliza", f"  PATCH GUARD: Error during guard check: {_guard_e}")
            
            if not patch_result.get("applied"):
                item["status"] = "failed"
                item["error"] = patch_result.get("error") or "; ".join(patch_result.get("rejected", [])) or "no patch applied"
                narrate("Eliza", f"  Issue {idx} NOT patched: {item['error'][:150]}")
                self._repair_signature_attempts[_retry_key] = _retry_count + 1
                self._save_todo(todo_path, target, todo)
                self._log_repair_attempt(target, item, outcome="no_patch")
                return (item, 0)

            if item["category"] == "mock":
                try:
                    new_content = file_path.read_text(encoding="utf-8", errors="ignore")
                    still_present = any(_re.search(p, new_content, _re.IGNORECASE) for p in MOCK_PATTERNS)
                except Exception:
                    still_present = True
                item["status"] = "failed" if still_present else "fixed"
                if item["status"] == "fixed":
                    item["fix_summary"] = (patch_result.get("patch_text") or "")[:800]
                    narrate("Dr. Mira Kessler", f"  Verify issue {idx}: FIXED")
                    self._save_todo(todo_path, target, todo)
                    self._log_repair_attempt(target, item, outcome="fixed" if item["status"] == "fixed" else "kept")
                    return (item, 1)
                else:
                    narrate("Dr. Mira Kessler", f"  Verify issue {idx}: STILL FAILING")
                    self._save_todo(todo_path, target, todo)
                    self._log_repair_attempt(target, item, outcome="kept")
                    return (item, 0)

            if item["category"] == "build_py":
                still_present = bool(self._check_python_syntax(module_dir))
                item["status"] = "failed" if still_present else "fixed"
                if item["status"] == "fixed":
                    item["fix_summary"] = (patch_result.get("patch_text") or "")[:800]
                    narrate("Dr. Mira Kessler", f"  Verify issue {idx}: FIXED")
                    self._save_todo(todo_path, target, todo)
                    self._log_repair_attempt(target, item, outcome="fixed" if item["status"] == "fixed" else "kept")
                    return (item, 1)
                else:
                    narrate("Dr. Mira Kessler", f"  Verify issue {idx}: STILL FAILING")
                    self._save_todo(todo_path, target, todo)
                    self._log_repair_attempt(target, item, outcome="kept")
                    return (item, 0)

            build_output = await loop.run_in_executor(None, lambda: RUN_BUILD_SCRIPT(module_name=target))
            _build_failure_markers = ("esbuild FAILED", "VALIDATION FAILED", "IMPORT RESOLUTION FAILED", "VERIFICATION GATE FAILED", "FAILED: Bundle rebuild did not succeed")
            build_broke = any(m in build_output for m in _build_failure_markers)
            if build_broke and true_baseline_content is not None:
                _should_revert = True
                if item["category"] == "build" and _pre_patch_build_errors:
                    _post_build_errors = set()
                    for _line in build_output.splitlines():
                        if "esbuild FAILED" in _line or "error" in _line.lower():
                            _post_build_errors.add(_line.strip())
                    _new_errors = _post_build_errors - _pre_patch_build_errors
                    if not _new_errors:
                        _should_revert = False
                        narrate("Eliza", f"  Issue {idx} build-category patch: same error set as pre-patch, not a regression")
                if _should_revert:
                    try:
                        file_path.write_text(true_baseline_content, encoding="utf-8")
                        await loop.run_in_executor(None, lambda: RUN_BUILD_SCRIPT(module_name=target))
                        narrate("Eliza", f"  Issue {idx} patch REVERTED — it broke the build.")
                    except Exception:
                        pass
                    item["status"] = "failed"
                    item["error"] = "patch broke the build; reverted"
                    _new_retry_count = _retry_count + 1
                    self._repair_signature_attempts[_retry_key] = _new_retry_count
                    self._persist_signature_attempt(str(file_path), _normalize_error_signature(item["text"]), _new_retry_count)
                    self._save_todo(todo_path, target, todo)
                    self._log_repair_attempt(target, item, outcome="reverted")
                    return (item, 0)

            # Verify THIS specific issue is actually gone
            if item["category"] == "build":
                if _pre_patch_build_errors:
                    _post_build_errors = set()
                    for _line in build_output.splitlines():
                        if "esbuild FAILED" in _line or "error" in _line.lower():
                            _post_build_errors.add(_line.strip())
                    _resolved_errors = _pre_patch_build_errors - _post_build_errors
                    issue_still_present = not _resolved_errors
                else:
                    issue_still_present = "esbuild FAILED" in build_output
            elif item["category"] == "api" and item.get("api_path"):
                verify_result = await self._run_render_check(target)
                _api_key_map = {
                    "404": "api_404s", "500": "api_500s", "422": "api_422s",
                    "hang": "api_pending", "empty": "api_empty",
                    "slow": "api_slow", "auto_stub": "api_auto_stub",
                    "request_failed": "api_req_failed",
                }
                _api_list_key = _api_key_map.get(item["api_status"])
                if _api_list_key:
                    _current_api_paths = verify_result.get(_api_list_key, []) or []
                    issue_still_present = item["api_path"] in _current_api_paths
                else:
                    issue_still_present = True
            elif item["category"] == "contract" and item.get("file") == "contracts.json":
                contract_violations = self._lint_contracts_at_plan_time(target, module_dir)
                _issue_text = item["text"]
                issue_still_present = any(_issue_text[:80] in cv for cv in contract_violations)
            elif item["category"] == "cross_file":
                from build import check_cross_file_invariants
                _cf_violations = check_cross_file_invariants(module_dir)
                _issue_text = item["text"]
                issue_still_present = any(_issue_text[:80] in cfv for cfv in _cf_violations)
            elif item["category"] == "schema_violation":
                _probe_results = await self._probe_all_contract_routes(target, module_dir)
                _issue_text = item["text"]
                issue_still_present = any(_issue_text[:80] in ps for ps in _probe_results)
            else:
                verify_result = await self._run_render_check(target)
                if item["category"] == "render":
                    _candidates = verify_result.get("console_errors", []) or []
                    if verify_result.get("error_summary"):
                        _candidates = _candidates + [verify_result["error_summary"]]
                elif item["category"] == "functional":
                    _candidates = verify_result.get("functional_failures", []) or []
                else:
                    _candidates = (
                        (verify_result.get("console_errors", []) or [])
                        + (verify_result.get("functional_failures", []) or [])
                        + ([verify_result["error_summary"]] if verify_result.get("error_summary") else [])
                    )

                def _normalize(s: str) -> str:
                    return _re.sub(r"\d+", "#", (s or "").strip().lower())

                _issue_norm = _normalize(item["text"])[:200]
                issue_still_present = bool(_issue_norm) and any(
                    _issue_norm in _normalize(c) or _normalize(c)[:200] == _issue_norm
                    for c in _candidates
                )

            item["status"] = "failed" if issue_still_present else "fixed"
            if item["status"] == "fixed":
                item["fix_summary"] = (patch_result.get("patch_text") or "")[:800]
                narrate("Eliza", f"  Verify issue {idx}: FIXED")
                self._save_todo(todo_path, target, todo)
                self._log_repair_attempt(target, item, outcome="fixed")
                if _retry_key in self._repair_signature_attempts:
                    del self._repair_signature_attempts[_retry_key]
                return (item, 1)
            else:
                if pre_patch_content is not None:
                    try:
                        file_path.write_text(pre_patch_content, encoding="utf-8")
                        await loop.run_in_executor(None, lambda: RUN_BUILD_SCRIPT(module_name=target))
                        narrate("Eliza", f"  Verify issue {idx}: STILL FAILING — reverted patch")
                    except Exception:
                        narrate("Eliza", f"  Verify issue {idx}: STILL FAILING — revert failed")
                else:
                    narrate("Eliza", f"  Verify issue {idx}: STILL FAILING — no pre-patch snapshot to revert")
                item["error"] = "patch did not fix the issue; reverted"
                _new_retry_count = _retry_count + 1
                self._repair_signature_attempts[_retry_key] = _new_retry_count
                self._persist_signature_attempt(str(file_path), _normalize_error_signature(item["text"]), _new_retry_count)
                self._save_todo(todo_path, target, todo)
                self._log_repair_attempt(target, item, outcome="kept")
                return (item, 0)
        
        # Collect all issues from repair plan
        all_issues_to_repair = []
        for task in repair_plan:
            task_id = task.get('task_id', 0)
            persona = task.get('persona', 'Eliza')
            issue_ids = task.get('issue_ids', [])
            task_desc = task.get('description', '')
            
            task_issues = [item for item in working_set if item['id'] in issue_ids]
            
            resolved_ids = {item['id'] for item in task_issues}
            unresolved_ids = set(issue_ids) - resolved_ids
            if unresolved_ids:
                narrate("Eliza", f"ERROR: Task {task_id} references unresolved issue IDs: {unresolved_ids}. These may have been dropped during deduplication or truncation.")
                if not task_issues:
                    continue
            
            if not task_issues:
                continue
            
            narrate(persona, f"TASK {task_id}: {task_desc} ({len(task_issues)} issue(s))")
            all_issues_to_repair.extend(task_issues)
        
        # Execute repairs in parallel batches of 5
        _issue_idx = 0
        batch_size = 5
        for batch_start in range(0, len(all_issues_to_repair), batch_size):
            batch_end = min(batch_start + batch_size, len(all_issues_to_repair))
            batch = all_issues_to_repair[batch_start:batch_end]
            
            narrate("Eliza", f"Executing repair batch: issues {_issue_idx + 1} to {_issue_idx + len(batch)} of {len(all_issues_to_repair)}")
            
            # Create async tasks for this batch
            batch_tasks = []
            for i, item in enumerate(batch):
                _issue_idx += 1
                idx = _issue_idx
                narrate("Eliza", f"STEP 4/5 — Repairing issue {idx}/{len(working_set)}: [{item['category']}] {item['text'][:120]}")
                batch_tasks.append(_execute_single_repair_async(item, idx, len(working_set)))
            
            # Execute batch in parallel
            batch_results = await asyncio.gather(*batch_tasks, return_exceptions=True)
            
            # Process results
            for result in batch_results:
                if isinstance(result, Exception):
                    narrate("Eliza", f"Batch repair task failed with exception: {result}")
                    continue
                item, fixed_delta = result
                fixed_count += fixed_delta

        # ── STEP 5: TEST — Full verification pass ──────────────────────────────────
        narrate("Dr. Mira Kessler", f"STEP 5/5 (TEST) — Re-running full diagnostics for '{target}' after repair cycle...")
        run_discovery_and_registration()
        diagnostic_after = await self.run_diagnostic(target)

        # Fix #7: Post-repair regression detection — compare before/after issue sets
        # to catch fix-one-break-three scenarios where a patch resolves one issue
        # but introduces new ones that weren't present before the repair cycle.
        # REGRESSION BUDGET: Weight by severity tier (syntax/mount > data > visual)
        def _extract_issue_signatures(diag):
            sigs = set()
            for err in diag.get("build_errors", []):
                sigs.add(("build", _normalize_error_signature(err)))
            for err in diag.get("python_errors", []):
                sigs.add(("python", _normalize_error_signature(err)))
            for err in diag.get("render_errors", []):
                sigs.add(("render", _normalize_error_signature(err)))
            for err in diag.get("functional_failures", []):
                sigs.add(("functional", _normalize_error_signature(err)))
            for status, paths in (diag.get("api_errors", {}) or {}).items():
                for p in (paths or []):
                    sigs.add(("api", f"{status}:{p}"))
            return sigs

        before_sigs = _extract_issue_signatures(diagnostic_before)
        after_sigs = _extract_issue_signatures(diagnostic_after)
        new_issues = after_sigs - before_sigs
        resolved_issues = before_sigs - after_sigs

        def _severity_weight(category: str) -> int:
            if category in ("build", "python"):
                return 10
            elif category == "api":
                return 5
            elif category == "functional":
                return 3
            else:
                return 1

        new_weight = sum(_severity_weight(cat) for cat, _ in new_issues)
        resolved_weight = sum(_severity_weight(cat) for cat, _ in resolved_issues)

        if new_issues:
            narrate("Dr. Mira Kessler", f"REGRESSION DETECTED: {len(new_issues)} NEW issue(s) (weight {new_weight}) introduced by repair cycle:")
            for cat, sig in list(new_issues)[:5]:
                narrate("Dr. Mira Kessler", f"  REGRESSION [{cat}, weight {_severity_weight(cat)}]: {sig[:150]}")

        narrate(
            "System",
            f"Repair cycle for '{target}' complete: {fixed_count}/{len(working_set)} issue(s) verified fixed. "
            f"Resolved: {len(resolved_issues)} (weight {resolved_weight}), Regressions: {len(new_issues)} (weight {new_weight}). "
            f"BEFORE: {diagnostic_before.get('summary')} | AFTER: {diagnostic_after.get('summary')}",
        )

        # Phase 2.1: Commit or rollback based on weighted regression budget
        if new_weight > resolved_weight:
            narrate("System", f"Repair cycle NET NEGATIVE for '{target}': regression weight {new_weight} > resolved weight {resolved_weight}. Rolling back to pre-repair state.")
            if transaction.rollback():
                narrate("System", f"Successfully rolled back '{target}' to pre-repair snapshot.")
            else:
                narrate("System", f"WARNING: Failed to rollback '{target}' to pre-repair snapshot.")
            return False
        
        # Successful repair - commit the transaction
        if diagnostic_after.get("overall_health") == "HEALTHY":
            transaction.commit(label=f"{target}-healthy")
            narrate("System", f"Repair transaction committed for '{target}' - module is healthy.")
        
        return diagnostic_after.get("overall_health") == "HEALTHY"

    def _pre_process_structural_fixes(self, content: str, filename: str, error_text: str) -> str:
        """
        Apply deterministic structural fixes before LLM repair.
        Handles common issues that LLM struggles with:
        - Brace/parenthesis imbalances
        - Duplicate function declarations
        - Missing view imports
        - Interactive span without onClick
        - Navigation constructor shadow
        """
        if not filename.endswith('.tsx'):
            return content
        
        original = content
        error_lower = error_text.lower()
        
        # FIX 1: Excess closing braces
        if 'excess closing brace' in error_lower:
            # Use a proper brace-depth scanner that tracks string/template/comment state
            # Only remove braces that are provably orphaned (depth goes negative)
            lines = content.split('\n')
            depth = 0
            lines_to_remove = []

            for i, line in enumerate(lines):
                # Skip empty lines
                stripped = line.strip()
                if not stripped:
                    continue

                # Count braces in this line, ignoring those in strings/comments
                in_string = False
                in_template = False
                in_single_comment = False
                in_multi_comment = False
                string_char = None
                escape_next = False

                for j, char in enumerate(line):
                    if escape_next:
                        escape_next = False
                        continue

                    if char == '\\' and in_string:
                        escape_next = True
                        continue

                    # Handle comments
                    if not in_string and not in_template:
                        if not in_multi_comment and char == '/' and j + 1 < len(line):
                            if line[j+1] == '/':
                                break  # Rest of line is comment
                            elif line[j+1] == '*':
                                in_multi_comment = True
                                continue
                        elif in_multi_comment and char == '*' and j + 1 < len(line) and line[j+1] == '/':
                            in_multi_comment = False
                            continue

                    if in_multi_comment:
                        continue

                    # Handle strings
                    if not in_string and not in_template:
                        if char in ('"', "'", '`'):
                            if char == '`':
                                in_template = True
                            else:
                                in_string = True
                                string_char = char
                            continue
                    elif in_string and char == string_char:
                        in_string = False
                        string_char = None
                        continue
                    elif in_template and char == '`':
                        in_template = False
                        continue

                    if in_string or in_template or in_multi_comment:
                        continue

                    # Count braces
                    if char == '{':
                        depth += 1
                    elif char == '}':
                        depth -= 1
                        if depth < 0:
                            # This brace is orphaned
                            if stripped in ['};', '}', '});']:
                                lines_to_remove.append(i)
                            depth = 0  # Reset to avoid cascading errors

            # Remove orphaned braces (in reverse order to preserve line numbers)
            for i in reversed(lines_to_remove):
                lines.pop(i)

            if lines_to_remove:
                content = '\n'.join(lines)
        
        # FIX 2: Excess closing parentheses — REMOVED (H-16)
        # Global paren counting cannot localize imbalance and strips structurally
        # required parens from unrelated code. This fix is now handled by the
        # LLM-based repair path with proper line-level context.

        # FIX 3: Duplicate function declarations — REMOVED (BUG-20)
        # Naive brace counting corrupts nested functions. The DeterministicRepairEngine
        # already has a proper implementation that disables this when it detects the risk.
        # Keeping this naive version here creates inconsistent safety policy.
        # Duplicate function removal is now handled by the LLM-based repair path.
        
        # FIX 4: Navigation constructor shadow
        if 'navigation' in error_lower and 'constructor' in error_lower:
            # Replace <Navigation with <NavigationIcon
            content = re.sub(r'<Navigation\b', '<NavigationIcon', content)
            content = re.sub(r'</Navigation>', '</NavigationIcon>', content)
            # Add alias to import
            if 'NavigationIcon' in content and 'Navigation as NavigationIcon' not in content:
                content = re.sub(
                    r'import\s*\{([^}]*?)\bNavigation\b([^}]*?)\}\s*from\s*[\'"]lucide-react[\'"]',
                    r'import {\1Navigation as NavigationIcon\2} from "lucide-react"',
                    content
                )
        
        # FIX 5: VIEW_MANIFEST_ERROR - missing view imports
        if 'view_manifest_error' in error_lower and 'not imported' in error_lower:
            # Extract missing view names from error
            missing_views = re.findall(r'(\w+View)', error_text)
            for view_name in missing_views:
                # Check if already imported
                if f'import {view_name}' not in content:
                    # Add import at the top after other imports
                    import_line = f"import {view_name} from './{view_name}';\n"
                    # Find last import line
                    import_matches = list(re.finditer(r'^import\s+.*?;', content, re.MULTILINE))
                    if import_matches:
                        last_import = import_matches[-1]
                        insert_pos = last_import.end()
                        content = content[:insert_pos] + '\n' + import_line + content[insert_pos:]
        
        # FIX 6: UI_ERROR - span without onClick — REMOVED (H-15)
        # The regex only matched the opening tag, so replacing '</span>' with '</button>'
        # didn't work (produced mismatched tags). Also injected a no-op onClick which
        # violates the no-skeleton policy. This fix is now handled by the LLM repair path.
        
        return content

    async def _trigger_repair_routine(self, target: str, category: str, skip_render: bool = False, validation_failures: list = None) -> bool:
        """Automated repair routine. Runs render check first to get actual errors, then repairs with targeted LLM context, then verifies the fix."""
        if self._is_quarantined(target):
            narrate("System", f"Skipping repair for '{target}' — quarantined after {self._MAX_LIFETIME_REPAIR_ATTEMPTS} failed lifetime repair cycles. Call clear_quarantine() to re-enable, or wait for auto-expiry ({self._QUARANTINE_TTL_SECONDS // 3600}h).")
            return False

        now = time.time()
        attempts = self._repair_attempts.get(target, [0, 0])
        if attempts[1] >= 3 and (now - attempts[0]) < 300:
            narrate("System", f"Skipping repair for '{target}' — {attempts[1]} attempts in last 5 min (throttled).")
            return False
        if (now - attempts[0]) >= 300:
            attempts = [now, 0]
        attempts[0] = now
        attempts[1] += 1
        self._repair_attempts[target] = attempts

        narrate("System", f"Executing targeted repair for {category} '{target}' (skip_render={skip_render})...")

        # Track which module is being repaired (per-module, not global)
        self._modules_being_repaired.add(target)

        try:
            if category == "module":
                self._last_repair_env_error = False
                self._last_repair_non_attempt = False
                lifetime = self._repair_lifetime_attempts.get(target, 0) + 1
                self._repair_lifetime_attempts[target] = lifetime
                result = await self._run_sequential_repair_cycle(target, skip_render=skip_render, validation_failures=validation_failures)
                if result:
                    self._repair_lifetime_attempts.pop(target, None)
                elif self._last_repair_env_error:
                    # Pure tooling/environment failure, not a real failed repair attempt
                    # — do NOT count it toward lifetime quarantine (otherwise a broken
                    # Playwright install would eventually quarantine every module).
                    self._repair_lifetime_attempts[target] = lifetime - 1
                elif self._last_repair_non_attempt:
                    # BUG-16 FIX: No discrete issues extracted, no patch generated
                    # — do NOT count it toward lifetime quarantine.
                    self._repair_lifetime_attempts[target] = lifetime - 1
                elif lifetime >= self._MAX_LIFETIME_REPAIR_ATTEMPTS:
                    self._quarantined_modules.add(target)
                    self._quarantine_timestamps[target] = time.time()
                    narrate("System", f"QUARANTINE: '{target}' has failed {lifetime} repair cycles over its lifetime — auto-repair disabled for {self._QUARANTINE_TTL_SECONDS // 3600}h (or until clear_quarantine('{target}') is called manually) to stop burning LLM calls on an unfixable module.")
                return result

            elif category == "platform":
                narrate("System", f"ESCALATION: Platform-level failure in '{target}'. Triggering full sync...")
                run_discovery_and_registration()
                is_valid = validate_module(target) if target else True
                narrate("System", f"Platform sync status for '{target}': {'SUCCESS' if is_valid else 'FAILED'}")
                return is_valid

        except Exception as e:
            narrate("System", f"CRITICAL: Repair routine encountered error: {e}")
            return False
        finally:
            # Remove this module from the repair set
            self._modules_being_repaired.discard(target)

        return False

    async def run_diagnostic(self, module_name: str, skip_render: bool = False, validation_failures: list = None) -> dict:
        """
        Full diagnostic report for a module. Called by personas or API to understand what is broken.
        Returns: build errors, render check results, mock pattern scan, and a plain-English summary.

        If skip_render=True, render checks are deferred (used during startup before server is ready).
        If validation_failures is provided, they are included in the diagnostic report.
        """
        from tools.repair import MOCK_PATTERNS
        from core.toolset import RUN_BUILD_SCRIPT
        from core.gate_error import GateErrorCollector
        import re as _re

        module_dir = self.backend_dir / "modules" / module_name
        gate_errors = GateErrorCollector()
        
        report = {
            "module": module_name,
            "timestamp": time.time(),
            "build_errors": [],
            "python_errors": [],
            "render_errors": [],
            "functional_failures": [],
            "api_errors": {},
            "mock_files": [],
            "source_sizes": {},
            "overall_health": "UNKNOWN",
            "summary": "",
            "environment_error": False,
            "validation_errors": [],
            "comprehensive_errors": [],
            "endpoint_mismatches": [],
            "gate_errors": [],
        }

        # Include validation failures if provided (from ValidationEngine)
        if validation_failures:
            for failure in validation_failures:
                error_text = failure.get("error", "")
                if error_text:
                    report["validation_errors"].append(error_text)

        if not module_dir.exists():
            report["overall_health"] = "ERROR"
            report["summary"] = f"Module directory not found: {module_dir}"
            return report

        for f in ["index.tsx", "app.py", "module.json"]:
            fp = module_dir / f
            if fp.exists():
                report["source_sizes"][f] = fp.stat().st_size

        # TASK 6: Pre-flight must really run esbuild, not skip.
        # Run esbuild FIRST to capture build errors before any other checks.
        loop = asyncio.get_running_loop()
        try:
            build_out = await loop.run_in_executor(None, lambda: RUN_BUILD_SCRIPT(module_name=module_name))
            report["build_errors"] = _extract_esbuild_error_blocks(build_out)
            if not report["build_errors"] and ("esbuild FAILED" in build_out or "BUILD FAILED" in build_out):
                # No recognizable [ERROR]/[duplicate-object-key] marker found, but the
                # build pipeline reported failure (e.g. "Unexpected end of file" has no
                # marker) — fall back to the tail, where esbuild emits the real failure.
                report["build_errors"] = [build_out.strip()[-2000:]]
            report["build_errors"] = report["build_errors"][:20]
        except Exception as e:
            gate_errors.record("build_script", module_name, e, recoverable=False)
            report["build_errors"] = [f"Build script execution failed: {str(e)}"]
        
        # TASK 7: Stop proceeding past BLOCKING LLM CALL and app.py import issues.
        # Check for Python syntax errors in app.py FIRST - if app.py can't be imported,
        # there's no point in repairing frontend issues.
        _py_err = self._check_python_syntax(module_dir)
        if _py_err:
            report["python_errors"] = _py_err
            # If there's a Python syntax error, stop here - don't proceed with other checks
            report["overall_health"] = "BLOCKED"
            report["summary"] = f"BLOCKED: {len(report['python_errors'])} Python syntax error(s) in app.py. Cannot proceed with repair until app.py can be imported."
            return report
        
        # Check for BLOCKING LLM CALL issues in app.py
        _app_py_path = module_dir / "app.py"
        if _app_py_path.exists():
            try:
                _app_content = _app_py_path.read_text(encoding="utf-8", errors="ignore")
                # Look for blocking LLM calls in data routes (not AI button routes)
                # Blocking pattern: call_llm_async or call_llm in a data route (not /ai/ or /explain)
                import re as _re_app
                _blocking_llm_pattern = _re_app.compile(
                    r'@(?:router|app)\.(?:get|post|put|delete)\s*\(\s*["\']/(?!ai/|explain/)[^"\']*["\'][^)]*\)'
                    r'(?:(?!@(?:router|app)\.).)*?'
                    r'(?:call_llm_async|call_llm)\s*\(',
                    _re_app.DOTALL | _re_app.IGNORECASE
                )
                _blocking_matches = _blocking_llm_pattern.findall(_app_content)
                if _blocking_matches:
                    report["blocking_issues"] = [f"BLOCKING LLM CALL found in data route(s): {len(_blocking_matches)} instance(s). LLM calls should only be in AI button routes (/ai/* or /explain/*), not in data routes."]
                    report["overall_health"] = "BLOCKED"
                    report["summary"] = f"BLOCKED: {len(report['blocking_issues'])} blocking LLM call(s) in data route(s). Cannot proceed with repair until LLM calls are moved to AI button routes."
                    return report
            except Exception as _app_e:
                pass  # Non-fatal - continue with other checks

        # If skip_render is True (during startup), defer render checks until server is ready
        # BUT do NOT set environment_error=True - that would skip the entire repair cycle
        # The structural violations from the validation engine should still be repaired
        if skip_render:
            report["render_errors"] = []
            report["functional_failures"] = []
            report["api_errors"] = {"404": [], "500": [], "422": [], "hang": [], "empty": [], "slow": [], "auto_stub": [], "request_failed": {}}
            # Check if there are build errors - if so, mark as ERROR so repair runs
            if report["build_errors"]:
                report["overall_health"] = "ERROR"
                report["summary"] = f"Build errors detected: {len(report['build_errors'])}. Render checks deferred."
            else:
                # No build errors, but structural violations may exist from validation
                report["overall_health"] = "ERROR"  # Force repair cycle to run
                report["summary"] = "Render checks deferred until server is ready. Structural violations will be repaired."
            # Skip the render check call entirely
            render_result = {"deferred": False, "console_errors": [], "functional_failures": [], "api_404s": [], "api_500s": [], "api_422s": [], "api_pending": [], "api_empty": []}
        else:
            try:
                render_result = await self._run_render_check(module_name)
            except Exception as e:
                gate_errors.record("render_check", module_name, e, recoverable=True)
                render_result = {"error_summary": f"Render check failed: {str(e)}", "rendered": False}
        
        # If render check was deferred (server not ready), don't treat it as a failure
        if render_result.get("deferred"):
            report["environment_error"] = True
            report["render_errors"] = []
            report["functional_failures"] = []
            report["api_errors"] = {"404": [], "500": [], "422": [], "hang": [], "empty": [], "slow": [], "auto_stub": [], "request_failed": {}}
            report["overall_health"] = "DEFERRED"
            report["summary"] = "Render check deferred until server is ready. Will retry in monitoring loop."
            report["gate_errors"] = gate_errors.get_all()
            return report
        
        report["environment_error"] = render_result.get("environment_error", False)
        report["render_errors"] = render_result.get("console_errors", [])[:20]
        report["functional_failures"] = render_result.get("functional_failures", [])
        report["api_errors"] = {
            "404": render_result.get("api_404s", []),
            "500": render_result.get("api_500s", []),
            "422": render_result.get("api_422s", []),
            # NOTE: render_check.py stores hanging/never-completed routes under
            # "api_pending" (set at render_check.py's _pending block), not "api_hang" —
            # that key was never produced, so this always read [] and every downstream
            # consumer (the "hang" repair-todo branch, verification, and _score below)
            # was dead code against real hang detections.
            "hang": render_result.get("api_pending", []),
            "empty": render_result.get("api_empty", []),
            # BUG-11 FIX: Request-level failures (network errors, CORS blocks, connection resets)
            # that have no HTTP status code. Previously collected but never consumed.
            "request_failed": render_result.get("api_req_failed", {}),
            # BUG-12 FIX: Slow routes (>6s response time) and auto-stub routes (placeholder implementations)
            # were emitted by render_check.py but never mapped into the diagnostic report.
            "slow": render_result.get("api_slow", []),
            "auto_stub": render_result.get("api_auto_stub", []),
        }
        if render_result.get("error_summary"):
            report["render_errors"].insert(0, render_result["error_summary"])

        # STAGE 5 GATE: Probe ALL contract routes (not just the ones the UI happens to call)
        if not render_result.get("deferred") and not render_result.get("environment_error"):
            try:
                contract_probe_failures = await self._probe_all_contract_routes(module_name, module_dir)
                if contract_probe_failures:
                    report["contract_probe_failures"] = contract_probe_failures
                    for cpf in contract_probe_failures:
                        if "returned 404" in cpf:
                            report["api_errors"]["404"].append(cpf)
                        elif "returned 500" in cpf or "non-JSON" in cpf:
                            report["api_errors"]["500"].append(cpf)
                        elif "empty response" in cpf:
                            report["api_errors"]["empty"].append(cpf)
                        elif "missing schema field" in cpf:
                            report.setdefault("schema_violations", []).append(cpf)
            except Exception as _probe_e:
                pass

        SKIP_DIRS = {"node_modules", "venv", ".git", "__pycache__", "dist", "build"}
        for root, dirs, files in os.walk(module_dir):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for file in files:
                if file.endswith((".py", ".ts", ".tsx")):
                    fp = Path(root) / file
                    try:
                        content = fp.read_text(encoding="utf-8", errors="ignore")
                        for pat in MOCK_PATTERNS:
                            if _re.search(pat, content, _re.IGNORECASE):
                                report["mock_files"].append(file)
                                break
                    except Exception:
                        pass

        # Run comprehensive error detection (typos, missing chars, JSON validation)
        comprehensive_errors = self._detect_comprehensive_errors(module_dir)
        report["comprehensive_errors"] = comprehensive_errors
        
        # Detect endpoint mismatches
        endpoint_mismatches = self._detect_endpoint_mismatches(module_dir)
        report["endpoint_mismatches"] = endpoint_mismatches

        # Previously api_errors (404/500/422/hang/empty) were collected and shown in the
        # human-readable summary below, but NEVER counted toward total_issues — a module
        # whose every data route 500s/404s/hangs/returns-empty could still be reported
        # "HEALTHY" as long as the page itself rendered and compiled, hiding the exact
        # class of failure ("0.0 / no data everywhere") that is the most common symptom
        # users actually see. Count every api_errors entry across all status buckets.
        _api_error_count = sum(len(v) if isinstance(v, (list, str, dict)) else 0 for v in report["api_errors"].values())
        # When the render check itself failed to run (environment_error), the
        # "rendered=False" penalty and the error_summary-as-a-render-error entry
        # are tooling noise, not evidence the module's code is broken — counting
        # them here previously caused a healthy module to be scored "ISSUES" and
        # sent through a full LLM repair cycle to patch code that was never at
        # fault. Exclude the render-derived counts from total_issues in that case;
        # build/mock-file issues (independent of the render check) still count.
        _render_penalty = 0 if report["environment_error"] else (
            len(report["render_errors"]) + len(report["functional_failures"]) +
            _api_error_count + (0 if render_result.get("rendered") else 1)
        )
        
        # Count comprehensive errors (only severity="error" counts as critical)
        _comprehensive_error_count = sum(1 for e in comprehensive_errors if e.get("severity") == "error")
        
        # H-18: Count only missing_endpoint errors, not unused_endpoint warnings
        # (backend routes not called by frontend are legitimate — admin routes, AI button routes, etc.)
        _endpoint_mismatch_count = sum(1 for e in endpoint_mismatches if e.get('type') != 'unused_endpoint')
        
        total_issues = (
            len(report["build_errors"]) +
            len(report["python_errors"]) +
            len(report["mock_files"]) +
            len(report["validation_errors"]) +
            _comprehensive_error_count +
            _endpoint_mismatch_count +
            _render_penalty
        )
        if report["environment_error"]:
            report["overall_health"] = "ENVIRONMENT_ERROR"
        else:
            report["overall_health"] = "HEALTHY" if total_issues == 0 else f"ISSUES: {total_issues} problem(s)"

        parts = []
        if report["environment_error"]:
            parts.append(f"Render check could not run (environment/tooling issue, not a code defect): {render_result.get('error_summary', 'unknown')}")
        elif not render_result.get("rendered"):
            parts.append(f"Module fails to render: {render_result.get('error_summary', 'blank page')}")
        if report["python_errors"]:
            parts.append(f"{len(report['python_errors'])} Python syntax error(s): {report['python_errors'][0]}")
        if report["build_errors"]:
            parts.append(f"{len(report['build_errors'])} build error(s): {report['build_errors'][0]}")
        if report["render_errors"]:
            parts.append(f"{len(report['render_errors'])} browser error(s): {report['render_errors'][0]}")
        if report["functional_failures"]:
            parts.append(f"{len(report['functional_failures'])} functional failure(s): {report['functional_failures'][0]}")
        if report["mock_files"]:
            parts.append(f"Mock/placeholder code in: {', '.join(report['mock_files'])}")
        if report["api_errors"].get("404"):
            parts.append(f"{len(report['api_errors']['404'])} route(s) returning 404: {', '.join(report['api_errors']['404'][:5])}")
        if report["api_errors"].get("500"):
            parts.append(f"{len(report['api_errors']['500'])} route(s) returning 500: {', '.join(report['api_errors']['500'][:5])}")
        if report["api_errors"].get("422"):
            parts.append(f"{len(report['api_errors']['422'])} route(s) returning 422: {', '.join(report['api_errors']['422'][:5])}")
        if report["api_errors"].get("hang"):
            parts.append(f"{len(report['api_errors']['hang'])} route(s) hanging/timing out: {', '.join(report['api_errors']['hang'][:5])}")
        if report["api_errors"].get("empty"):
            parts.append(f"{len(report['api_errors']['empty'])} data route(s) return HTTP 200 with empty payloads: {', '.join(report['api_errors']['empty'][:5])}")
        if report["validation_errors"]:
            parts.append(f"{len(report['validation_errors'])} validation error(s): {report['validation_errors'][0]}")
        if gate_errors.has_errors():
            parts.append(f"Gate errors: {gate_errors.summary()}")
        report["summary"] = " | ".join(parts) if parts else "Module appears healthy."

        # Add gate errors to report for fail-loud policy
        report["gate_errors"] = gate_errors.get_all()

        narrate("Dr. Mira Kessler", f"Diagnostic for '{module_name}': {report['summary']}")
        return report

    async def run_ab_test(self, module_name: str, variant_tsx: str) -> dict:
        """
        A/B test a proposed index.tsx variant against the current version.
        Builds and render-checks both, keeps the winner.
        """
        from core.toolset import RUN_BUILD_SCRIPT
        import shutil

        module_dir = self.backend_dir / "modules" / module_name
        tsx_path = module_dir / "index.tsx"
        baseline_path = module_dir / "index.tsx.ab_baseline"

        if not tsx_path.exists():
            return {"error": f"index.tsx not found for '{module_name}'"}

        loop = asyncio.get_running_loop()

        def _score(r: dict) -> int:
            s = 10 if r.get("rendered") else 0
            s -= len(r.get("console_errors", []))
            s -= len(r.get("functional_failures", [])) * 2
            s -= len(r.get("api_500s", [])) * 3
            s -= len(r.get("api_pending", [])) * 5
            s -= len(r.get("api_422s", []))
            s -= len(r.get("api_404s", [])) * 3
            s -= len(r.get("api_empty", [])) * 2
            return s

        shutil.copy2(str(tsx_path), str(baseline_path))
        baseline_restored = False

        try:
            narrate("Dr. Mira Kessler", f"A/B TEST: Building and testing VARIANT for '{module_name}'...")
            tsx_path.write_text(variant_tsx, encoding="utf-8")
            await loop.run_in_executor(None, lambda: RUN_BUILD_SCRIPT(module_name=module_name))
            variant_result = await self._run_render_check(module_name)
            variant_score = _score(variant_result)

            narrate("Dr. Mira Kessler", f"A/B TEST: Restoring and testing BASELINE for '{module_name}'...")
            shutil.copy2(str(baseline_path), str(tsx_path))
            baseline_restored = True
            await loop.run_in_executor(None, lambda: RUN_BUILD_SCRIPT(module_name=module_name))
            baseline_result = await self._run_render_check(module_name)
            baseline_score = _score(baseline_result)

            winner = "variant" if variant_score > baseline_score else "baseline"
            if winner == "variant":
                tsx_path.write_text(variant_tsx, encoding="utf-8")
                await loop.run_in_executor(None, lambda: RUN_BUILD_SCRIPT(module_name=module_name))
        finally:
            if baseline_restored and baseline_path.exists():
                baseline_path.unlink(missing_ok=True)
            elif not baseline_restored and baseline_path.exists():
                shutil.copy2(str(baseline_path), str(tsx_path))
                baseline_path.unlink(missing_ok=True)

        narrate("Dr. Mira Kessler",
            f"A/B TEST RESULT for '{module_name}': {winner.upper()} WINS "
            f"(variant={variant_score}, baseline={baseline_score}). Kept {winner}.")

        return {
            "module": module_name,
            "winner": winner,
            "baseline_score": baseline_score,
            "variant_score": variant_score,
            "baseline_rendered": baseline_result.get("rendered"),
            "variant_rendered": variant_result.get("rendered"),
            "baseline_errors": baseline_result.get("console_errors", [])[:5],
            "variant_errors": variant_result.get("console_errors", [])[:5],
            "baseline_functional_failures": baseline_result.get("functional_failures", []),
            "variant_functional_failures": variant_result.get("functional_failures", []),
            "action": f"Kept {winner}.",
        }


repair_orchestrator = RepairOrchestrator()
