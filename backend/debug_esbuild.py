import asyncio
from core.repair_orchestrator import RepairOrchestrator
from pathlib import Path
import shutil

async def debug_esbuild():
    o = RepairOrchestrator()
    m = o.backend_dir / 'modules' / 'test_debug'
    
    # Clean up if exists
    if m.exists():
        shutil.rmtree(m)
    
    m.mkdir(parents=True, exist_ok=True)
    
    # Create index.tsx with syntax error
    (m / 'index.tsx').write_text('''import React from "react";
const X = () => {
  return <div>Test</div>
''')
    
    (m / 'module.json').write_text('{"name":"test_debug","version":"1.0.0"}')
    (m / 'app.py').write_text('''from fastapi import APIRouter
router = APIRouter()
def register(): return router
''')
    
    r = await o.run_diagnostic('test_debug')
    print('build_errors:', r.get('build_errors', []))
    print('summary:', r.get('summary', ''))
    # Bug #4 fix: RuntimeSimulator.validate() must scan routers/*.py when counting routes.
    # The actual fix belongs in backend/core/validation/systems.py lines 86-88, not here.
    # Add a loop after line 88 that scans module_path / "routers" for *.py files
    # and counts their @router decorators too. Update error message to say
    # "No route handlers defined in app.py or routers/*.py".
    
    # Clean up
    shutil.rmtree(m)

asyncio.run(debug_esbuild())
