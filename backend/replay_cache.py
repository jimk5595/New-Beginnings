import json
import os
import re
import sys
import subprocess
import shutil
from pathlib import Path

MODULE_DIR = Path(__file__).parent / "modules" / "weather_and_planetary_intelligence"
FRONTEND_DIR = Path(__file__).parent / "frontend"
CACHE_FILE = MODULE_DIR / ".build_cache.json"
NODE_MODULES = FRONTEND_DIR / "node_modules"

class RuntimeSimulator:
    """Validates that a module has route handlers defined in app.py or routers/*.py."""

    def __init__(self, module_path):
        self.module_path = Path(module_path)

    def validate(self):
        """Scan app.py and routers/*.py for @router decorators. Returns list of errors."""
        errors = []
        route_count = 0

        # Count routes in app.py
        app_py = self.module_path / "app.py"
        if app_py.exists():
            content = app_py.read_text(encoding="utf-8")
            route_count += len(re.findall(r'@router\.\w+\(', content))

        # Scan routers/*.py files for @router decorators (matching EndpointDiscoverer's pattern)
        routers_dir = self.module_path / "routers"
        if routers_dir.is_dir():
            for py_file in routers_dir.glob("*.py"):
                content = py_file.read_text(encoding="utf-8")
                route_count += len(re.findall(r'@router\.\w+\(', content))

        if route_count == 0:
            errors.append("No route handlers defined in app.py or routers/*.py")

        return errors

def step(name):
    print(f"\n{'='*60}")
    print(f"  STEP: {name}")
    print(f"{'='*60}")

def main():
    # ── STEP 1: Read cache ──────────────────────────────────────────
    step("READ CACHE")
    if not CACHE_FILE.exists():
        print(f"ERROR: Cache file not found at {CACHE_FILE}")
        sys.exit(1)

    with open(CACHE_FILE, "r", encoding="utf-8") as f:
        cache = json.load(f)

    files = cache.get("files", {})
    pipeline_hash = cache.get("pipeline_hash", "unknown")
    print(f"Cache contains {len(files)} files, pipeline_hash={pipeline_hash[:8]}...")

    # Show file tree
    tsx_files = []
    py_files = []
    other_files = []
    for k in sorted(files.keys()):
        v = files[k]
        size = len(v.encode("utf-8")) if isinstance(v, str) else 0
        if k.endswith(".tsx") or k.endswith(".ts"):
            tsx_files.append((k, size))
        elif k.endswith(".py"):
            py_files.append((k, size))
        else:
            other_files.append((k, size))

    print(f"\n  TSX/TS files ({len(tsx_files)}):")
    for k, s in tsx_files:
        print(f"    {k} ({s} bytes)")
    print(f"\n  Python files ({len(py_files)}):")
    for k, s in py_files:
        print(f"    {k} ({s} bytes)")
    print(f"\n  Other files ({len(other_files)}):")
    for k, s in other_files:
        print(f"    {k} ({s} bytes)")

    # ── STEP 2: Write ALL files to disk ─────────────────────────────
    step("WRITE FILES TO DISK")
    module_dir = MODULE_DIR
    written = 0
    for filename, content in files.items():
        if not isinstance(content, str):
            print(f"  SKIP (not string): {filename}")
            continue
        filepath = module_dir / filename
        filepath.parent.mkdir(parents=True, exist_ok=True)
        filepath.write_text(content, encoding="utf-8")
        size = len(content.encode("utf-8"))
        print(f"  Written: {filename} ({size} bytes)")
        written += 1
    print(f"\n  Wrote {written} files to {module_dir}")

    # ── STEP 3: Show file tree esbuild will see ─────────────────────
    step("FILE TREE FOR ESBUILD")
    for root, dirs, fnames in os.walk(module_dir):
        dirs[:] = [d for d in dirs if d not in ("__pycache__", ".git", "node_modules", "routers")]
        level = root.replace(str(module_dir), "").count(os.sep)
        indent = "  " * level
        print(f"{indent}{os.path.basename(root)}/")
        subindent = "  " * (level + 1)
        for fname in sorted(fnames):
            fpath = Path(root) / fname
            rel = fpath.relative_to(module_dir)
            if str(rel).startswith(("routers", "__pycache__", ".build_cache")):
                continue
            size = fpath.stat().st_size
            print(f"{subindent}{fname} ({size} bytes)")

    # ── STEP 4: Run esbuild --bundle=false on each TSX ──────────────
    step("ESBUILD --bundle=false (per-file syntax check)")
    esbuild_bin = NODE_MODULES / ".bin" / "esbuild.cmd"
    if not esbuild_bin.exists():
        esbuild_bin = NODE_MODULES / ".bin" / "esbuild"
    if not esbuild_bin.exists():
        print("  ERROR: esbuild not found. Run: cd backend/frontend && npm install")
        sys.exit(1)

    build_env = os.environ.copy()
    build_env["NODE_PATH"] = str(NODE_MODULES)

    tsx_errors = []
    tsx_ok = 0
    for k, _ in tsx_files:
        fpath = module_dir / k
        if not fpath.exists():
            print(f"  MISSING: {k}")
            tsx_errors.append((k, "file not found on disk"))
            continue
        try:
            result = subprocess.run(
                [str(esbuild_bin), "--bundle=false", str(fpath)],
                capture_output=True, text=True, timeout=15,
                env=build_env
            )
            if result.returncode == 0:
                tsx_ok += 1
            else:
                stderr = (result.stderr or "")[:300]
                print(f"  FAIL: {k} -> {stderr[:200]}")
                tsx_errors.append((k, stderr[:200]))
        except subprocess.TimeoutExpired:
            tsx_errors.append((k, "timeout"))
        except Exception as e:
            tsx_errors.append((k, str(e)))

    print(f"\n  Result: {tsx_ok} OK, {len(tsx_errors)} FAILED")
    for k, err in tsx_errors:
        print(f"    FAIL: {k}: {err[:150]}")

    # ── STEP 5: Run esbuild --bundle on index.tsx ───────────────────
    step("ESBUILD --bundle (full bundle test)")
    index_tsx = module_dir / "index.tsx"
    if not index_tsx.exists():
        print("  ERROR: index.tsx not found")
        sys.exit(1)

    with open(str(index_tsx), "r", encoding="utf-8") as f:
        index_content = f.read()

    # Create temp dir for bundle test
    import tempfile
    with tempfile.TemporaryDirectory() as tmpdir:
        # Copy ALL files from module to temp
        for root, dirs, fnames in os.walk(module_dir):
            dirs[:] = [d for d in dirs if d not in ("__pycache__", ".git", "node_modules")]
            for fname in fnames:
                src = Path(root) / fname
                rel = src.relative_to(module_dir)
                dst = Path(tmpdir) / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(str(src), str(dst))

        # Rename index.tsx to preflight.tsx
        preflight = Path(tmpdir) / "preflight.tsx"
        idx = Path(tmpdir) / "index.tsx"
        if idx.exists():
            idx.rename(preflight)

        outfile = Path(tmpdir) / "output.js"
        cmd = [
            str(esbuild_bin),
            "preflight.tsx",
            "--bundle",
            "--platform=browser",
            "--jsx=automatic",
            f"--outfile={outfile}",
        ]

        print(f"  Command: {' '.join(cmd)}")
        print(f"  CWD: {tmpdir}")
        print(f"  NODE_PATH: {NODE_MODULES}")

        try:
            result = subprocess.run(
                cmd,
                cwd=tmpdir,
                env=build_env,
                capture_output=True, text=True, timeout=30
            )
            print(f"  Exit code: {result.returncode}")
            if result.stdout:
                print(f"  STDOUT: {result.stdout[:500]}")
            if result.stderr:
                print(f"  STDERR: {result.stderr[:500]}")

            if result.returncode == 0:
                if outfile.exists():
                    size = outfile.stat().st_size
                    print(f"\n  SUCCESS: output.js = {size} bytes")
                else:
                    print(f"\n  WARNING: exit code 0 but output.js missing!")
            else:
                print(f"\n  FAILED: esbuild returned exit code {result.returncode}")
                # Parse errors
                errors = [l for l in (result.stderr or "").split("\n") if l.strip() and "error" in l.lower()]
                for e in errors[:10]:
                    print(f"    {e[:200]}")
        except subprocess.TimeoutExpired:
            print("  TIMEOUT: esbuild took >30s")
        except Exception as e:
            print(f"  ERROR: {e}")

    # ── STEP 6: Check if module can be mounted ──────────────────────
    step("MOUNT CHECK")
    app_py = module_dir / "app.py"
    if not app_py.exists():
        print("  ERROR: app.py not found")
        sys.exit(1)

    # Try to import app.py
    sys.path.insert(0, str(Path(__file__).parent))
    try:
        import importlib.util
        spec = importlib.util.spec_from_file_location("weather_app", str(app_py))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        print(f"  app.py imported successfully")
        has_register = hasattr(mod, "register")
        print(f"  register() function: {'YES' if has_register else 'NO'}")
        if has_register:
            print("  MOUNT: app.py is valid and has register() function")
        else:
            print("  WARNING: app.py has no register() function")
    except Exception as e:
        print(f"  IMPORT FAILED: {e}")
        import traceback
        traceback.print_exc()

    # ── STEP 7: Render check ────────────────────────────────────────
    step("RENDER CHECK")
    # Check if index.tsx has valid React component
    if index_tsx.exists():
        content = index_tsx.read_text(encoding="utf-8")
        has_default_export = "export default" in content
        has_react_import = "import" in content and "React" in content
        has_jsx = "<" in content and "/>" in content or "</" in content
        print(f"  index.tsx exists: YES")
        print(f"  Has default export: {'YES' if has_default_export else 'NO'}")
        print(f"  Has React import: {'YES' if has_react_import else 'NO'}")
        print(f"  Has JSX content: {'YES' if has_jsx else 'NO'}")
        print(f"  File size: {len(content)} chars")
    else:
        print("  index.tsx exists: NO")

    print(f"\n{'='*60}")
    print("  REPLAY COMPLETE")
    print(f"{'='*60}")

if __name__ == "__main__":
    main()
