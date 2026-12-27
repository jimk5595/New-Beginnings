import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from schemas.build_gate import build_gate

module_name = "weather_and_planetary_intelligence"
cache_path = Path(__file__).parent / "modules" / module_name / ".build_cache.json"

print(f"Cache path: {cache_path}")
print(f"Cache exists: {cache_path.exists()}")

if not cache_path.exists():
    print("ERROR: Cache not found")
    sys.exit(1)

with open(cache_path, "r", encoding="utf-8") as f:
    cache_data = json.load(f)

cached_files = cache_data.get("files", {})
cached_hash = cache_data.get("pipeline_hash", "")

print(f"Pipeline hash: {cached_hash}")
print(f"Files in cache: {len(cached_files)}")
print(f"Total size: {sum(len(v) for v in cached_files.values())} chars")

# Test replay through build_gate
print("\n" + "="*60)
print("REPLAYING FROM CACHE (NO LLM CALLS)")
print("="*60 + "\n")

blob_json = json.dumps(cached_files)
result = build_gate.process_build(module_name, blob_json, task_prompt=None)

print(f"\nResult: {result}")

if result.get("success"):
    print("\nSUCCESS: Module written to disk from cache")
    print(f"Module path: {result.get('module_path')}")
else:
    print(f"\nFAILED: {result.get('error')}")
    if result.get('details'):
        print(f"Details: {result.get('details')}")
