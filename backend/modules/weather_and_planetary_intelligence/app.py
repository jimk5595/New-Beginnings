import os
import httpx
import asyncio
import importlib
import sys
from pathlib import Path
from datetime import datetime
from fastapi import APIRouter
from core.llm_client import call_llm_async

async def _safe_call_llm(*args, **kwargs):
    try:
        return await asyncio.wait_for(call_llm_async(*args, **kwargs), timeout=float(os.getenv("LLM_ROUTE_TIMEOUT", "30")))
    except Exception:
        return {'text': ''}

def register():
    router = APIRouter()
    
    # AUTO-REGISTRATION: Dynamically discover and import all *_routes.py files
    module_dir = Path(__file__).parent
    for route_file in module_dir.glob("*_routes.py"):
        module_name = route_file.stem  # e.g., "weather_routes"
        try:
            # Import the router from this file
            spec = importlib.util.spec_from_file_location(module_name, route_file)
            if spec and spec.loader:
                module = importlib.util.module_from_spec(spec)
                sys.modules[module_name] = module
                spec.loader.exec_module(module)
                if hasattr(module, 'router'):
                    router.include_router(module.router)
        except Exception as e:
            print(f"Warning: Failed to load route file {route_file}: {e}")
    
    return router
