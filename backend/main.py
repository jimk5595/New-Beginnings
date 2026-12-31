import os
import re
import logging
import asyncio
from dotenv import load_dotenv

try:
    import psycopg2
    _PSYCOPG2_AVAILABLE = True
except ImportError:
    psycopg2 = None
    _PSYCOPG2_AVAILABLE = False

# --- LOAD ENVIRONMENT VARIABLES FIRST ---
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.routing import Mount
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, FileResponse
from contextlib import asynccontextmanager

# --- CORE IMPORTS ---
from api.router import api_router
from core.integration_engine import run_discovery_and_registration, get_registry
from persona_manager import persona_manager
from persona_logger import narrate
from core.system_status import system_monitor
from core.repair_orchestrator import repair_orchestrator
from providers.qwen_provider import QwenProvider

# --- INITIALIZE LOGGER ---
logger = logging.getLogger("SystemOrchestrator")
if not logger.handlers:
    logger.setLevel(logging.INFO)
    handler = logging.StreamHandler()
    formatter = logging.Formatter("[%(asctime)s] [CORE] %(levelname)s: %(message)s")
    handler.setFormatter(formatter)
    logger.addHandler(handler)

# --- SERVER LOG FILE (captures tool calls + core activity) ---
backend_dir = os.path.dirname(os.path.abspath(__file__))
_LOG_DIR = os.path.join(backend_dir, "logs")
os.makedirs(_LOG_DIR, exist_ok=True)
_server_log_handler = logging.FileHandler(
    os.path.join(_LOG_DIR, "server.log"), encoding="utf-8"
)
_server_log_handler.setFormatter(
    logging.Formatter("[%(asctime)s] [%(name)s] %(levelname)s: %(message)s")
)
logging.getLogger().addHandler(_server_log_handler)
logging.getLogger().setLevel(logging.INFO)

# --- GLOBAL STATE ---
MOUNTED_MODULES = set()

# --- SYSTEM HANDLERS ---
async def refresh_system():
    """Triggers a full system re-scan and mount update."""
    narrate("Integrity Monitor", "API Refresh triggered. Re-syncing all modules and personas...")
    persona_manager.load_personas()
    run_discovery_and_registration()
    load_modules_from_registry()
    return {"status": "success", "active_modules": list(MOUNTED_MODULES)}

def create_fresh_api_app():
    """Creates a new FastAPI instance and populates it with fresh routes."""
    api_app = FastAPI()
    
    # 1. Add Base API Routes (System routes like /eliza/task)
    api_app.include_router(api_router)
    api_app.add_api_route("/system/refresh", refresh_system)
    
    # 2. Add Module Routers from Registry
    registry = get_registry()
    MOUNTED_MODULES.clear()
    
    for name, info in registry.items():
        if info.get("status") == "active":
            metadata = info.get("metadata", {})
            router = metadata.get("router") or (
                metadata.get("app") is not None and hasattr(metadata.get("app"), "router")
                and metadata["app"].router
            )
            
            if router:
                narrate("Integrity Monitor", f"Automatically mounting router for module '{name}' at /api/{name}")
                try:
                    # ALL module routers MUST be attached to api_app using include_router
                    api_app.include_router(router, prefix=f"/{name}", tags=[name])
                    MOUNTED_MODULES.add(name)
                    system_monitor.update_mount(name, success=True, log=f"Mounted at /api/{name}")
                    logger.info(f"Successfully mounted /api/{name}")
                except Exception as e:
                    logger.error(f"Failed to mount module {name}: {e}")
                    system_monitor.update_mount(name, success=False, log=f"Mount Error: {str(e)}")
            else:
                logger.warning(f"Module {name} has no valid router object in metadata.")
                system_monitor.update_mount(name, success=False, log="Missing Router Object")
    
    return api_app

def load_modules_from_registry():
    """Rebuilds the entire application mounting structure on the parent app."""
    # 1. Create a fresh api_app instance
    new_api_app = create_fresh_api_app()
    
    # 2. Identify decorator routes to preserve
    decorator_routes = [r for r in app.router.routes if not isinstance(r, Mount)]
    
    # 3. Construct fresh route list in required order
    new_routes = []
    
    # REQUIREMENT: /api MUST be mounted FIRST
    new_routes.append(Mount("/api", app=new_api_app, name="api"))
    
    # REQUIREMENT: /static (if present) next
    static_built_path = os.path.join(backend_dir, "static")
    if os.path.exists(static_built_path):
        new_routes.append(Mount("/static", StaticFiles(directory=static_built_path), name="static"))
    
    # Add preserved decorator routes
    new_routes.extend(decorator_routes)
    
    # REQUIREMENT: Root "/" MUST be mounted LAST
    frontend_path = os.path.join(backend_dir, "static", "built", "frontend")
    if os.path.exists(frontend_path):
        new_routes.append(Mount("/", StaticFiles(directory=frontend_path, html=True), name="frontend_root"))
    else:
        fallback_frontend = os.path.join(backend_dir, "frontend")
        if os.path.exists(fallback_frontend):
            new_routes.append(Mount("/", StaticFiles(directory=fallback_frontend, html=True), name="frontend_fallback"))

    # Atomically apply new routes
    app.router.routes = new_routes
    app.middleware_stack = app.build_middleware_stack()
    
    narrate("Integrity Monitor", f"API Route Table updated. Active modules: {len(MOUNTED_MODULES)}")

# --- LIFESPAN ---
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Handles system startup and validation."""
    narrate("Integrity Monitor", "Server started. Verifying database connection...")
    
    # Unified Startup: Verify cloud Qwen connectivity
    try:
        from core.config import Config
        cfg = Config()
        narrate("Integrity Monitor", f"Unified Startup: Using cloud Qwen ({cfg.MODEL_QWEN_35B_A3B}).")
    except Exception as e:
        logger.error(f"Failed to initialize cloud Qwen: {e}")

    # Verify PostgreSQL Connection
    if not _PSYCOPG2_AVAILABLE:
        narrate("Integrity Monitor", "PostgreSQL Connection: SKIPPED — psycopg2 not installed")
        logger.warning("psycopg2 not available; skipping PostgreSQL connectivity check")
    else:
        try:
            from config import settings
            conn = psycopg2.connect(settings.DATABASE_URL)
            conn.close()
            narrate("Integrity Monitor", "PostgreSQL Connection: SUCCESS")
            logger.info("Successfully connected to PostgreSQL database")
        except Exception as e:
            narrate("Integrity Monitor", f"PostgreSQL Connection: FAILED - {str(e)}")
            logger.error(f"CRITICAL: Could not connect to PostgreSQL: {e}")

    narrate("Integrity Monitor", "Running live functional validation...")
    
    # Register the reload callback for Hot Reloading
    async def reload_callback():
        load_modules_from_registry()
    
    repair_orchestrator.on_refresh_callback = reload_callback

    # Install global asyncio exception handler to prevent unhandled background task
    # exceptions (e.g. from module API routes making long Gemini calls during render
    # checks) from propagating to the event loop and crashing the entire server.
    def _nb_async_exception_handler(loop, context):
        exc = context.get("exception")
        msg = context.get("message", "unhandled async exception")
        logger.error(f"[AsyncGuard] Caught unhandled background exception — server protected: {msg} | {exc}")
    try:
        asyncio.get_event_loop().set_exception_handler(_nb_async_exception_handler)
    except Exception:
        pass

    # Restore persistent daemons now that the event loop is running
    try:
        from core.orchestrator import unified_orchestrator
        await unified_orchestrator._restore_daemons()
    except Exception as e:
        logger.error(f"Failed to restore daemons during lifespan startup: {e}")

    # Start continuous runtime monitoring (Alex's role)
    await repair_orchestrator.start_continuous_monitoring()
    
    load_modules_from_registry()
    
    # Defer startup repair sequence until AFTER server is ready to accept connections
    # This runs in a background task so it doesn't block the server startup
    async def deferred_startup_repair():
        # Wait a moment for server to be fully ready
        await asyncio.sleep(2)
        try:
            await repair_orchestrator.run_startup_repair_sequence()
        except Exception as e:
            logger.error(f"Startup repair sequence failed: {e}")
    
    asyncio.create_task(deferred_startup_repair())
    
    yield
    # Shutdown: Cancel all background tasks
    narrate("System", "Shutting down... cancelling background tasks...")
    
    # 1. Stop all active builds (sets global flag for Qwen provider)
    try:
        from llm_router import stop_all_builds
        stop_all_builds()
    except Exception as e:
        logger.error(f"Error stopping builds: {e}")
    
    # 2. Stop monitoring loop
    await repair_orchestrator.stop_monitoring()
    
    # 3. Cancel all active orchestrator tasks (repairs, builds, daemons)
    try:
        from core.orchestrator import unified_orchestrator
        await unified_orchestrator.cancel_all_tasks()
    except Exception as e:
        logger.error(f"Error cancelling orchestrator tasks: {e}")
    
    # 4. Cancel any remaining background tasks
    try:
        tasks = [t for t in asyncio.all_tasks() if t is not asyncio.current_task()]
        if tasks:
            narrate("System", f"Cancelling {len(tasks)} remaining background tasks...")
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
    except Exception as e:
        logger.error(f"Error cancelling remaining tasks: {e}")
    
    narrate("System", "Shutdown complete.")

# --- PARENT APP INSTANCE ---
app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- DECORATOR ROUTES (PRESERVED ACROSS REFRESH) ---
@app.get("/chat.html")
async def get_chat():
    """Serves chat.html with no-cache headers so updates are always picked up."""
    path = os.path.join(backend_dir, "static", "built", "frontend", "chat.html")
    if not os.path.exists(path):
        path = os.path.join(backend_dir, "frontend", "chat.html")
    return FileResponse(path, headers={"Cache-Control": "no-store, no-cache, must-revalidate"})


@app.post("/api/build/replay-cache")
async def replay_build_cache(module_name: str, pipeline_hash: str = None):
    """
    Replay a module build from saved cache WITHOUT any LLM calls.
    Useful for testing pipeline fixes (items 1-4) without regenerating.
    
    Args:
        module_name: Name of the module to replay
        pipeline_hash: Optional pipeline hash to validate cache compatibility
    
    Returns:
        Build result with success/failure status
    """
    import json
    from pathlib import Path
    
    cache_path = Path(backend_dir) / "modules" / module_name / ".build_cache.json"
    
    if not cache_path.exists():
        return {
            "success": False,
            "error": f"No build cache found for module '{module_name}' at {cache_path}"
        }
    
    try:
        with open(cache_path, "r", encoding="utf-8") as f:
            cache_data = json.load(f)
        
        cached_files = cache_data.get("files", {})
        cached_hash = cache_data.get("pipeline_hash", "")
        
        # Validate pipeline hash if provided
        if pipeline_hash and cached_hash != pipeline_hash:
            return {
                "success": False,
                "error": f"Pipeline hash mismatch: cache has {cached_hash[:8]}..., requested {pipeline_hash[:8]}...",
                "cached_hash": cached_hash,
                "requested_hash": pipeline_hash
            }
        
        if not cached_files:
            return {
                "success": False,
                "error": "Cache is empty"
            }
        
        narrate("System", f"REPLAY: Loading {len(cached_files)} files from cache for module '{module_name}' (pipeline_hash={cached_hash[:8]}...) — NO LLM calls")
        
        # Import build_gate and process the cached blob
        from schemas.build_gate import build_gate
        
        # Convert cache to the format expected by process_build
        blob_json = json.dumps(cached_files)
        
        # Process through BuildGate (validation + write to disk)
        result = build_gate.process_build(module_name, blob_json, task_prompt=None)
        
        if result.get("success"):
            narrate("System", f"REPLAY SUCCESS: Module '{module_name}' written to disk from cache")
            return {
                "success": True,
                "message": f"Replayed {len(cached_files)} files from cache",
                "module_path": result.get("module_path"),
                "pipeline_hash": cached_hash,
                "files_replayed": list(cached_files.keys())
            }
        else:
            narrate("System", f"REPLAY FAILED: {result.get('error', 'Unknown error')}")
            return {
                "success": False,
                "error": result.get("error"),
                "details": result.get("details"),
                "pipeline_hash": cached_hash
            }
    
    except Exception as e:
        narrate("System", f"REPLAY ERROR: {e}")
        return {
            "success": False,
            "error": f"Replay failed: {str(e)}"
        }


@app.get("/", response_class=HTMLResponse)
@app.get("/index.html", response_class=HTMLResponse)
async def get_dashboard():
    """Serves the dashboard with dynamic module links."""
    template_path = os.path.join(backend_dir, "static", "built", "frontend", "index.html")
    if not os.path.exists(template_path):
        template_path = os.path.join(backend_dir, "frontend", "index.html")

    if not os.path.exists(template_path):
        return HTMLResponse("<h1>Dashboard Not Found</h1><p>Please run the build process.</p>")

    try:
        with open(template_path, "r", encoding="utf-8") as f:
            content = f.read()
    except Exception as e:
        return HTMLResponse(f"<h1>Error loading dashboard</h1><p>{str(e)}</p>")

    registry = get_registry()
    links_html = "<!-- MODULE_LINKS_START -->\n"
    tiles_html = "<!-- MODULE_TILES_START -->\n"

    for name, info in sorted(registry.items()):
        if info.get("status") == "active":
            display_name = info.get("name", name.replace("_", " ").title())
            ui_link = info.get("ui_link", "index.html")
            if not ui_link.startswith("http"):
                if ui_link.startswith("/"):
                    if not ui_link.startswith("/static/built"):
                        ui_link = f"/static/built{ui_link}"
                else:
                    ui_link = f"/static/built/modules/{name}/{ui_link}"

            links_html += f'                <li onclick="window.location.href=\'{ui_link}\'">{display_name}</li>\n'
            tiles_html += (
                f'                    <div class="card" onclick="window.location.href=\'{ui_link}\'" '
                f'style="cursor:pointer; border-left: 4px solid #00f2fe;">\n'
                f'                        <h3>{display_name}</h3>\n'
                f'                        <p>{(info.get("description", "Active module") or "Active module")[:100]}{"…" if len(info.get("description", "")) > 100 else ""}</p>\n'
                f'                    </div>\n'
            )

    links_html += "                <!-- MODULE_LINKS_END -->"
    tiles_html += "                    <!-- MODULE_TILES_END -->"

    content = re.sub(r"<!-- MODULE_LINKS_START -->.*?<!-- MODULE_LINKS_END -->", links_html, content, flags=re.DOTALL)
    content = re.sub(r"<!-- MODULE_TILES_START -->.*?<!-- MODULE_TILES_END -->", tiles_html, content, flags=re.DOTALL)
    return content

# --- INITIAL DISCOVERY (Pre-server start) ---
persona_manager.load_personas()
run_discovery_and_registration()
load_modules_from_registry()

# --- START SERVER ---
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="info")
