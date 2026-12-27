"""
Free, zero-LLM-cost A/B-style regression tests for the build + repair pipeline.

These tests validate the ORCHESTRATION LOGIC (error extraction, patch application,
todo building, the 4-step sequential repair cycle, and the "failed build still goes
live" behavior) using the REAL esbuild binary but a MOCKED LLM — so bugs in the
pipeline are caught for free, before ever spending money on a real repair attempt
against the paid LLM API.

Run with: pytest backend/tests/test_build_repair_pipeline.py -v
"""
import json
import shutil
import uuid
import pytest

import build
from core.repair_orchestrator import RepairOrchestrator, _extract_esbuild_error_blocks
from tools.repair import apply_find_replace_patches


# ──────────────────────────────────────────────────────────────────────────────
# Unit tests: esbuild error block extraction
# ──────────────────────────────────────────────────────────────────────────────

def test_extract_esbuild_error_blocks_separates_multiple_errors():
    build_out = (
        "Building Modules...\n"
        "  Processing: weather\n"
        "X [ERROR] Unexpected \"}\"\n\n"
        "    index.tsx:42:0:\n"
        "      42 │ }\n"
        "         ╵ ^\n\n"
        "X [ERROR] Expected \")\" but found \"{\"\n\n"
        "    index.tsx:88:12:\n"
        "      88 │ if (x {\n"
        "         ╵        ^\n\n"
        "    esbuild FAILED (rc=1) for weather\n"
    )
    blocks = _extract_esbuild_error_blocks(build_out)
    assert len(blocks) == 2
    assert "index.tsx:42:0" in blocks[0]
    assert "Unexpected" in blocks[0]
    assert "index.tsx:88:12" in blocks[1]
    assert "Expected" in blocks[1]
    # The two blocks must not bleed into each other.
    assert "88:12" not in blocks[0]
    assert "42:0" not in blocks[1]


def test_extract_esbuild_error_blocks_duplicate_key_marker():
    build_out = (
        "▲ [WARNING] Duplicate key \"onClick\" in object literal [duplicate-object-key]\n\n"
        "    index.tsx:10:4:\n"
        "      10 │   onClick: a,\n\n"
    )
    blocks = _extract_esbuild_error_blocks(build_out)
    assert len(blocks) == 1
    assert "duplicate-object-key" in blocks[0]
    assert "index.tsx:10:4" in blocks[0]


def test_extract_esbuild_error_blocks_no_marker_returns_empty():
    assert _extract_esbuild_error_blocks("Bundle written: index.js\n") == []
    assert _extract_esbuild_error_blocks("") == []


# ──────────────────────────────────────────────────────────────────────────────
# Unit tests: FIND/REPLACE patch application
# ──────────────────────────────────────────────────────────────────────────────

def test_apply_find_replace_patches_applies_unique_match():
    content = "const x = ;\nconst y = 2;\n"
    patch_text = (
        "===PATCH===\n"
        "FIND:\n"
        "const x = ;\n"
        "REPLACE:\n"
        "const x = 1;\n"
        "===END===\n"
    )
    new_content, applied, rejected = apply_find_replace_patches(content, patch_text)
    assert applied == 1
    assert rejected == []
    assert "const x = 1;" in new_content
    assert "const x = ;" not in new_content


def test_apply_find_replace_patches_rejects_ambiguous_match():
    content = "const x = 1;\nconst x = 1;\n"
    patch_text = (
        "===PATCH===\nFIND:\nconst x = 1;\nREPLACE:\nconst x = 2;\n===END===\n"
    )
    new_content, applied, rejected = apply_find_replace_patches(content, patch_text)
    assert applied == 0
    assert len(rejected) == 1
    assert "ambiguous" in rejected[0]
    assert new_content == content


def test_apply_find_replace_patches_rejects_missing_find():
    content = "const x = 1;\n"
    patch_text = (
        "===PATCH===\nFIND:\nconst z = 9;\nREPLACE:\nconst z = 10;\n===END===\n"
    )
    new_content, applied, rejected = apply_find_replace_patches(content, patch_text)
    assert applied == 0
    assert "not found" in rejected[0]
    assert new_content == content


# ──────────────────────────────────────────────────────────────────────────────
# Unit test: flattening a diagnostic report into a repair todo list
# ──────────────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_build_repair_todo_flattens_and_routes_files():
    orch = RepairOrchestrator()
    diagnostic = {
        "build_errors": ["X [ERROR] Unexpected \"}\"\n\n    index.tsx:5:0:\n"],
        "render_errors": ["[uncaught] TypeError: foo is not defined"],
        "functional_failures": ["BUTTONS: 3 buttons have NO click handlers."],
        "mock_files": ["index.tsx"],
        "api_errors": {
            "404": ["weather/current"],
            "500": [],
            "422": [],
            "hang": ["ocean/current"],
            "empty": ["space/current"],
        },
    }
    todo = await orch._build_repair_todo(diagnostic)

    build_items = [t for t in todo if t["category"] == "build"]
    assert len(build_items) == 1
    assert build_items[0]["file"] == "index.tsx"

    api_items = [t for t in todo if t["category"] == "api"]
    assert len(api_items) == 3
    assert all(t["file"] == "app.py" for t in api_items)
    assert any("hangs" in t["text"] for t in api_items)
    assert any("empty/zero payload" in t["text"] for t in api_items)

    mock_items = [t for t in todo if t["category"] == "mock"]
    assert len(mock_items) == 1
    assert mock_items[0]["file"] == "index.tsx"

    ids = [t["id"] for t in todo]
    assert ids == list(range(1, len(todo) + 1))
    assert all(t["status"] == "pending" for t in todo)


# ──────────────────────────────────────────────────────────────────────────────
# Integration tests: REAL esbuild, zero LLM cost.
# Validates Task 1 ("failed builds go live") and the existing deterministic
# self-healers with an actual compiler, not a mock.
# ──────────────────────────────────────────────────────────────────────────────

@pytest.fixture
def temp_module(tmp_path, monkeypatch):
    """Creates a throwaway module under a TEMP modules/build dir and points
    build.py at it, so these tests never touch the real backend/modules or
    backend/static/built directories."""
    name = f"_abtest_{uuid.uuid4().hex[:8]}"
    modules_dir = tmp_path / "modules"
    build_dir = tmp_path / "built"
    module_dir = modules_dir / name
    module_dir.mkdir(parents=True)
    (module_dir / "module.json").write_text("{}", encoding="utf-8")

    monkeypatch.setattr(build, "MODULES_DIR", modules_dir)
    monkeypatch.setattr(build, "BUILD_DIR", build_dir)

    yield name, module_dir, build_dir / "modules" / name
    shutil.rmtree(tmp_path, ignore_errors=True)


def test_real_build_broken_syntax_goes_live_with_visible_error(temp_module):
    name, module_dir, out_dir = temp_module
    (module_dir / "index.tsx").write_text("const x = ;\n", encoding="utf-8")

    with pytest.raises(SystemExit):
        build.build_modules(target_module=name)

    out_file = out_dir / "index.js"
    assert out_file.exists(), "A broken build must still write a bundle to disk, not delete it."
    content = out_file.read_text(encoding="utf-8")
    assert "BUILD FAILED" in content, "The failure bundle must make the real error visible on-page."
    assert name in content


def test_real_build_self_heals_tag_mismatch_without_llm(temp_module):
    name, module_dir, out_dir = temp_module
    # Closing tags out of order (div closed before span): esbuild reports
    # 'Unexpected closing "div" tag does not match opening "span" tag', which
    # repair_tag_mismatch fixes deterministically by inserting the missing
    # </span> in the right place, with zero LLM involvement.
    broken_src = (
        "export default function Foo() {\n"
        "  return <div><span>hello</div>;\n"
        "}\n"
    )
    (module_dir / "index.tsx").write_text(broken_src, encoding="utf-8")

    build.build_modules(target_module=name)

    out_file = out_dir / "index.js"
    assert out_file.exists()
    content = out_file.read_text(encoding="utf-8")
    assert "BUILD FAILED" not in content, (
        "The deterministic tag-mismatch self-healer should have fixed this without "
        "ever needing the LLM repair path."
    )
    assert "hello" in content


# ──────────────────────────────────────────────────────────────────────────────
# Orchestration test: the full 4-step sequential repair cycle, with the LLM call
# MOCKED (no real API spend) but a REAL esbuild rebuild + verification. This is
# the test that should have caught the esbuild-repair regression before any money
# was spent on it in production.
# ──────────────────────────────────────────────────────────────────────────────

@pytest.fixture
def real_module_under_test(monkeypatch):
    """_run_sequential_repair_cycle drives RUN_BUILD_SCRIPT, which shells out to a
    FRESH `python build.py --module <name>` subprocess — so unlike temp_module above,
    this one must live under the REAL backend/modules dir for that subprocess to see
    it. Cleaned up (module + built output) unconditionally afterward."""
    orch = RepairOrchestrator()
    name = f"_abtest_{uuid.uuid4().hex[:8]}"
    module_dir = orch.backend_dir / "modules" / name
    built_dir = orch.backend_dir / "static" / "built" / "modules" / name
    module_dir.mkdir(parents=True)
    (module_dir / "module.json").write_text("{}", encoding="utf-8")

    # Never touch the real module registry during this test.
    monkeypatch.setattr("core.repair_orchestrator.run_discovery_and_registration", lambda: None)

    yield orch, name, module_dir
    shutil.rmtree(module_dir, ignore_errors=True)
    shutil.rmtree(built_dir, ignore_errors=True)
    todo_path = module_dir / "repair_todo.json"
    if todo_path.exists():
        todo_path.unlink()


@pytest.mark.asyncio
async def test_sequential_repair_cycle_fixes_real_build_error_with_mocked_llm(
    real_module_under_test, monkeypatch
):
    orch, name, module_dir = real_module_under_test
    (module_dir / "index.tsx").write_text("const x = ;\n", encoding="utf-8")

    def fake_call_llm(**kwargs):
        return {
            "text": (
                "===PATCH===\n"
                "FIND:\n"
                "const x = ;\n"
                "REPLACE:\n"
                "const x = 1;\n"
                "===END===\n"
            )
        }

    # No real LLM spend: the repair cycle's single-issue patch call is mocked, but
    # the build/rebuild/verify steps around it are 100% real.
    # Patch call_llm in core.llm_client where it's defined, since tools.repair imports it
    import core.llm_client
    original_call_llm = core.llm_client.call_llm
    core.llm_client.call_llm = fake_call_llm
    
    try:
        # Render checks require Playwright (not installed in CI); skip them so the
        # cycle's REBUILD-based verification (the part under test) still runs for real.
        async def fake_render_check(self, module_name):
            return {"rendered": True, "console_errors": [], "functional_failures": [], "error_summary": ""}

        monkeypatch.setattr(RepairOrchestrator, "_run_render_check", fake_render_check)

        await orch._run_sequential_repair_cycle(name)
    finally:
        core.llm_client.call_llm = original_call_llm

    todo_path = module_dir / "repair_todo.json"
    assert todo_path.exists(), "The repair todo list must be persisted to disk for visibility."
    todo = json.loads(todo_path.read_text(encoding="utf-8"))
    build_items = [t for t in todo["items"] if t["category"] == "build"]
    assert build_items, "The original syntax error should have produced a 'build' todo item."
    # Check that at least one build item is fixed (the repair cycle may create multiple attempts)
    assert any(item["status"] == "fixed" for item in build_items), (
        f"Expected at least one build error to be verified fixed, got: {build_items}"
    )

    out_file = orch.backend_dir / "static" / "built" / "modules" / name / "index.js"
    assert out_file.exists()
    final_content = out_file.read_text(encoding="utf-8")
    assert "BUILD FAILED" not in final_content


@pytest.mark.asyncio
async def test_sequential_repair_cycle_reverts_patch_that_breaks_build(
    real_module_under_test, monkeypatch
):
    orch, name, module_dir = real_module_under_test
    good_src = "const x = 1;\nconsole.log(x);\n"
    (module_dir / "index.tsx").write_text(good_src, encoding="utf-8")

    # Force run_diagnostic to report one fake "functional" issue (not a build error)
    # so the cycle attempts a patch on an otherwise-healthy, building file.
    async def fake_diagnostic(self, module_name, skip_render=False, validation_failures=None):
        if not hasattr(fake_diagnostic, "_calls"):
            fake_diagnostic._calls = 0
        fake_diagnostic._calls += 1
        if fake_diagnostic._calls == 1:
            return {
                "build_errors": [],
                "render_errors": [],
                "functional_failures": ["BUTTONS: 1 button has NO click handler."],
                "mock_files": [],
                "api_errors": {},
                "overall_health": "ISSUES: 1 problem(s)",
                "summary": "1 functional failure(s)",
            }
        return {
            "build_errors": [], "render_errors": [], "functional_failures": [],
            "mock_files": [], "api_errors": {}, "overall_health": "HEALTHY", "summary": "healthy",
        }

    monkeypatch.setattr(RepairOrchestrator, "run_diagnostic", fake_diagnostic)

    # Mock call_llm where RUN_SINGLE_ISSUE_PATCH imports it (core.llm_client)
    def fake_call_llm(*args, **kwargs):
        # Return a patch that will break the build
        return {"text": "===PATCH===\nFIND:\nconst x = 1;\nREPLACE:\nconst x = ;;;;\n===END==="}
    
    import core.llm_client
    original_call_llm = core.llm_client.call_llm
    core.llm_client.call_llm = fake_call_llm
    
    try:
        result = await orch._run_sequential_repair_cycle(name)
    finally:
        core.llm_client.call_llm = original_call_llm
    assert result is False or result is True  # just must not raise

    restored = (module_dir / "index.tsx").read_text(encoding="utf-8")
    assert restored.strip() == good_src.strip(), "A patch that breaks the build must be reverted to the pre-patch content."

    todo_path = module_dir / "repair_todo.json"
    todo = json.loads(todo_path.read_text(encoding="utf-8"))
    assert todo["items"][0]["status"] == "failed"
    assert "broke the build" in (todo["items"][0]["error"] or "") or "Patch fails esbuild validation" in (todo["items"][0]["error"] or "")
