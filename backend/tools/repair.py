import os
import re
from pathlib import Path
from tools.project_map import ProjectMap
from persona_logger import narrate
from build import validate_repair_safety

MOCK_PATTERNS = [
    r"TODO:",
    r"FIXME:",
    r"implementation pending",
    r"\bskeleton\b",
    r"\bmock_",
    r"\bsample\s+data\b",
    r'["\']https?://example\.com'
]

def RUN_REPAIR_TASK(task_text: str, project_map: ProjectMap = None, module_dir: str = None) -> str:
    """
    Uses ProjectMap to locate broken logic, then calls the LLM to fix ONLY the
    identified issues in each broken file. Targeted repair — does NOT rewrite
    unrelated code. Scope is restricted to module_dir when provided.
    """
    if project_map is None:
        project_map = ProjectMap()
    
    root_dir = Path(project_map.root_dir)
    target_files = []
    
    # 1. ANALYZE TASK for file hints — scoped to module_dir when provided
    _scope_root = Path(module_dir).resolve() if module_dir else None
    words = task_text.replace(",", " ").replace(";", " ").split()
    for word in words:
        if "." in word:
            found = project_map.find_file_by_name(word)
            if found:
                for f in found:
                    abs_f = (root_dir / f).resolve()
                    if _scope_root and not Path(abs_f).is_relative_to(_scope_root):
                        narrate("Alex Rivera", f"SCOPE GUARD: Skipping out-of-module file: {f}")
                        continue
                    target_files.append(f)
    
    # 2. SCAN FOR MOCKS — scoped to module_dir only to prevent cross-module contamination.
    # NOTE: "fix" was previously in this trigger list, but virtually EVERY repair task
    # text contains the word "fix" (this function exists to fix things), so it fired a
    # full directory walk + mock-pattern scan on every single repair call regardless of
    # whether mocks/placeholders were actually the issue — contradicting the "minimal
    # targeted fix" instruction given to the repair LLM below and wasting repair cycles
    # scanning unrelated files. Only trigger the mock scan when the task text explicitly
    # signals mock/placeholder/stub de-mocking intent.
    _lower_task = task_text.lower()
    if any(kw in _lower_task for kw in ("mock", "placeholder", "stub", "skeleton", "real data", "sample data")):
        narrate("Mira Kessler", "Scanning for mock patterns and placeholders...")
        if module_dir:
            scan_dir = Path(module_dir)
        else:
            scan_dir = root_dir / "backend" / "modules"
        SKIP_DIRS = {"node_modules", "venv", ".git", "__pycache__", "dist", "build"}
        if scan_dir.exists():
            for root, dirs, files in os.walk(scan_dir):
                dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
                for file in files:
                    if file.endswith((".py", ".ts", ".tsx")):
                        file_path = os.path.join(root, file)
                        try:
                            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                                content = f.read()
                                for pattern in MOCK_PATTERNS:
                                    if re.search(pattern, content, re.IGNORECASE):
                                        rel_path = os.path.relpath(file_path, root_dir)
                                        target_files.append(rel_path)
                                        break
                        except Exception:
                            continue

    if not target_files:
        return "ERROR: No broken or mocked files identified for repair."

    # Remove duplicates and normalize
    target_files = sorted(list(set([str(f).replace("\\", "/") for f in target_files])))
    narrate("Caleb Monroe", f"Targeting {len(target_files)} files for deep repair and de-mocking.")

    # 3. REPAIR: Read each broken file, call the LLM to rewrite it clean
    repaired = []
    failed = []

    from core.llm_client import call_llm
    from core.config import Config as _RepairConfig

    # Repair calls go to Qwen Plus (fast, precise, no Flash fallbacks).
    # Flash variants are hard-blocked — they produce low-fidelity skeleton
    # patches that are the exact opposite of what targeted repair needs.
    _rcfg = _RepairConfig()
    _repair_model = _rcfg.MODEL_QWEN_PLUS
    _repair_blocked = []

    repair_system = (
        "You are Alex Rivera, a specialist debugger. "
        "You receive a file containing specific bugs, mocks, or placeholders that need fixing. "
        "Make ONLY the targeted changes required to fix the identified issues. "
        "DO NOT rewrite or rearrange working code. DO NOT change logic that is not broken. "
        "Preserve all existing imports, variable names, function signatures, and structure. "
        "Replace ONLY the specific mock/broken sections with real production logic. "
        "Return ONLY the raw file content with the minimal targeted fix applied. No markdown, no preamble."
    )

    for rel_path in target_files:
        abs_path = (root_dir / rel_path).resolve()
        if _scope_root and not Path(abs_path).is_relative_to(_scope_root):
            narrate("Alex Rivera", f"SCOPE GUARD (write): Blocked write to out-of-module path: {rel_path}")
            failed.append(rel_path)
            continue
        try:
            with open(abs_path, "r", encoding="utf-8", errors="ignore") as f:
                broken_content = f.read()

            repair_prompt = (
                f"TASK: {task_text}\n\n"
                f"FILE: {rel_path}\n\n"
                f"CURRENT CONTENT:\n{broken_content}\n\n"
                "Fix ONLY the specific mock/placeholder/broken sections identified in TASK above. "
                "Keep all working code exactly as-is. Return the complete file with only those targeted fixes applied."
            )

            narrate("Alex Rivera", f"Repairing {rel_path}...")
            result = call_llm(
                model_name=_repair_model,
                prompt=repair_prompt,
                system_instruction=repair_system,
                persona_name="Alex Rivera",
                blocked_models=_repair_blocked,
            )
            fixed_content = result.get("text", "").strip()

            # Strip accidental markdown fences
            if fixed_content.startswith("```"):
                fixed_content = re.sub(r'^```(?:[\w]*)?\n?', '', fixed_content)
                fixed_content = re.sub(r'\n?```$', '', fixed_content).strip()

            _min_size = max(500, int(len(broken_content) * 0.8))
            if fixed_content and len(fixed_content) >= _min_size:
                is_safe, reason = validate_repair_safety(broken_content, fixed_content, "full-file repair")
                if is_safe:
                    with open(abs_path, "w", encoding="utf-8") as f:
                        f.write(fixed_content)
                        f.write("\n")
                    narrate("Alex Rivera", f"SUCCESS: {rel_path} repaired ({len(fixed_content)} chars).")
                    repaired.append(rel_path)
                else:
                    narrate("Alex Rivera", f"SAFETY REJECTED: {rel_path} — {reason}. Skipping write.")
                    failed.append(rel_path)
            else:
                narrate("Alex Rivera", f"WARNING: LLM returned truncated/empty content for {rel_path} ({len(fixed_content)} chars vs required {_min_size}). Skipping write to protect file.")
                failed.append(rel_path)

        except Exception as e:
            narrate("Alex Rivera", f"ERROR repairing {rel_path}: {e}")
            failed.append(rel_path)

    summary = f"REPAIR COMPLETE: {len(repaired)} repaired, {len(failed)} failed."
    if repaired:
        summary += f" Repaired: {', '.join(repaired)}."
    if failed:
        summary += f" Failed: {', '.join(failed)}."
    return summary


def RUN_TARGETED_REPAIR_TASK(task_text: str, module_name: str, error_context: str, project_map: ProjectMap = None, module_dir: str = None) -> str:
    """
    Targeted repair using actual runtime error context from the render check.
    Unlike RUN_REPAIR_TASK (which hunts for mock patterns), this function:
    - Receives the exact browser error message (e.g. 'report is not defined at line 3591')
    - Reads the relevant source file(s)
    - Asks the LLM to fix ONLY the specific error described, with full error context
    - Writes back the fixed file
    """
    if project_map is None:
        project_map = ProjectMap()

    root_dir = Path(project_map.root_dir)
    _scope_root = Path(module_dir).resolve() if module_dir else None

    target_files = []
    if module_dir:
        mod_path = Path(module_dir)
        _fe_signals = (
            "react", "jsx", "hook", "useeffect", "usestate", "useref",
            "is not defined", "typeerror", "cannot read properties",
            "rules_compliance", "hooks after early return", "recharts",
            "leaflet", "svg", "component"
        )
        _be_signals = (
            "nameerror", "attributeerror", "fastapi", "route", "app.py",
            "python", "uvicorn", "starlette", "pydantic", "422", "500"
        )
        _err_lower = error_context.lower()
        _is_fe_only = any(s in _err_lower for s in _fe_signals) and not any(s in _err_lower for s in _be_signals)
        _is_be_only = any(s in _err_lower for s in _be_signals) and not any(s in _err_lower for s in _fe_signals)
        for candidate in ["index.tsx", "app.py"]:
            fp = mod_path / candidate
            if not fp.exists():
                continue
            if _is_fe_only and candidate == "app.py":
                narrate("Alex Rivera", f"TARGETED REPAIR: Skipping app.py — error signals are frontend-only ({error_context[:60]})")
                continue
            if _is_be_only and candidate == "index.tsx":
                narrate("Alex Rivera", f"TARGETED REPAIR: Skipping index.tsx — error signals are backend-only ({error_context[:60]})")
                continue
            rel = str(fp.relative_to(root_dir)).replace("\\", "/")
            target_files.append(rel)

    if not target_files:
        words = task_text.replace(",", " ").replace(";", " ").split()
        for word in words:
            if "." in word:
                found = project_map.find_file_by_name(word)
                if found:
                    for f in found:
                        abs_f = (root_dir / f).resolve()
                        if _scope_root and not Path(abs_f).is_relative_to(_scope_root):
                            continue
                        target_files.append(f)

    if not target_files:
        return "ERROR: No target files identified for targeted repair."

    target_files = sorted(list(set([str(f).replace("\\", "/") for f in target_files])))
    narrate("Alex Rivera", f"Targeted repair: fixing {len(target_files)} file(s) based on error: {error_context[:100]}")

    from core.llm_client import call_llm
    from core.config import Config as _RepairConfig

    _rcfg = _RepairConfig()
    _repair_model = _rcfg.MODEL_QWEN_PLUS
    _repair_blocked = []

    repair_system = (
        "You are Alex Rivera, a specialist debugger with deep expertise in React, TypeScript, and Python. "
        "You receive a file along with the EXACT error message that occurred when this file was rendered in a browser. "
        "Your job: find the ROOT CAUSE of the specific error described and fix it with the minimum necessary change. "
        "Rules:\n"
        "- Fix ONLY the specific bug described in the error. Do not refactor unrelated code.\n"
        "- Preserve all existing imports, variable names, function signatures, and structure.\n"
        "- CROSS-SCOPE VARIABLE BUG: When the error is 'X is not defined' and X appears declared with `const X = ...` elsewhere "
        "in the file (inside a different component function or a different .map() callback), that is a CROSS-SCOPE bug — "
        "those other declarations are in separate function scopes and are NOT accessible at the error site. "
        "The fix is to ADD a local declaration of X inside the specific function/callback where the error occurs, "
        "using the same RHS pattern as the sibling declaration. NEVER assume that a `const X = ...` anywhere in the file "
        "makes X available in all other functions — JavaScript has function-level scoping.\n"
        "- For 'X is not defined' where X is truly not declared anywhere: add `const X: any = null;` at the top of the "
        "nearest enclosing component function.\n"
        "- For 'X.toLowerCase is not a function': wrap with String(X ?? '') before calling the method.\n"
        "- For geolocation errors: replace setError(...) callbacks with silent Lebanon KS fallback (lat=39.8283, lon=-98.5795).\n"
        "- For 'API EMPTY DATA' errors (app.py): the listed routes return HTTP 200 but every payload field is empty/zero/null. "
        "ROOT CAUSE is almost always that upstream fetch calls are wrapped in bare `except Exception: pass` blocks, so bad "
        "API keys, wrong URLs, and timeouts are silently swallowed. FIX PATTERN: (1) in each listed route, log the real "
        "exception inside every except block (use print or logging — NEVER a bare pass); (2) verify every os.getenv('KEY') "
        "name exactly matches a key present in the module's .env file, and fix any mismatch; (3) verify the upstream URL "
        "paths are correct for the API provider; (4) track per-source success and raise HTTPException(status_code=503, "
        "detail=...) when ALL upstream sources failed, returning partial data only when at least one source succeeded. "
        "Keep all working fetch logic and response field names EXACTLY as-is — the frontend depends on them.\n"
        "- Return ONLY the complete raw file content with the targeted fix applied. No markdown, no preamble, no explanation."
    )

    repaired = []
    failed = []

    for rel_path in target_files:
        abs_path = (root_dir / rel_path).resolve()
        if _scope_root and not Path(abs_path).is_relative_to(_scope_root):
            narrate("Alex Rivera", f"SCOPE GUARD: Blocked write to {rel_path}")
            failed.append(rel_path)
            continue
        try:
            with open(abs_path, "r", encoding="utf-8", errors="ignore") as f:
                broken_content = f.read()

            scope_context_lines = []
            if "is not defined" in error_context and rel_path.endswith((".tsx", ".ts")):
                undef_names = re.findall(r'([A-Za-z_$][\w$]*) is not defined', error_context)
                for undef_name in undef_names:
                    found_decls = re.findall(
                        r'[ \t]+const\s+' + re.escape(undef_name) + r'\s*=\s*([^\n;]{1,200})',
                        broken_content, re.MULTILINE
                    )
                    if found_decls:
                        scope_context_lines.append(
                            f"SCOPE NOTE: '{undef_name}' is declared {len(found_decls)} time(s) in SIBLING "
                            f"function scope(s) with RHS: {found_decls[0].strip()[:120]} — "
                            f"these are in different function scopes and NOT accessible at the error site. "
                            f"Add a local declaration inside the specific callback/component where the error occurs."
                        )
            scope_context = ("\n\nSCOPE ANALYSIS:\n" + "\n".join(scope_context_lines)) if scope_context_lines else ""

            repair_prompt = (
                f"MODULE: {module_name}\n"
                f"FILE: {rel_path}\n\n"
                f"EXACT RUNTIME ERROR(S) FROM BROWSER:\n{error_context}\n"
                f"{scope_context}\n\n"
                f"TASK: {task_text}\n\n"
                f"FILE CONTENT ({len(broken_content)} chars):\n{broken_content}\n\n"
                "Fix ONLY the specific error(s) listed above. "
                "Return the complete file with only those targeted fixes applied."
            )

            narrate("Alex Rivera", f"Targeted repair of {rel_path} for error: {error_context[:80]}...")
            result = call_llm(
                model_name=_repair_model,
                prompt=repair_prompt,
                system_instruction=repair_system,
                persona_name="Alex Rivera",
                blocked_models=_repair_blocked,
            )
            fixed_content = result.get("text", "").strip()

            if fixed_content.startswith("```"):
                fixed_content = re.sub(r'^```(?:[\w]*)?\n?', '', fixed_content)
                fixed_content = re.sub(r'\n?```$', '', fixed_content).strip()

            _min_size = max(500, int(len(broken_content) * 0.8))
            if fixed_content and len(fixed_content) >= _min_size:
                is_safe, reason = validate_repair_safety(broken_content, fixed_content, "targeted repair")
                if is_safe:
                    with open(abs_path, "w", encoding="utf-8") as f:
                        f.write(fixed_content)
                        f.write("\n")
                    narrate("Alex Rivera", f"TARGETED REPAIR SUCCESS: {rel_path} fixed ({len(fixed_content)} chars).")
                    repaired.append(rel_path)
                else:
                    narrate("Alex Rivera", f"SAFETY REJECTED: {rel_path} — {reason}. Skipping write.")
                    failed.append(rel_path)
            else:
                narrate("Alex Rivera", f"WARNING: LLM returned truncated/empty content for {rel_path} ({len(fixed_content)} chars vs required {_min_size}). Skipping write to protect file.")
                failed.append(rel_path)

        except Exception as e:
            narrate("Alex Rivera", f"ERROR in targeted repair of {rel_path}: {e}")
            failed.append(rel_path)

    summary = f"TARGETED REPAIR COMPLETE: {len(repaired)} repaired, {len(failed)} failed."
    if repaired:
        summary += f" Fixed: {', '.join(repaired)}."
    if failed:
        summary += f" Failed: {', '.join(failed)}."
    return summary


_PATCH_BLOCK_RE = re.compile(r'===PATCH===\s*\nFIND:\n(.*?)\nREPLACE:\n(.*?)\n===END===', re.DOTALL)


def apply_find_replace_patches(content: str, patch_text: str) -> tuple:
    """
    Parses one or more '===PATCH===\\nFIND:\\n...\\nREPLACE:\\n...\\n===END===' blocks
    out of patch_text and applies each FIND->REPLACE as a single, surgical substring
    replacement against content. Unlike a full-file rewrite, this can only ever touch
    the exact text the LLM named — it is structurally incapable of rearranging or
    deleting unrelated code.

    A patch is REJECTED (not applied) if its FIND text is missing or appears more than
    once (ambiguous — we never guess which occurrence was meant).

    Returns (new_content, applied_count, rejected_reasons).
    """
    patches = _PATCH_BLOCK_RE.findall(patch_text or "")
    applied = 0
    rejected = []
    for find, replace in patches:
        find = find.strip("\n")
        replace = replace.strip("\n")
        if not find or find == replace:
            rejected.append("empty or no-op FIND")
            continue
        
        # Check for object literal brace corruption patterns
        # Reject patches that would create unbalanced braces in JSX/TSX contexts
        if _would_corrupt_object_literal(find, replace):
            rejected.append(f"Patch would corrupt object literal: {find[:80]!r}")
            continue
        
        occurrences = content.count(find)
        if occurrences == 0:
            rejected.append(f"FIND not found in file: {find[:80]!r}")
            continue
        if occurrences > 1:
            rejected.append(f"FIND is ambiguous ({occurrences} matches): {find[:80]!r}")
            continue
        content = content.replace(find, replace, 1)
        applied += 1
    return content, applied, rejected


def _would_corrupt_object_literal(find: str, replace: str) -> bool:
    """
    Detect if a patch would corrupt object literals or JSX expressions.
    Rejects patches that:
    - Introduce unbalanced braces in JSX contexts ({...})
    - Break object literal syntax ({key: value})
    - Create malformed template literals
    """
    # H-32: Check if the replacement has mismatched braces
    find_braces = find.count('{') - find.count('}')
    replace_braces = replace.count('{') - replace.count('}')
    
    # If the net brace count changes, it's suspicious (exact match required)
    if replace_braces != find_braces:
        return True
    
    # Check for broken JSX expression patterns
    # Pattern: {something} where the braces are part of JSX interpolation
    jsx_pattern = re.compile(r'\{[^}]*\}')
    find_jsx_matches = len(jsx_pattern.findall(find))
    replace_jsx_matches = len(jsx_pattern.findall(replace))
    
    # If we're removing JSX expressions but not replacing them properly
    if find_jsx_matches > replace_jsx_matches + 1:
        return True
    
    # Check for object literal patterns that would be broken
    # Pattern: {key: value, ...} where removing part breaks the structure
    if re.search(r'\{[^}]*:\s*[^}]*\}', find):
        # This looks like an object literal - check if replacement maintains structure
        if not re.search(r'\{[^}]*:\s*[^}]*\}', replace) and '{' in replace:
            return True
    
    return False


def RUN_SINGLE_ISSUE_PATCH(module_name: str, rel_path: str, issue_text: str, module_dir: str, surgical_context: str = "") -> dict:
    """
    Fixes EXACTLY ONE diagnosed issue in ONE file using a minimal FIND/REPLACE patch —
    never a full-file rewrite. This is the building block for the sequential,
    one-issue-at-a-time repair cycle: large modules were overwhelming the old
    whole-file-rewrite repair path (RUN_TARGETED_REPAIR_TASK), which re-sent and
    re-generated the entire file for every single error, risking collateral damage
    and runaway token/complexity growth on big files.

    Returns: {"applied": bool, "patches_applied": int, "rejected": [str], "error": str|None, "patch_text": str}
    "patch_text" carries the raw FIND/REPLACE patch content actually applied — this is
    the only record of WHAT the fix was. Previously callers only logged the pre-existing
    issue description on success (never the fix itself), so the self-learning memory
    could record THAT something was fixed but never HOW, making past fixes useless as
    guidance for future repairs of the same recurring issue.
    """
    abs_path = (Path(module_dir) / rel_path).resolve()
    if not abs_path.exists():
        return {"applied": False, "patches_applied": 0, "rejected": [], "error": f"File not found: {rel_path}", "patch_text": ""}

    try:
        original = abs_path.read_text(encoding="utf-8", errors="ignore")
    except Exception as e:
        return {"applied": False, "patches_applied": 0, "rejected": [], "error": str(e), "patch_text": ""}

    from core.llm_client import call_llm
    from core.config import Config as _RepairConfig
    from llm_router import _strip_api_keys_from_text

    _rcfg = _RepairConfig()
    _repair_model = _rcfg.MODEL_QWEN_PLUS
    _repair_blocked = []

    original_for_prompt = _strip_api_keys_from_text(original)

    system_instruction = (
        "You are Alex Rivera, a specialist debugger fixing ONE specific issue in a file. "
        "You do NOT rewrite the file. You produce the SMALLEST POSSIBLE patch(es) that fix "
        "exactly the one issue described — nothing else.\n\n"
        "Return ONLY patches in this exact format (one or more, as needed, but as few as possible):\n"
        "===PATCH===\n"
        "FIND:\n<exact text copied verbatim from the file — just enough to be unique, 20-300 chars>\n"
        "REPLACE:\n<the fixed text>\n"
        "===END===\n\n"
        "RULES:\n"
        "- FIND must be copied EXACTLY character-for-character from the file content given below.\n"
        "- FIND must be unique in the file (do not pick a line that repeats elsewhere).\n"
        "- Do NOT include unrelated surrounding code in FIND/REPLACE beyond what's needed for uniqueness.\n"
        "- Do NOT fix, refactor, or touch anything other than the one issue described.\n"
        "- Do NOT wrap in markdown code fences. Do NOT add explanations. Output ONLY ===PATCH=== blocks."
    )
    # Fix #6: Prompt size reduction — slice large files around error location
    # instead of sending the entire file content to the LLM. Files under 12000
    # chars are sent in full; larger files are sliced to ±50 lines around the
    # error line number extracted from issue_text.
    _file_content_for_prompt = original_for_prompt
    _content_label = f"FILE CONTENT ({len(original_for_prompt)} chars)"
    if len(original_for_prompt) > 12000:
        _line_match = re.search(r'line\s+(\d+)', issue_text, re.IGNORECASE)
        if not _line_match:
            _line_match = re.search(r':(\d+):\d+', issue_text)
        if _line_match:
            _error_line = int(_line_match.group(1))
            _lines = original_for_prompt.splitlines()
            _start = max(0, _error_line - 50)
            _end = min(len(_lines), _error_line + 50)
            _sliced = "\n".join(_lines[_start:_end])
            _file_content_for_prompt = _sliced
            _content_label = f"FILE SLICE (lines {_start+1}-{_end} of {len(_lines)}, error at line {_error_line})"
            narrate("Alex Rivera", f"PROMPT SLIM: Sliced {rel_path} from {len(original_for_prompt)} to {len(_sliced)} chars (±50 lines around error)")

    prompt = (
        f"MODULE: {module_name}\n"
        f"FILE: {rel_path}\n\n"
        f"THE ONE ISSUE TO FIX:\n{issue_text}\n\n"
    )
    if surgical_context:
        prompt += f"ARCHITECTURE CONTRACT CONTEXT:\n{surgical_context}\n\n"
    prompt += (
        f"{_content_label}:\n{_file_content_for_prompt}"
    )

    narrate("Alex Rivera", f"Single-issue patch: {rel_path} — {issue_text[:100]}")
    try:
        result = call_llm(
            model_name=_repair_model,
            prompt=prompt,
            system_instruction=system_instruction,
            persona_name="Alex Rivera",
            blocked_models=_repair_blocked,
        )
    except Exception as e:
        return {"applied": False, "patches_applied": 0, "rejected": [], "error": str(e), "patch_text": ""}

    patch_text = (result.get("text", "") or "").strip()
    if patch_text.startswith("```"):
        patch_text = re.sub(r'^```(?:[\w]*)?\n?', '', patch_text)
        patch_text = re.sub(r'\n?```$', '', patch_text).strip()

    # CRITICAL: Reject empty or trivially short responses
    if not patch_text or len(patch_text) < 20:
        narrate("Alex Rivera", f"REPAIR RETRY: LLM returned empty or trivially short response ({len(patch_text)} chars) for {rel_path}. Retrying with focused prompt...")
        # Retry once with a more explicit prompt
        retry_prompt = (
            f"MODULE: {module_name}\n"
            f"FILE: {rel_path}\n\n"
            f"THE ONE ISSUE TO FIX:\n{issue_text}\n\n"
        )
        if surgical_context:
            retry_prompt += f"ARCHITECTURE CONTRACT CONTEXT:\n{surgical_context}\n\n"
        retry_prompt += (
            f"{_content_label}:\n{_file_content_for_prompt}\n\n"
            f"CRITICAL: You MUST return a valid ===PATCH=== block with FIND and REPLACE sections. "
            f"Do NOT return empty text or explanations. Output ONLY the patch in the exact format shown."
        )
        try:
            retry_result = call_llm(
                model_name=_repair_model,
                prompt=retry_prompt,
                system_instruction=system_instruction,
                persona_name="Alex Rivera",
                blocked_models=_repair_blocked,
            )
            patch_text = (retry_result.get("text", "") or "").strip()
            if patch_text.startswith("```"):
                patch_text = re.sub(r'^```(?:[\w]*)?\n?', '', patch_text)
                patch_text = re.sub(r'\n?```$', '', patch_text).strip()
            narrate("Alex Rivera", f"REPAIR RETRY: Received {len(patch_text)} chars on retry")
        except Exception as e:
            narrate("Alex Rivera", f"REPAIR RETRY FAILED: {e}")
            return {"applied": False, "patches_applied": 0, "rejected": [], "error": f"Retry failed: {e}", "patch_text": ""}
    
    # Final rejection if still empty or too short after retry
    if not patch_text or len(patch_text) < 20:
        narrate("Alex Rivera", f"REPAIR REJECTED: LLM returned empty or trivially short response ({len(patch_text)} chars) for {rel_path} after retry. Prompt: {issue_text[:200]}...")
        return {"applied": False, "patches_applied": 0, "rejected": [], "error": f"LLM returned empty or trivially short response ({len(patch_text)} chars) after retry", "patch_text": patch_text}

    if not patch_text or "===PATCH===" not in patch_text:
        return {"applied": False, "patches_applied": 0, "rejected": [], "error": "LLM returned no patch", "patch_text": ""}

    new_content, applied_count, rejected = apply_find_replace_patches(original, patch_text)

    if applied_count == 0:
        narrate("Alex Rivera", f"Single-issue patch REJECTED for {rel_path}: {'; '.join(rejected) or 'no patches matched'}")
        return {"applied": False, "patches_applied": 0, "rejected": rejected, "error": None, "patch_text": ""}

    if rel_path.endswith('.py'):
        try:
            import ast
            ast.parse(new_content)
        except SyntaxError as e:
            narrate("Alex Rivera", f"Single-issue patch REJECTED for {rel_path}: syntax error at line {e.lineno} — {e.msg}")
            return {"applied": False, "patches_applied": 0, "rejected": [f"Patch introduces syntax error: {e.msg}"], "error": None, "patch_text": ""}
        try:
            abs_path.write_text(new_content, encoding="utf-8")
        except Exception as e:
            return {"applied": False, "patches_applied": 0, "rejected": rejected, "error": str(e), "patch_text": ""}
        narrate("Alex Rivera", f"Applied {applied_count} patch(es) to {rel_path} for: {issue_text[:80]}")
        return {"applied": True, "patches_applied": applied_count, "rejected": rejected, "error": None, "patch_text": patch_text}
    elif rel_path.endswith(('.tsx', '.ts')):
        def _count_braces_aware(content: str) -> tuple:
            """Count braces/parens while ignoring strings and comments."""
            open_brace = close_brace = open_paren = close_paren = 0
            i = 0
            in_string = None
            in_comment = False
            in_block_comment = False
            
            while i < len(content):
                c = content[i]
                next_c = content[i + 1] if i + 1 < len(content) else ''
                
                if in_block_comment:
                    if c == '*' and next_c == '/':
                        in_block_comment = False
                        i += 1
                    i += 1
                    continue
                
                if in_comment:
                    if c == '\n':
                        in_comment = False
                    i += 1
                    continue
                
                if in_string:
                    if c == '\\':
                        i += 2
                        continue
                    if c == in_string:
                        in_string = None
                    i += 1
                    continue
                
                if c == '/' and next_c == '/':
                    in_comment = True
                    i += 2
                    continue
                
                if c == '/' and next_c == '*':
                    in_block_comment = True
                    i += 2
                    continue
                
                if c in ('"', "'", '`'):
                    in_string = c
                    i += 1
                    continue
                
                if c == '{':
                    open_brace += 1
                elif c == '}':
                    close_brace += 1
                elif c == '(':
                    open_paren += 1
                elif c == ')':
                    close_paren += 1
                
                i += 1
            
            return open_brace, close_brace, open_paren, close_paren
        
        ob, cb, op, cp = _count_braces_aware(new_content)
        if ob != cb:
            narrate("Alex Rivera", f"Single-issue patch REJECTED for {rel_path}: unbalanced braces ({ob} open, {cb} close)")
            return {"applied": False, "patches_applied": 0, "rejected": ["Patch introduces unbalanced braces"], "error": None, "patch_text": ""}
        if op != cp:
            narrate("Alex Rivera", f"Single-issue patch REJECTED for {rel_path}: unbalanced parentheses ({op} open, {cp} close)")
            return {"applied": False, "patches_applied": 0, "rejected": ["Patch introduces unbalanced parentheses"], "error": None, "patch_text": ""}
        
        # Snapshot original content before writing
        try:
            original_backup = abs_path.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            original_backup = None

        # Write patched content
        try:
            abs_path.write_text(new_content, encoding="utf-8")
        except Exception as e:
            return {"applied": False, "patches_applied": 0, "rejected": rejected, "error": str(e), "patch_text": ""}
        
        # Validate with esbuild --bundle=false
        import subprocess
        import tempfile
        _esbuild_bin = Path(__file__).parent.parent / "frontend" / "node_modules" / ".bin" / "esbuild.cmd"
        if not _esbuild_bin.exists():
            _esbuild_bin = Path(__file__).parent.parent / "frontend" / "node_modules" / ".bin" / "esbuild"
        
        if _esbuild_bin.exists():
            try:
                _result = subprocess.run(
                    [str(_esbuild_bin), "--bundle=false", f"--loader={abs_path.suffix.lstrip('.')}", str(abs_path)],
                    capture_output=True, text=True, timeout=10
                )
                if _result.returncode != 0:
                    # esbuild failed - rollback to original
                    if original_backup is not None:
                        try:
                            abs_path.write_text(original_backup, encoding="utf-8")
                            narrate("Alex Rivera", f"Single-issue patch REJECTED for {rel_path}: esbuild validation failed, rolled back. Error: {_result.stderr[:200]}")
                        except Exception:
                            pass
                    return {"applied": False, "patches_applied": 0, "rejected": [f"Patch fails esbuild validation: {_result.stderr[:200]}"], "error": None, "patch_text": ""}
            except Exception as e:
                # esbuild itself failed - rollback to be safe
                if original_backup is not None:
                    try:
                        abs_path.write_text(original_backup, encoding="utf-8")
                    except Exception:
                        pass
                return {"applied": False, "patches_applied": 0, "rejected": [f"esbuild validation error: {e}"], "error": None, "patch_text": ""}
        else:
            # H-67: esbuild binary missing - fail loud instead of silently accepting
            if original_backup is not None:
                try:
                    abs_path.write_text(original_backup, encoding="utf-8")
                except Exception:
                    pass
            return {"applied": False, "patches_applied": 0, "rejected": ["esbuild binary not found - cannot validate TSX patch"], "error": None, "patch_text": ""}
        
        narrate("Alex Rivera", f"Applied {applied_count} patch(es) to {rel_path} for: {issue_text[:80]}")
        return {"applied": True, "patches_applied": applied_count, "rejected": rejected, "error": None, "patch_text": patch_text}


def DETECT_SEQUENTIAL_API_CALLS(app_py_content: str) -> list:
    """
    Detects functions with 3+ sequential httpx.AsyncClient calls that should be parallelized.
    M-12: Only counts truly sequential calls — excludes calls inside asyncio.gather/task groups.
    Returns list of function names that need fixing.
    """
    try:
        import ast
        tree = ast.parse(app_py_content)
        
        def _is_client_call(node):
            if not isinstance(node, ast.Await):
                return False
            if not isinstance(node.value, ast.Call):
                return False
            call = node.value
            if not isinstance(call.func, ast.Attribute):
                return False
            if call.func.attr not in ('get', 'post', 'put', 'delete'):
                return False
            if not isinstance(call.func.value, ast.Name):
                return False
            return call.func.value.id == 'client'
        
        def _is_inside_gather(stmt):
            for node in ast.walk(stmt):
                if isinstance(node, ast.Call):
                    if isinstance(node.func, ast.Attribute):
                        if node.func.attr in ('gather', 'as_completed') and isinstance(node.func.value, ast.Name) and node.func.value.id == 'asyncio':
                            return True
            return False
        
        def _count_sequential_calls(body_stmts):
            count = 0
            for stmt in body_stmts:
                if _is_inside_gather(stmt):
                    continue
                if _is_client_call(stmt):
                    count += 1
                elif isinstance(stmt, ast.Expr) and _is_client_call(stmt.value):
                    count += 1
                else:
                    for child in ast.iter_child_nodes(stmt):
                        if _is_client_call(child):
                            count += 1
            return count
        
        functions_to_fix = []
        
        for node in ast.walk(tree):
            if isinstance(node, ast.AsyncFunctionDef):
                if hasattr(node, 'body') and node.body:
                    seq_count = _count_sequential_calls(node.body)
                    if seq_count >= 3:
                        functions_to_fix.append(node.name)
        
        return functions_to_fix
        
    except Exception:
        return []
