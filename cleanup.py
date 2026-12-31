import os
import glob

# Bug #4 fix: scan routers/*.py for route handlers (matching EndpointDiscoverer pattern)
routers_dir = os.path.join("backend", "core", "validation", "routers")
route_files = glob.glob(os.path.join(routers_dir, "*.py"))

scripts = [
    r'c:\dev\NewBeginnings\check_models.py',
    r'c:\dev\NewBeginnings\delete_old_qwen.py'
]

for script in scripts:
    if os.path.exists(script):
        os.remove(script)
        print(f"Deleted: {script}")
    else:
        print(f"Not found: {script}")
