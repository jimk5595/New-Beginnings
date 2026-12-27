# Build/Repair Integration Documentation

## Overview

The build pipeline now integrates the full diagnostic→plan→implement→test workflow from RepairOrchestrator before declaring a build failure. This ensures coordinated, Marcus-led repair planning instead of ad-hoc retry loops.

## Workflow Architecture

### Before (Ad-Hoc Repair Loops)
```
Build Fails → Random Retry Loops → Declare Failure
```

**Problems:**
- No diagnostic scan to identify exact failures
- No coordinated planning by Marcus
- Builders work independently without cross-file context
- No verification that repairs actually work

### After (Integrated 5-Step Workflow)
```
Build Fails → Diagnostic Scan → Marcus Plan → Builder Execution → Verification → Success/Failure
```

**Benefits:**
- Exact failure identification via diagnostic scan
- Marcus creates coordinated repair plan with cross-file context
- Builders execute assigned tasks with full context
- Re-diagnostic verification confirms all issues resolved

## Implementation Details

### Location
File: `backend/llm_router.py`
Lines: ~19835-19934

### The 5-Step Workflow

#### Step 1: Diagnostic Scan
- **Persona**: Dr. Mira Kessler
- **Action**: Run full diagnostic via `repair_orchestrator.run_diagnostic()`
- **Output**: Complete error report including:
  - Build errors (esbuild failures)
  - Render errors (browser console errors)
  - Validation errors (mandate violations)
  - Functional failures (broken buttons, missing data)
  - API errors (404s, 500s, hangs)

**Code:**
```python
diagnostic_report = await repair_orchestrator.run_diagnostic(
    module_name, 
    skip_render=False,
    validation_failures=[{"error": errors_str}]
)
```

#### Step 2: Marcus Creates Repair Plan
- **Persona**: Marcus Hale
- **Action**: Analyze all errors and create coordinated repair plan
- **Output**: Task assignments with:
  - Task ID
  - Assigned persona
  - Issue IDs to fix
  - Files to modify
  - Dependencies
  - Context/cross-file references

**Code:**
```python
repair_plan = await repair_orchestrator._create_repair_plan(
    module_name,
    [{"id": i, "category": "build_error", "file": "unknown", "text": err} 
     for i, err in enumerate(all_errors)],
    Path(BACKEND_DIR) / "modules" / module_name
)
```

**Fallback:** If plan creation fails, creates sequential repair plan.

#### Step 3: Delegate Work to Builders
- **Persona**: Marcus Hale
- **Action**: Assign tasks to specific builders
- **Output**: Narration of assignments

**Code:**
```python
for task in repair_plan:
    narrate(task.get('persona', 'Dr. Mira Kessler'), 
            f"Assigned: {task.get('description', 'repair task')}")
```

#### Step 4: Execute Repairs
- **Persona**: Marcus Hale (coordinator)
- **Action**: Run sequential repair cycle
- **Output**: Repaired files on disk

**Code:**
```python
repair_result = await repair_orchestrator._run_sequential_repair_cycle(
    module_name,
    validation_failures=[{"error": err} for err in all_errors]
)
```

**What happens inside:**
1. Import normalization (fix undefined imports)
2. Apply deterministic repairs (regex-based fixes)
3. LLM-based repairs (complex fixes)
4. Syntax validation
5. Write repaired files to disk

#### Step 5: Verification
- **Persona**: Dr. Mira Kessler
- **Action**: Re-run diagnostic to verify all issues resolved
- **Output**: Updated diagnostic report

**Code:**
```python
diagnostic_after = await repair_orchestrator.run_diagnostic(
    module_name, 
    skip_render=False
)
```

**Decision Logic:**
- If `overall_health == "HEALTHY"` → Build SUCCESS
- If errors remain → Build FAILURE with remaining error list

## Error Handling

### Environment Errors
If diagnostic reports `environment_error` (browser/tooling issue, not code defect):
- Skip repair cycle entirely
- Return failure with environment error message
- Don't count toward lifetime quarantine

### No Discrete Errors
If diagnostic finds no actionable errors despite non-healthy status:
- Return failure with original error string
- Cannot proceed with repair without specific targets

### Repair Execution Failure
If `_run_sequential_repair_cycle()` returns False:
- Return failure with original error string
- Mark build as failed via `_notify_build_failed()`

### Diagnostic Workflow Exception
If any exception occurs during the workflow:
- Log full traceback
- Return failure with exception details
- Mark build as failed

## Integration Points

### Where This Runs
This workflow runs at the **end** of the build pipeline, specifically:
- After all in-build repair attempts (skeleton repair, view repair, layout/UI repair, etc.)
- Before declaring final build failure
- Only when `res.get("success")` is False

### What This Replaces
Previously:
```python
narrate("Dr. Mira Kessler", f"CRITICAL FAILURE: {errors_str}")
_notify_build_failed(module_name, errors_str)
return {"text": f"BUILD FAILED: {errors_str}...", "thought_signature": None}
```

Now:
```python
narrate("Dr. Mira Kessler", f"CRITICAL FAILURE: {errors_str}")
# Run diagnostic→plan→implement→test workflow
# ... (5 steps) ...
# Return success if verified, or failure with remaining errors
```

## Benefits

### 1. Exact Failure Identification
Instead of guessing what's wrong, the diagnostic scan identifies:
- Specific esbuild errors with line numbers
- Browser console errors with stack traces
- Mandate violations with exact requirements
- Functional failures (broken buttons, missing data)

### 2. Coordinated Repair Planning
Marcus creates a plan that:
- Groups related errors together
- Assigns tasks to appropriate personas
- Identifies cross-file dependencies
- Prevents conflicting repairs

### 3. Builder Context
Builders receive:
- Full list of errors to fix
- Cross-file context (other files they need to reference)
- Clear task boundaries (what to fix, what not to touch)

### 4. Verification
Re-diagnostic confirms:
- All errors actually resolved
- No new errors introduced
- Module is truly healthy

## Example Scenario

### Build Failure
```
User: "Build weather module"
Build fails with:
- EMPTY_FILE: view_manifest.json
- DENSITY_ERROR: index.tsx too short
- DATA_ERROR: Missing backend route
```

### Integrated Workflow Execution

**Step 1: Diagnostic Scan**
```
Dr. Mira Kessler: STEP 1/5 (DIAGNOSTIC SCAN) — Running full diagnostic...
Diagnostic complete — found 3 error(s)
```

**Step 2: Marcus Plan**
```
Marcus Hale: STEP 2/5 (PLAN) — Analyzing 3 error(s)...
Repair plan created with 2 task(s)
```

**Step 3: Delegate**
```
Marcus Hale: STEP 3/5 (DELEGATE) — Assigning repair tasks...
Isaac Moreno: Assigned: Fix missing backend route
Juniper Ryle: Assigned: Expand index.tsx and fix view_manifest.json
```

**Step 4: Execute**
```
Marcus Hale: STEP 4/5 (EXECUTE) — Builders executing assigned repairs...
[Isaac adds missing route to app.py]
[Juniper expands index.tsx, fixes view_manifest.json]
```

**Step 5: Verify**
```
Dr. Mira Kessler: STEP 5/5 (TEST) — Re-running diagnostic...
All issues resolved — build succeeded after repair workflow
```

**Result:**
```
BUILD SUCCESS: 'weather' repaired and verified via 5-step workflow.
```

## Configuration

### Diagnostic Scan Options
```python
diagnostic_report = await repair_orchestrator.run_diagnostic(
    module_name,
    skip_render=False,  # Set True to skip browser checks (faster but less thorough)
    validation_failures=[{"error": errors_str}]  # Include build errors in report
)
```

### Repair Plan Fallback
If Marcus plan creation fails, falls back to:
```python
repair_plan = [{
    "task_id": 1,
    "persona": "Dr. Mira Kessler",
    "issue_ids": list(range(len(all_errors))),
    "description": "Sequential repair of all errors",
    "files": ["index.tsx", "app.py"],
    "dependencies": [],
    "context": ""
}]
```

## Testing

### Verify Workflow Runs
1. Trigger a build that will fail (e.g., invalid module spec)
2. Check logs for:
   - "STEP 1/5 (DIAGNOSTIC SCAN)"
   - "STEP 2/5 (PLAN)"
   - "STEP 3/5 (DELEGATE)"
   - "STEP 4/5 (EXECUTE)"
   - "STEP 5/5 (TEST)"

### Verify Success Path
1. Trigger a build with fixable errors
2. Verify workflow repairs and returns SUCCESS
3. Check module is healthy via diagnostic

### Verify Failure Path
1. Trigger a build with unfixable errors
2. Verify workflow completes but returns FAILURE
3. Check remaining errors are listed in failure message

## Future Enhancements

### Parallel Repair Execution
Currently uses sequential repair cycle. Could parallelize:
```python
# Instead of _run_sequential_repair_cycle
# Use parallel execution based on repair_plan dependencies
```

### Incremental Diagnostics
Run diagnostic after each task completion instead of only at the end:
```python
for task in repair_plan:
    execute_task(task)
    diagnostic = run_diagnostic()
    if diagnostic["overall_health"] == "HEALTHY":
        break  # Early exit if all fixed
```

### Repair Plan Validation
Validate Marcus plan before execution:
- Check all assigned personas exist
- Verify file paths are valid
- Ensure no circular dependencies

## Blueprint System for Cross-Domain Visibility

### Overview
The build system now includes a comprehensive blueprint system that ensures all builders have full visibility into what other pages are building, preventing duplicate work and enabling proper cross-page navigation.

### Blueprint Generation (Marcus Hale)
**Location**: `backend/llm_router.py` lines 3135-3195

When Marcus creates the architecture plan, he generates a `blueprint.json` file containing:
- **Module metadata**: Name, description, total pages, total endpoints
- **Domain entries**: For each page/domain:
  - Name and slug (URL-friendly identifier)
  - Route prefix (e.g., `/api/weather/current`)
  - Component filename (e.g., `WeatherView.tsx`)
  - Router filename (e.g., `routers/weather.py`)
  - All endpoints with method, path, description, and response keys
- **Navigation structure**: Which pages link to which other pages

**Example blueprint.json structure:**
```json
{
  "module_name": "weather_intelligence",
  "domains": [
    {
      "name": "Weather",
      "slug": "weather",
      "route_prefix": "/api/weather_intelligence/weather",
      "component_filename": "WeatherView.tsx",
      "routes_file": "routers/weather.py",
      "endpoints": [
        {
          "method": "GET",
          "path": "/current",
          "description": "Current weather conditions",
          "response_keys": ["temperature", "humidity", "wind_speed"]
        },
        {
          "method": "GET",
          "path": "/forecast",
          "description": "7-day forecast",
          "response_keys": ["daily_forecasts"]
        }
      ],
      "endpoint_count": 2
    }
  ],
  "navigation": [
    {
      "from": "Weather",
      "to": ["Radar", "Alerts", "Maps"],
      "navigation_type": "sidebar"
    }
  ],
  "total_endpoints": 8
}
```

### Blueprint Injection into Builder Prompts
**Location**: `backend/llm_router.py` lines 5705-5780

The `_get_blueprint_section()` function injects the blueprint into every builder's prompt:

**For the current page being built:**
- Shows ALL endpoints (no limit)
- Includes component file name and router file name
- Shows endpoint descriptions and response keys
- Provides exact navigation links to other pages

**For other pages:**
- Shows up to 5 endpoints (to save tokens)
- Still includes file names and route prefixes
- Provides navigation instructions

**Example injected blueprint section:**
```
═══════════════════════════════════════════════════════════════════
MODULE BLUEPRINT — ALL PAGES AND ENDPOINTS (for cross-page linking)
═══════════════════════════════════════════════════════════════════

Module: weather_intelligence
Total Pages: 4
Total Endpoints: 8

┌─ PAGE: Weather ★ CURRENT PAGE ★
│  Route Prefix: /api/weather_intelligence/weather
│  Component File: WeatherView.tsx
│  Router File: routers/weather.py
│  Endpoints (2):
│    • GET /current
│      → Current weather conditions
│      → Returns: temperature, humidity, wind_speed
│    • GET /forecast
│      → 7-day forecast
│      → Returns: daily_forecasts
└─────────────────────────────────────────────────────

┌─ PAGE: Radar
│  Route Prefix: /api/weather_intelligence/radar
│  Component File: RadarView.tsx
│  Router File: routers/radar.py
│  Endpoints (2):
│    • GET /current
│      → Current radar data
│      → Returns: radar_image_url, timestamp
│    • GET /animation
│      → Radar animation frames
│      → Returns: frames
└─────────────────────────────────────────────────────

═══════════════════════════════════════════════════════════════════
CROSS-PAGE NAVIGATION INSTRUCTIONS
═══════════════════════════════════════════════════════════════════
Your page MUST include navigation links to OTHER pages.
Use React Router <Link> components with these exact paths:

  <Link to="/radar">Radar</Link>
  <Link to="/alerts">Alerts</Link>
  <Link to="/maps">Maps</Link>

Ensure users can navigate between ALL pages in the module.
═══════════════════════════════════════════════════════════════════
```

### Blueprint Loading During Resume
**Location**: `backend/llm_router.py` lines 3200-3213

When a build resumes from cache (e.g., after a crash or restart), the blueprint is loaded from disk:
```python
blueprint_path = os.path.join(os.path.dirname(__file__), "modules", module_name, "blueprint.json")
if os.path.exists(blueprint_path):
    with open(blueprint_path, 'r', encoding='utf-8') as f:
        _blueprint = json.load(f)
    narrate("Marcus Hale", f"BUILD RESUME: Loaded blueprint from disk — {_blueprint.get('total_endpoints', 0)} endpoints across {len(_blueprint.get('domains', []))} domains")
```

This ensures builders always have full visibility, even when resuming a partial build.

### Benefits of Blueprint System

1. **Prevents Duplicate Work**: Builders see what endpoints other pages are creating, avoiding duplicate route definitions
2. **Enables Cross-Page Navigation**: Every builder knows the exact paths to link to other pages
3. **Consistent API Contracts**: Builders see response keys from other domains, ensuring consistent data structures
4. **File Naming Consistency**: Builders know the exact component and router file names for all domains
5. **Resume Safety**: Blueprint is persisted and reloaded, so interrupted builds maintain consistency

### Blueprint Validation

The blueprint is validated before being saved:
- Must have at least one domain
- Each domain must have a name, slug, and route prefix
- Endpoints must have method and path
- Navigation structure must reference valid domain names

If validation fails, the build logs a warning but continues (builders will work with incomplete blueprint).

## Related Files

- `backend/llm_router.py` - Build pipeline with integrated workflow and blueprint system
- `backend/core/repair_orchestrator.py` - Diagnostic and repair logic
- `backend/core/build_gate.py` - Build validation
- `backend/core/render_check.py` - Browser-based verification
- `backend/modules/{module_name}/blueprint.json` - Generated blueprint for each module

## Summary

The integrated diagnostic→plan→implement→test workflow ensures:
- **Exact failure identification** via diagnostic scan
- **Coordinated repair planning** by Marcus
- **Context-aware builder execution** with cross-file references
- **Verification** via re-diagnostic

This replaces ad-hoc retry loops with a structured, Marcus-led repair process that produces better results and provides clear visibility into what went wrong and how it was fixed.
