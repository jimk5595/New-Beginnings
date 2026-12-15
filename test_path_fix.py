"""Test script to prove the Path import fix works."""
import sys
import tempfile
import shutil
from pathlib import Path

# Create a test app.py with Path(__file__) usage
test_app_content = '''import os
from fastapi import APIRouter, Path

router = APIRouter()

@router.get("/test")
async def test_endpoint():
    return {"status": "ok"}

def register():
    module_dir = Path(__file__).parent
    return router
'''

# Write to temp directory
temp_dir = tempfile.mkdtemp()
test_app_path = Path(temp_dir) / "app.py"
test_app_path.write_text(test_app_content, encoding="utf-8")

print("=" * 60)
print("BEFORE POST-ASSEMBLY:")
print("=" * 60)
print(test_app_content)
print()

# Simulate the post-assembly code
_pa_app = test_app_content
_pa_changed = False

# Check if Path( is used but pathlib.Path is not imported
if 'Path(' in _pa_app and 'from pathlib import Path' not in _pa_app:
    # Add pathlib.Path import
    if 'from pathlib import' in _pa_app:
        # Add Path to existing pathlib import
        import re
        _pa_app = re.sub(
            r'^from pathlib import ([^\n]+)$',
            lambda m: f"from pathlib import Path, {m.group(1)}" if 'Path' not in m.group(1) else m.group(0),
            _pa_app,
            flags=re.MULTILINE
        )
    else:
        # Add new pathlib.Path import
        _pa_app = "from pathlib import Path\n" + _pa_app
    _pa_changed = True
    print("POST-ASSEMBLY: Ensured pathlib.Path is imported.")

# Remove Path from fastapi import if present
import re
if re.search(r'^from fastapi import [^\n]*\bPath\b', _pa_app, re.MULTILINE):
    _pa_app = re.sub(
        r'from fastapi import ([^\n]+)',
        lambda m: 'from fastapi import ' + ', '.join(s.strip() for s in m.group(1).split(',') if s.strip() != 'Path'),
        _pa_app,
        flags=re.MULTILINE
    )
    # Clean up empty imports
    _pa_app = re.sub(r'from fastapi import ,\s*', 'from fastapi import ', _pa_app)
    _pa_app = re.sub(r'from fastapi import\s*$', '', _pa_app, flags=re.MULTILINE)
    _pa_changed = True
    print("POST-ASSEMBLY: Removed Path from fastapi import.")

print()
print("=" * 60)
print("AFTER POST-ASSEMBLY:")
print("=" * 60)
print(_pa_app)
print()

# Write the fixed version
test_app_path.write_text(_pa_app, encoding="utf-8")

# Try to import and call register()
try:
    sys.path.insert(0, temp_dir)
    import app as test_app_module
    router = test_app_module.register()
    print("=" * 60)
    print("SUCCESS: register() called successfully")
    print("=" * 60)
    print(f"Router type: {type(router)}")
    print(f"Routes count: {len(router.routes)}")
    for route in router.routes:
        print(f"  - {route.path}")
except Exception as e:
    print("=" * 60)
    print(f"FAILED: {e}")
    print("=" * 60)
    import traceback
    traceback.print_exc()

# Cleanup
shutil.rmtree(temp_dir)
