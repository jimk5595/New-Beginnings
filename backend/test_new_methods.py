import asyncio
from pathlib import Path
from core.repair_orchestrator import RepairOrchestrator

ro = RepairOrchestrator()

modules_dir = ro.backend_dir / "modules"
test_modules = [d.name for d in modules_dir.iterdir() if d.is_dir() and (d / "module.json").exists()][:3]

for mod_name in test_modules:
    mod_dir = modules_dir / mod_name
    print(f"\n=== Module: {mod_name} ===")
    
    endpoints = ro._extract_endpoint_map(mod_dir)
    print(f"  Backend endpoints: {len(endpoints)}")
    for path, info in list(endpoints.items())[:5]:
        print(f"    {info['method']} {path} -> {info['file']}:{info['line']}")
    
    comp_errors = ro._detect_comprehensive_errors(mod_dir)
    print(f"  Comprehensive errors: {len(comp_errors)}")
    for err in comp_errors[:3]:
        print(f"    [{err['severity']}] {err['file']}:{err['line']} - {err['message'][:80]}")
    
    mismatches = ro._detect_endpoint_mismatches(mod_dir)
    print(f"  Endpoint mismatches: {len(mismatches)}")
    for m in mismatches[:3]:
        print(f"    [{m['severity']}] {m['file']}:{m['line']} - {m['message'][:80]}")
