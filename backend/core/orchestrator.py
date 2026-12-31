import os
import json
import re
import asyncio
import logging
import time
import traceback
from typing import Dict, Any, List

from schemas.task_classifier import task_classifier
from schemas.delegation_engine import delegation_engine
from llm_router import call_gemini_with_tools, stop_all_builds
from persona_logger import narrate
from core.config import Config
from core.protocol import REASONING_PROTOCOL
from core import task_scope

logger = logging.getLogger("UnifiedOrchestrator")
logger.setLevel(logging.INFO)

class UnifiedOrchestrator:
    """
    The central executive layer of the NewBeginnings AI System.
    Consolidates classification, delegation, and execution into a single, high-fidelity engine.
    Now supports background execution for multi-department multitasking and continuous Daemons.
    """
    def __init__(self):
        self.classifier = task_classifier
        self.delegation = delegation_engine
        self.config = Config()
        self.active_tasks = {} # task_id -> task_status
        self._background_tasks = {} # task_id -> task_object
        self._daemons = {} # daemon_id -> task_object
        self._pending_notifications: Dict[str, list] = {} # session_id -> [messages]
        self._active_sse_sessions: set = set()  # All currently connected SSE session IDs
        
        # Async restore daemons — only schedule if an event loop is already running
        # (import-time instantiation happens before uvicorn's loop starts)
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(self._restore_daemons())
        except RuntimeError:
            pass

    async def _restore_daemons(self):
        """Restores active daemons from system state on startup."""
        try:
            from memory_system.memory_core import MemoryEngine
            engine = MemoryEngine()
            states = engine.list_state()
            
            for key, value in states.items():
                if key.startswith("daemon_active_"):
                    daemon_id = key.replace("daemon_active_", "")
                    data = json.loads(value)
                    
                    narrate("Integrity Monitor", f"Restoring persistent daemon: {daemon_id} ({data['assigned_to']})")
                    
                    # Prepare instruction
                    sys_instr = self._build_system_instruction(data["orch_data"]["persona_details"], data["category"], data["is_technical"])
                    
                    # Re-launch loop
                    task = asyncio.create_task(self._run_daemon_loop(
                        daemon_id, data["text"], sys_instr, data["category"], 
                        data["assigned_to"], data["orch_data"], data["is_technical"]
                    ))
                    self._daemons[daemon_id] = task
                    self.active_tasks[daemon_id] = {"status": "RUNNING_DAEMON", "category": data["category"], "assigned_to": data["assigned_to"], "prompt": data["text"]}
                    
        except Exception as e:
            logger.error(f"Failed to restore daemons: {e}")

    async def cancel_all_tasks(self):
        """Cancel all background tasks and daemons during shutdown."""
        tasks_to_cancel = []
        
        # Collect background tasks
        for task_id, task in self._background_tasks.items():
            if not task.done():
                tasks_to_cancel.append(task)
                narrate("System", f"Cancelling background task: {task_id}")
        
        # Collect daemon tasks
        for daemon_id, task in self._daemons.items():
            if not task.done():
                tasks_to_cancel.append(task)
                narrate("System", f"Cancelling daemon: {daemon_id}")
        
        # Cancel all collected tasks
        if tasks_to_cancel:
            for task in tasks_to_cancel:
                task.cancel()
            await asyncio.gather(*tasks_to_cancel, return_exceptions=True)
        
        # Clear the dictionaries
        self._background_tasks.clear()
        self._daemons.clear()
        self.active_tasks.clear()
        
        narrate("System", "All orchestrator tasks cancelled.")

    async def handle_task(self, text: str, session_id: str = "default", background: bool = False, daemon: bool = False, attachments: List[str] = None, forced_persona: str = None, user_name: str = "default") -> Dict[str, Any]:
        """
        Main entry point for handling any user request.
        Tier 3: Recursive Compaction (Local) integrated for long-term memory.
        """
        text = (text or "").strip()
        if not text and not attachments:
            text = "[empty message — user sent no input]"

        # Tier 3: Prepare memory context
        from memory_system.history_manager import get_history_manager
        history_mgr = get_history_manager(session_id)
        memory_context = history_mgr.get_full_context()
        
        # Inject memory into the current prompt
        original_text = text
        if memory_context:
            text = f"{memory_context}\nCURRENT_USER_INPUT: {text}"

        # 1. INTENT CLASSIFICATION
        category = await self.classifier.classify(original_text)
        narrate("Eliza", f"Classified task as: '{category}'")

        # CHAT MODEL OVERRIDE: Always use qwen3:30b-a3b for chat interactions
        # Design discussions, questions, and conversations need the smartest model
        # The "Qwen is not a chat model" constraint only applies to generated module routes
        if category in ("conversational", "analysis", "planning"):
            # Force smart model for all chat interactions
            import os
            os.environ['FORCE_CHAT_MODEL'] = 'qwen3:30b-a3b'

        # ... (rest of the logic remains same, but using 'text' for LLM calls)

        # 1.5 AUTO-DETECT DAEMON / BACKGROUND / STOP INTENT
        text_lower = text.lower()

        # Conversational Fast-path: If the classifier explicitly said 'conversational',
        # skip all auto-daemon/background logic to prevent misfires.
        if category == "conversational":
            # CRITICAL: Check for stop commands FIRST, before feedback parser
            # The feedback parser can trigger recursive builds, so stop must take priority
            if original_text.strip().lower() in ("stop", "stop everything", "cancel", "halt", "abort"):
                stop_all_builds() # Global signal for sequential loops
                count_bt = len(self._background_tasks)
                count_d = len(self._daemons)
                for tid in list(self._background_tasks.keys()): await self.stop_task(tid)
                for did in list(self._daemons.keys()): await self.stop_daemon(did)
                return {"response": "Standing down. All processes halted.", "status": "STOPPED"}
            
            # READ-ONLY DIAGNOSTIC INTENT: If the user explicitly says "do not edit",
            # "diagnose", "report back", "self diagnose", "find bugs", etc.,
            # route to diagnostic analysis handler (read-only, no modifications).
            _diagnostic_markers = (
                r"\bdo\s+not\s+(?:edit|change|modify|touch|alter|fix|rewrite)\b",
                r"\bdon'?t\s+(?:edit|change|modify|touch|alter|fix|rewrite)\b",
                r"\b(?:just|please|only)\s+(?:analyze|diagnose|report\s+back|review|inspect|self[- ]diagnose)\b",
                r"\b(?:self[- ]diagnose|diagnose\s+(?:the\s+)?(?:system|code|files?))\b",
                r"\b(?:find|report|list|show|identify)\s+(?:the\s+)?bugs?\b",
                r"\b(?:what(?:'s|\s+is)\s+broken|what\s+are\s+the\s+bugs?)\b",
                r"\b(?:file\s+and\s+line|line\s+number|where\s+is\s+the\s+bug)\b",
                r"\b(?:pipeline\s+only|no\s+(?:module|file)\s+edits|read[- ]only)\b",
            )
            _is_diagnostic = any(re.search(p, original_text, re.IGNORECASE) for p in _diagnostic_markers)
            if _is_diagnostic:
                narrate("Eliza", "Diagnostic intent detected — routing to read-only analysis handler.")
                return await self._run_diagnostic_analysis(original_text, attachments)
            
            # SURGICAL REPAIR INTENT: If user says "fix this bug", "surgical fix",
            # "fix line X in file Y", route to surgical repair handler (precision fix).
            # CRITICAL: Patterns require a command verb (imperative) so they don't
            # fire on pasted report headers like "Surgical Repair Workflow:".
            _surgical_patterns = (
                r"\bsurgically\s+(?:fix|repair|patch)\b",
                r"\bsurgical\s+fix\s+(?:for|on|to|in)\b",
                r"\bsurgical\s+repair\s+(?:for|on|to|in)\b",
                r"\b(?:please\s+)?fix\s+(?:this\s+)?bug\b",
                r"\b(?:please\s+)?fix\s+(?:this\s+)?error\b",
                r"\bfix\s+(?:the\s+)?(?:line|lines)\s+\d+\s+(?:in|of)\b",
                r"\bfile\s+['\"]?[\w\\/.]+['\"]?\s+(?:line|at)\s+\d+\b",
                r"\bline\s+\d+\s+(?:of|in)\s+[\w\\/.]+\b",
            )
            _is_surgical = any(re.search(p, original_text, re.IGNORECASE) for p in _surgical_patterns)
            if _is_surgical:
                narrate("Eliza", "Surgical repair intent detected — routing to precision fix handler.")
                return await self._handle_surgical_repair(original_text, attachments)
            
            # FEEDBACK PARSING: Extract actionable feedback and execute repairs
            from core.feedback_parser import feedback_parser
            feedback_items = feedback_parser.parse(original_text)
            
            if feedback_parser.has_actionable_feedback(feedback_items):
                repair_targets = feedback_parser.get_repair_targets(feedback_items)
                preserve_targets = feedback_parser.get_preserve_targets(feedback_items)
                
                if repair_targets:
                    narrate("Eliza", f"Feedback parsed: REPAIR {list(repair_targets.keys())}, PRESERVE {preserve_targets}")
                    
                    # Log feedback to memory
                    try:
                        from memory_system.memory_core import MemoryEngine
                        mem = MemoryEngine()
                        for component, reason in repair_targets.items():
                            mem.log_experience('lessons_learned', {
                                'module_name': 'user_feedback',
                                'mistake': f"User feedback: {component} needs repair - {reason}",
                                'fix': 'Targeted repair requested',
                                'status': 'feedback'
                            })
                    except Exception:
                        pass
                    
                    # Execute targeted repair
                    repair_prompt = "TARGETED REPAIR based on user feedback:\n\n"
                    repair_prompt += f"COMPONENTS TO FIX: {', '.join(repair_targets.keys())}\n"
                    repair_prompt += f"REASONS: {'; '.join(repair_targets.values())}\n"
                    if preserve_targets:
                        repair_prompt += f"COMPONENTS TO PRESERVE (do not modify): {', '.join(preserve_targets)}\n"
                    repair_prompt += "\nExecute repairs now. No clarifying questions - proceed with best judgment."
                    
                    return await self.handle_task(repair_prompt, background=True, attachments=attachments)
            
            # DETECT PERSONA NAME IN CONVERSATIONAL PROMPT
            # If the user says "Marcus, why..." it should go to Marcus, not Eliza.
            # CRITICAL: Only scan the user's CURRENT message (original_text), NOT
            # the history-injected 'text'. Scanning chat history causes persona
            # re-routing when the LLM's previous response mentions another persona
            # name (e.g. "I am the System Integrity Monitor").
            target_persona_id = "eliza"
            _user_msg_lower = original_text.lower()
            if self.delegation.loader:
                all_personas = self.delegation.loader.get_all_persona_names()
                sorted_personas = sorted(all_personas, key=lambda p: len(p["name"]), reverse=True)
                
                for p in sorted_personas:
                    pname = p["name"].lower()
                    p["id"].lower()
                    first_name = pname.split()[0] if " " in pname else pname
                    
                    if pname in _user_msg_lower or (len(first_name) > 2 and first_name in _user_msg_lower):
                        target_persona_id = p["id"]
                        narrate("Eliza", f"Persona name detection: routing conversational request to {p['name']}.")
                        break
            
            # Direct conversational path
            orch_data = self._get_orchestration_data(text, category)
            
            # Override delegation if name was detected
            if target_persona_id != "eliza":
                try:
                    p = self.delegation.loader.get_persona(target_persona_id)
                    p_details = p.to_dict() if hasattr(p, "to_dict") else vars(p)
                    orch_data["assigned_to"] = p_details.get("name", target_persona_id)
                    orch_data["persona_details"] = p_details
                except Exception:
                    pass

            persona = orch_data["persona_details"]
            assigned_to = orch_data["assigned_to"]
            sys_instr = self._build_system_instruction(persona, category, False, user_name=user_name)
            return await self._execute_task_direct(text, sys_instr, category, assigned_to, orch_data, False, attachments=attachments, session_id=session_id, user_name=user_name)

        # CRITICAL: Use original_text (user's current message only) for all intent
        # detection below. Using text_lower (which includes chat history) causes
        # false triggers when past conversations mention "stop", "build", etc.
        _user_lower = original_text.lower().strip()

        # STATUS QUERY: "what's running", "what are you working on", "list tasks"
        status_signals = [
            "what's running", "whats running", "what are you working on",
            "what is running", "list tasks", "active tasks", "current tasks",
            "what's happening", "what are you doing", "what's being built",
            "show tasks", "task status", "build status",
        ]
        if any(kw in _user_lower for kw in status_signals):
            return {"response": self._summarize_active_tasks(), "status": "STATUS"}

        # STOP INTENT: natural phrasing, with optional persona targeting
        # CRITICAL: Only trigger if the message is PRIMARILY a stop command, not if it
        # contains stop-related words in a conversational context. This prevents accidental
        # build cancellation when users ask questions like "why did the build stop?" or
        # "can you stop making this mistake?"
        stop_signals = [
            "stop the build", "stop the task", "stop building", "stop that",
            "cancel the build", "cancel the task", "cancel that", "cancel it",
            "halt the build", "halt that", "abort the build", "abort that",
            "kill the build", "kill that task", "terminate the build",
            "never mind", "nevermind", "forget it", "forget the build",
            "stand down", "pause the build", "stop everything", "stop all",
            "stop stop stop", "kill server", "shut down",
        ]
        # Check if message is primarily a stop command (short and contains stop signal)
        # or if it's a longer conversational message that happens to mention stop
        _is_primary_stop = any(kw in _user_lower for kw in stop_signals) and len(_user_lower) < 100
        if _is_primary_stop:
            stop_all_builds()
            if "everything" in _user_lower or "all" in _user_lower or _user_lower == "stop":
                count_bt = len(self._background_tasks)
                count_d = len(self._daemons)
                
                for tid in list(self._background_tasks.keys()):
                    await self.stop_task(tid)
                for did in list(self._daemons.keys()):
                    await self.stop_daemon(did)
                
                return {"response": f"All active processes stopped ({count_bt} tasks, {count_d} daemons). Standing down.", "status": "STOPPED"}

            tid, info = self._find_target_task(_user_lower, status_filter="IN_PROGRESS")
            if tid:
                assigned = info.get("assigned_to", "the builder")
                await self.stop_task(tid)
                return {"response": f"Stopped. {assigned}'s task has been cancelled.", "status": "STOPPED"}
            running_count = sum(1 for i in self.active_tasks.values() if i.get("status") == "IN_PROGRESS")
            if running_count > 1:
                return {"response": f"Multiple tasks are running. Which one?\n{self._summarize_active_tasks()}", "status": "AMBIGUOUS"}
            return {"response": "No active build tasks found.", "status": "IDLE"}

        # UPDATE INTENT: mid-build instruction change, with optional persona targeting
        update_signals = [
            "actually", "instead", "change that to", "change it to",
            "modify that", "modify the build", "update the build", "update that",
            "add to that", "add to the build", "also add", "also include",
            "make it", "make that", "i meant", "correction:",
        ]
        is_update = any(kw in _user_lower for kw in update_signals)
        if is_update:
            tid, info = self._find_target_task(_user_lower, status_filter="IN_PROGRESS")
            if tid:
                old_prompt = self.active_tasks[tid]["prompt"]
                assigned = info.get("assigned_to", "the builder")
                narrate("Eliza", f"Update intent detected — retargeting {assigned} (task {tid[:8]}).")
                await self.stop_task(tid)
                new_text = f"OLD INSTRUCTIONS: {old_prompt}\n\nNEW UPDATE: {text}\n\nCombine these and proceed with the high-fidelity build."
                return await self.handle_task(new_text, background=True, attachments=attachments)
            running_count = sum(1 for i in self.active_tasks.values() if i.get("status") == "IN_PROGRESS")
            if running_count > 1:
                return {"response": f"Multiple tasks running — which one should I update?\n{self._summarize_active_tasks()}", "status": "AMBIGUOUS"}

        # Auto-Daemon: Only activate for explicit persistent/continuous monitoring requests.
        # GUARD: Conversational/Build/Expansion/Patch/Repair tasks must NEVER be auto-daemons.
        # CRITICAL: Use original_text only — scanning chat history causes false triggers
        # when past conversations mention "monitor", "analytics", etc.
        _orig_lower = original_text.lower()
        # Require explicit multi-word intent phrases — single words like "monitor" or "watch"
        # appear in casual conversation and must NOT create persistent LLM-calling daemons.
        daemon_keywords = [
            "run continuously", "keep running", "run 24/7", "always on",
            "start a daemon", "start daemon", "launch daemon",
            "persistent monitor", "continuously monitor", "continuously watch",
            "keep monitoring", "keep watching", "keep tracking",
        ]
        _is_build_task = category in ("build", "expansion", "complex_build", "web_build")
        _is_conversational = category == "conversational"
        _is_maintenance = category in ("patch", "repair")
        if any(kw in _orig_lower for kw in daemon_keywords) and not daemon and not _is_build_task and not _is_conversational and not _is_maintenance:
            daemon = True
            narrate("Eliza", "Executive Decision: Detected monitoring/persistent intent. Auto-activating Daemon mode.")

        # Auto-Background: Build, Create, Generate, Complex
        # CRITICAL: Only auto-activate if classifier said it's a build task
        build_keywords = ["build a", "create a", "generate a", "make a", "new module", "complex build"]
        _is_build_category = category in ("build", "complex_build", "web_build", "expansion")
        if any(kw in _orig_lower for kw in build_keywords) and not background and not daemon and not _is_conversational and _is_build_category:
            background = True
            narrate("Eliza", "Executive Decision: Detected build/construction intent. Auto-activating Background mode.")

        # Auto-Background: Patch/Repair tasks MUST also run in background. The direct/
        # synchronous path (_execute_task_direct) has no BUILD FAILED/WARNING detection
        # and never cleans up orphaned .building lock files on failure — only
        # _execute_task_background does both. Repair prompts rarely contain the literal
        # "build a"/"create a" phrases above, so without this they silently fell through
        # to the direct path and were always reported as "COMPLETED" regardless of the
        # actual repair outcome, and any failure left a stale .building lock that
        # permanently hid the module from RepairOrchestrator's monitoring loop.
        if _is_maintenance and not background and not daemon:
            background = True
            narrate("Eliza", "Executive Decision: Detected repair/patch intent. Auto-activating Background mode for failure detection and lock cleanup.")

        # 2. DELEGATION & PERSONA SELECTION
        orch_data = self._get_orchestration_data(text, category)
        persona = orch_data["persona_details"]
        assigned_to = orch_data["assigned_to"]

        # If the caller explicitly selected a persona (e.g. from a module chat bubble),
        # override delegation and route directly to that persona for conversational tasks.
        if forced_persona and category not in ("build", "complex_build", "web_build", "expansion", "patch", "repair"):
            try:
                fp = self.delegation.loader.get_persona(forced_persona)
                if fp:
                    fp_details = fp.to_dict() if hasattr(fp, "to_dict") else vars(fp)
                    persona = fp_details
                    assigned_to = fp_details.get("name", forced_persona)
                    orch_data["assigned_to"] = assigned_to
                    orch_data["persona_details"] = fp_details
                    narrate("Eliza", f"Direct persona override: routing to {assigned_to} as requested.")
            except Exception:
                pass

        narrate("Eliza", f"Delegating '{category}' task to {assigned_to} ({persona.get('role', 'Specialist')})")

        # 3. TECHNICAL vs CONVERSATIONAL ROUTING
        # CRITICAL: "system" is NOT a build category - it's analysis/diagnostics
        technical_categories = ["build", "complex_build", "web_build", "expansion", "patch", "repair", "integration", "architecture"]
        # "conversational" and "system" are always non-technical regardless of what else is detected
        is_technical = category in technical_categories

        # Build system instruction BEFORE any category-specific routing so it's
        # available to every branch (repair pipeline, daemon, background, direct).
        narrate("Marcus Hale", f"Building high-fidelity instruction set for {assigned_to}...")
        sys_instr = self._build_system_instruction(persona, category, is_technical, user_name=user_name, task_text=text)

        # REPAIR PIPELINE: Rowan plans → Marcus validates → Eliza builds → Mira validates
        if category == "repair":
            return await self._execute_repair_pipeline(text, sys_instr, assigned_to, orch_data, is_technical, attachments=attachments, session_id=session_id, user_name=user_name)

        _repair_chunks = []

        if daemon:
            import uuid
            daemon_id = f"daemon_{str(uuid.uuid4())[:8]}"
            self.active_tasks[daemon_id] = {"status": "RUNNING_DAEMON", "category": category, "assigned_to": assigned_to, "prompt": text}
            
            # Initiate a persistent loop
            task = asyncio.create_task(self._run_daemon_loop(daemon_id, text, sys_instr, category, assigned_to, orch_data, is_technical, session_id=session_id))
            self._daemons[daemon_id] = task
            
            # Save daemon state to memory for persistence across restarts
            try:
                from memory_system.memory_core import MemoryEngine
                engine = MemoryEngine()
                import time
                engine.set_state(f"daemon_active_{daemon_id}", json.dumps({
                    "text": text,
                    "category": category,
                    "assigned_to": assigned_to,
                    "orch_data": orch_data,
                    "is_technical": is_technical,
                    "start_time": time.time(),
                    "session_id": session_id
                }))
            except Exception:
                pass
                
            return {
                "daemon_id": daemon_id,
                "status": "DAEMON_STARTED",
                "message": f"Persistent daemon '{category}' for {assigned_to} is now active.",
                "response": f"{assigned_to} is now running continuously for '{original_text[:2000].strip()}'. Send 'stop' to halt it."
            }

        if background:
            import uuid
            task_id = str(uuid.uuid4())
            self.active_tasks[task_id] = {"status": "IN_PROGRESS", "category": category, "assigned_to": assigned_to, "prompt": text}
            
            # Fire and forget into the background
            task = asyncio.create_task(self._execute_task_background(task_id, text, sys_instr, category, assigned_to, orch_data, is_technical, attachments=attachments, session_id=session_id, repair_chunks=_repair_chunks))
            self._background_tasks[task_id] = task
            
            return {
                "task_id": task_id,
                "status": "QUEUED",
                "message": f"Task '{category}' delegated to {assigned_to} is running in the background.",
                "response": f"Delegating to {assigned_to}: '{original_text[:2000].strip()}'. Running in background — I'll report back when done."
            }

        return await self._execute_task_direct(text, sys_instr, category, assigned_to, orch_data, is_technical, attachments=attachments, session_id=session_id, user_name=user_name)

    async def _run_daemon_loop(self, daemon_id: str, text: str, sys_instr: str, category: str, assigned_to: str, orch_data: dict, is_technical: bool, session_id: str = "default"):
        """Continuous execution loop for 'Always-On' monitoring."""
        narrate(assigned_to, f"DAEMON ACTIVATED: Starting continuous monitoring for '{category}'...")
        
        _consecutive_errors = 0
        _max_backoff = 3600  # Max 1 hour backoff
        
        while daemon_id in self._daemons:
            try:
                # Perform the periodic check/action
                # For daemons, we modify the prompt to focus on 'Current Monitoring State'
                monitoring_prompt = f"DAEMON STATUS CHECK: {text}\n\nPerform your current monitoring cycle. Analyze the latest data and identify any changes or new opportunities. If significant findings occur, report them. Otherwise, confirm 'All systems stable'."
                
                result_data = await self._execute_task_direct(monitoring_prompt, sys_instr, category, assigned_to, orch_data, is_technical, session_id=session_id)
                
                # Update task state with latest result
                self.active_tasks[daemon_id]["last_run"] = time.time()
                self.active_tasks[daemon_id]["last_result"] = result_data["response"]["text"]
                
                # Check for significant findings to share with other departments
                if "significant" in result_data["response"]["text"].lower() or "opportunity" in result_data["response"]["text"].lower():
                    from memory_system.memory_core import MemoryEngine
                    engine = MemoryEngine()
                    engine.share_insight(
                        source=orch_data["persona_details"].get("domain", "general"),
                        target=None, # Public broadcast
                        insight_type="DAEMON_ALERT",
                        content=result_data["response"],
                        metadata={"daemon_id": daemon_id, "category": category}
                    )
                
                # Log heartbeat
                logger.info(f"Daemon {daemon_id} ({assigned_to}) completed monitoring cycle.")
                _consecutive_errors = 0  # Reset on success
                
            except Exception as e:
                _consecutive_errors += 1
                _backoff = min(60 * (2 ** (_consecutive_errors - 1)), _max_backoff)
                logger.error(f"Daemon {daemon_id} encountered error (consecutive: {_consecutive_errors}, backoff: {_backoff}s): {e}")
                await asyncio.sleep(_backoff)
                continue  # Skip normal wait, use backoff
                
            # Configurable wait period (Default 30 minutes for monitoring)
            await asyncio.sleep(1800) 

    async def stop_daemon(self, daemon_id: str):
        """Manually terminates a persistent daemon."""
        if daemon_id in self._daemons:
            task = self._daemons.pop(daemon_id)
            task.cancel()
            self.active_tasks[daemon_id]["status"] = "STOPPED"
            
            # Remove from persistent state
            try:
                from memory_system.memory_core import MemoryEngine
                engine = MemoryEngine()
                engine.delete_state(f"daemon_active_{daemon_id}")
            except Exception:
                pass
                
            narrate("Eliza", f"Daemon {daemon_id} has been successfully terminated.")
            return True
        return False

    def _extract_module_name(self, task_text: str) -> str:
        """Finds a registered module name mentioned in the task text for scope locking.
        For platform-level repairs (files in backend/core/, backend/tools/, etc.),
        returns 'platform' to indicate this is not module-specific."""
        
        # First, try to find a registered module name
        try:
            from core.integration_engine import get_registry
            registry = get_registry()
            task_lower = task_text.lower()
            for mod_name in registry:
                # Match both underscore form (my_module) and space form (my module)
                if mod_name.lower() in task_lower or mod_name.lower().replace("_", " ") in task_lower:
                    return mod_name
        except Exception:
            pass
        
        # No registered module found - check if this is a platform-level repair
        # Look for file paths in the task text that indicate platform files.
        # Bare filenames are matched too — users say "add this to build.py", not
        # "backend/build.py" — otherwise the task falls through as unscoped and
        # every stage gets the "SURGICAL SCOPE ONLY" protocol that forbids writes
        # to core files, so platform repairs degenerate into reports.
        platform_patterns = [
            r'backend/core/',
            r'backend/tools/',
            r'backend/schemas/',
            r'backend/api/',
            r'backend/memory_system/',
            r'backend/database/',
            r'backend/llm_router\.py',
            r'backend/build\.py',
            r'backend/main\.py',
            r'\bbuild\.py\b',
            r'\bllm_router\.py\b',
            r'\bmain\.py\b',
            r'\bvalidate_repair_safety\b',
            r'\bpre_build_validation\b',
        ]
        
        for pattern in platform_patterns:
            if re.search(pattern, task_text, re.IGNORECASE):
                return "platform"
        
        return ""

    def _set_task_scope(self, category: str, task_text: str) -> str:
        """Sets the CURRENT_TASK_CATEGORY/CURRENT_MODULE task-scope contextvars (see
        core/task_scope.py) for file guard enforcement. Uses contextvars rather than
        os.environ so concurrent asyncio Tasks never see/clear each other's scope.
        Returns the module name that was locked (empty string if none)."""
        if category in ("patch", "repair"):
            mod_name = self._extract_module_name(task_text)
            if mod_name and mod_name != "platform":
                # Real module — lock scope to that module
                task_scope.set_task_scope(category, mod_name)
                narrate("Eliza", f"Patch/Repair scope locked to module: '{mod_name}' — writes outside backend/modules/{mod_name}/ are blocked.")
                return mod_name
            elif mod_name == "platform":
                # Platform-level repair — NO module restriction, full access to core files.
                # MUST be set to "platform" (not ""): eliza_file_guard.py's platform bypass
                # keys on current_module == "platform"; an empty value fell through to the
                # ROOT POLLUTION check and blocked every core-file write, so platform
                # repairs silently degenerated into report-only runs.
                task_scope.set_task_scope(category, "platform")
                narrate("Eliza", f"Platform-level repair detected — full access to core files granted.")
                return ""
            else:
                # No module detected — no scope restriction
                task_scope.set_task_scope(category, "")
        else:
            task_scope.set_task_scope(category, "")
        return ""

    def _clear_task_scope(self):
        """Clears this task's scope contextvars after execution completes."""
        task_scope.clear_task_scope()

    def _classify_build_completion(self, completion_text) -> tuple:
        """
        Inspects a task's response text for the "BUILD FAILED"/"BUILD WARNING" markers
        that llm_router.py's build/repair pipeline returns on every non-success exit
        path (it never raises — it always returns such a dict). Shared by both the
        direct and background execution paths so status reporting is consistent
        regardless of which path a task takes.
        Returns (build_not_ok, build_actually_failed, build_has_warning).
        """
        # CRITICAL FIX: Check for dict with success=False BEFORE converting to string
        # The build pipeline returns {"success": False, "error": "...", "module": "..."}
        # When converted to string, it becomes "{'success': False, ...}" which doesn't
        # contain "BUILD FAILED" in the first 120 chars, causing false "✅ completed" reports
        if isinstance(completion_text, dict):
            if completion_text.get("success") is False:
                # Extract error message and convert to string format that will be detected
                error_msg = completion_text.get("error", "Unknown build error")
                module_name = completion_text.get("module", "unknown")
                completion_text = f"BUILD FAILED: {error_msg} (module: {module_name})"
            else:
                completion_text = completion_text.get("text", str(completion_text))
        
        stripped = completion_text.strip() if isinstance(completion_text, str) else ""
        # Every llm_router.py failure/warning exit returns the marker at position 0
        # today, but relying on strict startswith() means a single future call site
        # that prefixes the marker with even one character of context (a narration
        # tag, a retry-count note, etc.) would silently fall through this check and
        # get reported to the user as "✅ completed". Search a bounded window at the
        # front of the text instead of requiring an exact position-0 match — wide
        # enough to tolerate a short prefix, narrow enough that it can't accidentally
        # match the marker text appearing deep inside unrelated LLM prose.
        _head = stripped[:120]
        # "BUILD STOPPED" (user-requested halt mid-construction, llm_router.py's per-file
        # _BUILD_STOPPED check) previously matched neither "BUILD FAILED" nor "BUILD WARNING",
        # so build_not_ok was False and the task was reported "✅ completed" to the user even
        # though the build was deliberately aborted and the module is incomplete/non-functional.
        build_actually_failed = "BUILD FAILED" in _head or "BUILD STOPPED" in _head
        build_has_warning = "BUILD WARNING" in _head
        return (build_actually_failed or build_has_warning), build_actually_failed, build_has_warning

    def _cleanup_stale_build_lock(self, text: str):
        """
        Removes an orphaned modules/<name>/.building lock file. llm_router.py writes
        this lock at the start of a build/repair and only removes it after a
        successful esbuild integration. Every failure or crash exit otherwise leaves
        it on disk, which permanently hides the module from RepairOrchestrator's
        monitoring loop (it skips any module with this lock present). Must be called
        on every non-success outcome, on both the direct and background paths, and on
        unhandled exceptions — not just the clean "BUILD FAILED" text return.
        """
        try:
            fail_mod_name = self.delegation._extract_module_name(text)
            if fail_mod_name:
                lock_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "modules", fail_mod_name, ".building")
                if os.path.exists(lock_path):
                    os.remove(lock_path)
                    narrate("Integrity Monitor", f"Removed stale .building lock for '{fail_mod_name}' after build failure — module is no longer stuck.")
        except Exception as _lock_e:
            narrate("Integrity Monitor", f"WARNING: Failed to remove .building lock after build failure — module may remain stuck and hidden from repair monitoring: {_lock_e}")

    async def _execute_task_direct(self, text: str, sys_instr: str, category: str, assigned_to: str, orch_data: dict, is_technical: bool, attachments: List[str] = None, session_id: str = "default", user_name: str = "default", repair_chunks: List[str] = None) -> Dict[str, Any]:
        """Synchronous execution (waits for result)."""
        from memory_system.history_manager import get_history_manager
        history_mgr = get_history_manager(session_id)
        session_history = history_mgr.get_history()

        if is_technical:
            narrate("Eliza", f"Orchestrating technical action for '{text[:100]}...' via {assigned_to}...")
            self._set_task_scope(category, text)
            
            try:
                # Use pre-created chunks if provided, otherwise single execution
                if repair_chunks and len(repair_chunks) > 1:
                    # Execute each chunk in parallel (1 bug per chunk)
                    async def _execute_chunk(i, chunk):
                        narrate("Eliza", f"Executing repair chunk {i}/{len(repair_chunks)}...")
                        chunk_prompt = f"### ORIGINAL TASK ###\n{text[:500]}\n\n### BUG TO FIX ({i}/{len(repair_chunks)}) ###\n{chunk}\n### END BUG ###\n\n### FILE EXISTENCE RULE ###\nYou MUST verify the target file exists before attempting any patch.\nIf the file path in the bug description does not exist on disk, SKIP this bug and report 'SKIPPED: file does not exist'.\nDO NOT invent or guess file paths. Only edit files that actually exist.\n### END RULE ###\n\n### PLATFORM REPAIR PROTOCOL ###\nThis is a platform-level repair. You MUST use FS_WRITE_FILE to edit core files directly.\nDO NOT call RUN_EXPANSION_TASK. DO NOT create modules or 'repair_chunk' directories.\nEdit backend/core/*.py, backend/tools/*.py, backend/build.py, backend/main.py in-place.\n### END PROTOCOL ###"
                        result = await call_gemini_with_tools(
                            prompt=chunk_prompt,
                            system_instruction=sys_instr,
                            category=category,
                            persona_name=assigned_to,
                            clear_history=(i == 1),
                            attachments=attachments if i == 1 else None,
                            history=session_history,
                            session_id=session_id
                        )
                        return result.get("text", "")
                    
                    tasks = [_execute_chunk(i, chunk) for i, chunk in enumerate(repair_chunks, 1)]
                    all_results = await asyncio.gather(*tasks)
                    
                    # Combine results
                    combined_text = "\n\n".join([
                        f"## Chunk {i+1} Results\n{result}"
                        for i, result in enumerate(all_results)
                    ])
                    result_dict = {
                        "text": combined_text,
                        "thought_signature": all_results[-1] if all_results else None
                    }
                else:
                    # Single execution path (no chunks)
                    # For repair/patch tasks, add explicit protocol instructions
                    if category in ("repair", "patch"):
                        repair_prompt = f"{text}\n\n### PLATFORM REPAIR PROTOCOL ###\nThis is a platform-level repair. You MUST use FS_WRITE_FILE to edit core files directly.\nDO NOT call RUN_EXPANSION_TASK. DO NOT create modules or 'repair_chunk' directories.\nEdit backend/core/*.py, backend/tools/*.py, backend/build.py, backend/main.py in-place.\n### END PROTOCOL ###"
                        result_dict = await call_gemini_with_tools(
                            prompt=repair_prompt,
                            system_instruction=sys_instr,
                            category=category,
                            persona_name=assigned_to,
                            clear_history=True,
                            attachments=attachments,
                            history=session_history,
                            session_id=session_id
                        )
                    else:
                        result_dict = await call_gemini_with_tools(
                            prompt=text,
                            system_instruction=sys_instr,
                            category=category,
                            persona_name=assigned_to,
                            clear_history=True,
                            attachments=attachments,
                            history=session_history,
                            session_id=session_id
                        )
            except asyncio.CancelledError:
                # CancelledError is a BaseException and bypasses `except Exception` below.
                # Without this, cancelling a direct (non-background) technical task left
                # modules/<name>/.building on disk forever, hiding the module from
                # RepairOrchestrator's monitoring loop.
                self._cleanup_stale_build_lock(text)
                narrate("Integrity Monitor", f"Technical task for {assigned_to} was cancelled.")
                raise
            except Exception as e:
                # Unhandled exception during a technical task (timeout, crash, etc.)
                # previously propagated straight out of handle_task with no status
                # reporting and no lock cleanup. Classify it as a failure explicitly.
                _full_tb = traceback.format_exc()
                logger.error(f"Technical task failed for {assigned_to}: {e}\nFull traceback:\n{_full_tb}")
                self._cleanup_stale_build_lock(text)
                narrate("Integrity Monitor", f"CRITICAL: Technical task for {assigned_to} failed: {e}")
                narrate("Integrity Monitor", f"FULL TRACEBACK:\n{_full_tb}")
                return {
                    "response": {"text": f"BUILD FAILED: Unhandled error — {e}", "thought_signature": None},
                    "category": category,
                    "assigned_to": assigned_to,
                    "status": "FAILED",
                    "orchestration": orch_data
                }
            finally:
                self._clear_task_scope()

            completion_text = result_dict.get("text", "")
            build_not_ok, _, _ = self._classify_build_completion(completion_text)
            if build_not_ok:
                self._cleanup_stale_build_lock(text)

            _user_hist_msg = text.rsplit("CURRENT_USER_INPUT:", 1)[-1].strip() if "CURRENT_USER_INPUT:" in text else text
            history_mgr.add_message("user", _user_hist_msg)
            history_mgr.add_message("assistant", result_dict.get("text", ""), thought_signature=result_dict.get("thought_signature"))
            return {
                "response": result_dict,
                "category": category,
                "assigned_to": assigned_to,
                "status": "FAILED" if build_not_ok else "COMPLETED",
                "orchestration": orch_data
            }
        
        narrate("Eliza", f"Processing conversational response as {assigned_to}...")
        response_dict = await call_gemini_with_tools(
            prompt=text,
            system_instruction=sys_instr,
            category=category,
            persona_name=assigned_to,
            clear_history=True,
            attachments=attachments,
            history=session_history,
            session_id=session_id
        )
        _user_hist_msg = text.rsplit("CURRENT_USER_INPUT:", 1)[-1].strip() if "CURRENT_USER_INPUT:" in text else text
        history_mgr.add_message("user", _user_hist_msg)
        assistant_text = response_dict.get("text", "")
        history_mgr.add_message("assistant", assistant_text, thought_signature=response_dict.get("thought_signature"))

        # Fire async memory extraction for conversational turns if we know who's talking
        if user_name and user_name.lower() not in ("default", "unknown", ""):
            recent_turns = [
                {"role": "user", "content": text},
                {"role": "assistant", "content": assistant_text}
            ]
            try:
                from memory_system.memory_extractor import extract_and_store_memory
                asyncio.create_task(extract_and_store_memory(
                    user_name=user_name,
                    conversation_turns=recent_turns,
                    session_id=session_id
                ))
            except Exception as e:
                logger.debug(f"Memory extraction task could not be scheduled: {e}")

        return {
            "response": response_dict,
            "category": category,
            "assigned_to": assigned_to,
            "status": "OK",
            "orchestration": orch_data
        }

    async def _execute_task_background(self, task_id: str, text: str, sys_instr: str, category: str, assigned_to: str, orch_data: dict, is_technical: bool, attachments: List[str] = None, session_id: str = "default", repair_chunks: List[str] = None):
        """Asynchronous execution (runs in background)."""
        try:
            result_data = await self._execute_task_direct(text, sys_instr, category, assigned_to, orch_data, is_technical, attachments=attachments, session_id=session_id, repair_chunks=repair_chunks)

            # Determine actual success/failure — _execute_task_direct always returns
            # status "COMPLETED"/"OK" even when the underlying build pipeline returned
            # a "BUILD FAILED: ..." text payload (every failure exit in llm_router.py's
            # build pipeline returns such a dict rather than raising). Blindly trusting
            # the dict-level status here caused failed builds to be reported to the user
            # as "✅ ... has completed the task. BUILD FAILED ..." — a checkmark on a
            # failure. Inspect the actual response text for the failure marker.
            completion_text = result_data.get("response", "")
            # "BUILD WARNING: ... integration failed" is ALSO a failure from the user's
            # perspective — the module was written to disk but esbuild bundling failed,
            # so the module does not actually work. Treating only "BUILD FAILED" as a
            # failure left every "BUILD WARNING" exit falsely reported as "✅ completed".
            # Shared with _execute_task_direct via _classify_build_completion so both
            # paths agree on what counts as a failure.
            _build_not_ok, _build_actually_failed, _build_has_warning = self._classify_build_completion(completion_text)
            if isinstance(completion_text, dict):
                completion_text = completion_text.get("text", str(completion_text))

            self.active_tasks[task_id]["status"] = "FAILED" if _build_not_ok else "COMPLETED"
            self.active_tasks[task_id]["result"] = result_data["response"]
            if _build_not_ok:
                self.active_tasks[task_id]["error"] = completion_text[:2000]

                # CRITICAL: llm_router.py's build pipeline writes a modules/<name>/.building
                # lock file at the start of a build (to stop the Integrity Monitor's
                # run_discovery_and_registration() from racing with in-progress writes) and
                # only removes it AFTER a successful esbuild integration (tools/integration.py).
                # Every "BUILD FAILED: ..." / "BUILD WARNING: ... integration failed" exit
                # path never reaches that point, so the lock file was orphaned on disk —
                # permanently hiding the module from discovery and making
                # repair_orchestrator.py treat it as "still building" forever, even though
                # the task itself already reported failure to the user. Clean it up here so
                # a failed/broken build doesn't leave the module stuck in limbo.
                # (_execute_task_direct already attempts this cleanup itself; calling it
                # again here is a harmless no-op if the lock is already gone.)
                self._cleanup_stale_build_lock(text)

            # Log completion/failure to memory
            try:
                from memory_system.memory_core import MemoryEngine
                engine = MemoryEngine()
                engine.log_persona_activity(
                    name=assigned_to,
                    role=orch_data["persona_details"].get("role", "Specialist"),
                    category=category,
                    module="Background Worker",
                    description=f"{'FAILED' if _build_not_ok else 'COMPLETED'} BACKGROUND TASK: {text[:200]}"
                )
            except Exception:
                pass

            if _build_not_ok:
                narrate("Eliza", f"FAILED: Background task {task_id} ({category}) by {assigned_to} did not complete — {completion_text[:300]}")
            else:
                narrate("Eliza", f"SUCCESS: Background task {task_id} ({category}) completed by {assigned_to}.")
            # Push a chat notification so the frontend can display build completion/failure
            if _build_actually_failed:
                notification_msg = f"❌ {assigned_to} FAILED the {category} task. {completion_text}"
            elif _build_has_warning:
                notification_msg = f"⚠️ {assigned_to} could NOT complete the {category} task — module was written but does not work. {completion_text}"
            else:
                notification_msg = f"✅ {assigned_to} has completed the {category} task. {completion_text if completion_text else 'All files written and module is now active.'}"
            
            # Broadcast to ALL active SSE sessions (not just the originating session)
            # This handles SSE reconnections and session ID mismatches
            notification_payload = {
                "sender": "eliza",
                "text": notification_msg,
                "assigned_to": assigned_to,
            }
            
            # Send to originating session
            if session_id not in self._pending_notifications:
                self._pending_notifications[session_id] = []
            self._pending_notifications[session_id].append(notification_payload)
            
            # Also broadcast to all other active SSE sessions
            for active_session_id in list(self._active_sse_sessions):
                if active_session_id != session_id:
                    if active_session_id not in self._pending_notifications:
                        self._pending_notifications[active_session_id] = []
                    self._pending_notifications[active_session_id].append(notification_payload.copy())
        except asyncio.CancelledError:
            # CancelledError is a BaseException (Python 3.8+), so it is NOT caught by the
            # `except Exception` below. Without this explicit handler, cancelling a build
            # (via stop_task / "never mind" / an update-intent restart) left the
            # modules/<name>/.building lock on disk forever — permanently hiding the
            # module from RepairOrchestrator's monitoring loop. Same cleanup as the
            # Exception path, then re-raise so cancellation semantics are preserved.
            self._cleanup_stale_build_lock(text)
            narrate("Integrity Monitor", f"Task {task_id} was cancelled by user.")
            if session_id not in self._pending_notifications:
                self._pending_notifications[session_id] = []
            self._pending_notifications[session_id].append({
                "sender": "eliza",
                "text": f"⚠️ {assigned_to}'s {category} task was cancelled.",
                "assigned_to": assigned_to,
            })
            raise
        except Exception as e:
            logger.error(f"Background task {task_id} failed: {e}")
            self.active_tasks[task_id]["status"] = "FAILED"
            self.active_tasks[task_id]["error"] = str(e)
            # Same stale-lock problem as the BUILD FAILED/WARNING text path above:
            # an unhandled exception here previously left modules/<name>/.building
            # orphaned on disk, permanently hiding the module from
            # repair_orchestrator.py's monitoring loop.
            self._cleanup_stale_build_lock(text)
            narrate("Integrity Monitor", f"CRITICAL: Background task {task_id} failed for {assigned_to}: {str(e)}")
            if session_id not in self._pending_notifications:
                self._pending_notifications[session_id] = []
            self._pending_notifications[session_id].append({
                "sender": "eliza",
                "text": f"❌ {assigned_to}'s {category} task failed: {str(e)[:500]}",
                "assigned_to": assigned_to,
            })
        finally:
            if task_id in self._background_tasks:
                del self._background_tasks[task_id]

    async def stop_task(self, task_id: str):
        """Manually cancels an active background task."""
        if task_id in self._background_tasks:
            task = self._background_tasks[task_id]
            task.cancel()
            self.active_tasks[task_id]["status"] = "STOPPED"
            return True
        return False

    def _find_target_task(self, text_lower: str, status_filter: str = "IN_PROGRESS") -> tuple:
        """
        Find a specific active task by matching persona name words from the user's message.
        Returns (task_id, task_info) or (None, None).
        Falls back to the single active task when only one exists.
        If multiple tasks are active and none match, returns (None, None) so the caller
        can ask the user to clarify.
        """
        active = {tid: info for tid, info in self.active_tasks.items()
                  if info.get("status") == status_filter}
        if not active:
            return None, None

        # Try to match by persona name — split "Marcus Hale" → ["marcus", "hale"]
        for tid, info in active.items():
            assigned = info.get("assigned_to", "").lower().replace("_", " ")
            name_parts = [p for p in assigned.split() if len(p) > 2]
            if any(part in text_lower for part in name_parts):
                return tid, info

        # Also match by category keyword (e.g. "stop web", "stop video", "stop build")
        for tid, info in active.items():
            cat = info.get("category", "").lower().replace("_", " ")
            cat_parts = [p for p in cat.split() if len(p) > 2]
            if any(part in text_lower for part in cat_parts):
                return tid, info

        # Single task — unambiguous, return it
        if len(active) == 1:
            tid = list(active.keys())[0]
            return tid, active[tid]

        # Multiple tasks, no match — caller must handle ambiguity
        return None, None

    def _summarize_active_tasks(self) -> str:
        """Returns a human-readable list of all currently running tasks."""
        running = {tid: info for tid, info in self.active_tasks.items()
                   if info.get("status") in ("IN_PROGRESS", "RUNNING_DAEMON")}
        if not running:
            return "No tasks are currently running."
        lines = []
        for tid, info in running.items():
            label = "Daemon" if info.get("status") == "RUNNING_DAEMON" else "Build"
            lines.append(f"• [{label}] {info.get('assigned_to', 'Unknown')} — {info.get('category', '?')} (id: {tid[:8]})")
        return "Currently running:\n" + "\n".join(lines)

    async def _rowan_repair_planning(self, task: str, category: str, user_name: str = "default") -> str:
        """
        Rowan Hale planning pass for repair/patch tasks.
        Traces root cause, maps file impacts, and produces a RepairPlan.
        Returns the plan text to be injected into the executor's prompt.
        For large tasks, splits into chunks to avoid truncation.
        """
        from core.llm_client import call_llm_async

        # Extract module name from task text
        module_name = self._extract_module_name(task)
        if not module_name:
            module_name = "unknown module"

        narrate("Rowan Hale", f"Initiating repair planning for '{module_name}'...")

        # Build Rowan's system instruction
        rowan_system = (
            "You are Rowan Hale, System Architect. You produce RepairPlans, not code.\n"
            "Your job: trace the root cause, map file impacts, and write a repair plan.\n"
            "NEVER write code. NEVER modify files. Output ONLY the RepairPlan.\n\n"
            "REPAIR PLAN STRUCTURE:\n"
            "1. Root cause: what specifically failed and why (with file paths and line numbers if possible)\n"
            "2. File impact list: every file that must change, with the specific invariant to restore\n"
            "3. Deterministic repair match: which existing deterministic_repairs.json entry applies, or whether a new one must be added\n"
            "4. Validation checklist: what Mira Kessler must verify after repair\n"
            "5. Cross-file invariants: any invariants that span multiple files\n\n"
            "Output format:\n"
            "### REPAIR PLAN ###\n"
            "ROOT CAUSE: ...\n"
            "FILE IMPACTS:\n"
            "- file1: what to fix\n"
            "- file2: what to fix\n"
            "DETERMINISTIC MATCH: ...\n"
            "VALIDATION CHECKLIST:\n"
            "- check1\n"
            "- check2\n"
            "CROSS-FILE INVARIANTS: ...\n"
            "### END REPAIR PLAN ###"
        )

        # Split large tasks into chunks to avoid truncation
        # If task is > 3000 chars, split by bug markers (BUG-XX or ### headings)
        task_chunks = []
        if len(task) > 3000:
            # Try to split by BUG-XX markers first
            bug_sections = re.split(r'(?=\*\*BUG-\d+)', task)
            if len(bug_sections) > 1:
                # Group bugs into chunks of ~3000 chars each
                current_chunk = ""
                for section in bug_sections:
                    if len(current_chunk) + len(section) > 3000 and current_chunk:
                        task_chunks.append(current_chunk)
                        current_chunk = section
                    else:
                        current_chunk += section
                if current_chunk:
                    task_chunks.append(current_chunk)
            else:
                # Fall back to splitting by ### headings
                heading_sections = re.split(r'(?=###)', task)
                current_chunk = ""
                for section in heading_sections:
                    if len(current_chunk) + len(section) > 3000 and current_chunk:
                        task_chunks.append(current_chunk)
                        current_chunk = section
                    else:
                        current_chunk += section
                if current_chunk:
                    task_chunks.append(current_chunk)

        # If no chunks were created or task is small, process as single chunk
        if not task_chunks:
            task_chunks = [task]

        # Process each chunk
        all_plans = []
        for i, chunk in enumerate(task_chunks):
            if len(task_chunks) > 1:
                narrate("Rowan Hale", f"Planning chunk {i+1}/{len(task_chunks)}...")

            # Build Rowan's prompt
            rowan_prompt = (
                f"REPAIR TASK for module '{module_name}':\n\n"
                f"{chunk}\n\n"
                f"Analyze this repair request and produce a RepairPlan following the structure above.\n"
                f"Focus on root cause analysis and file impacts. Do NOT write code."
            )

            try:
                # Call Rowan Hale using the planning model (Qwen Max for architecture/planning)
                # Use 16k token limit per chunk to avoid truncation on complex repair plans
                from core.toolset import AVAILABLE_TOOLS
                result = await call_llm_async(
                    model_name=self.config.MODEL_QWEN_MAX,
                    prompt=rowan_prompt,
                    system_instruction=rowan_system,
                    persona_name="Rowan Hale",
                    history=None,
                    max_tokens=65536,
                    disable_search=True,
                    tools=AVAILABLE_TOOLS,
                    session_id="rowan_repair_planning"
                )

                repair_plan = result.get("text", "").strip()
                if repair_plan:
                    all_plans.append(repair_plan)
                    if len(task_chunks) > 1:
                        narrate("Rowan Hale", f"Chunk {i+1} analyzed ({len(repair_plan)} chars)")
                else:
                    narrate("Rowan Hale", f"Warning: Empty RepairPlan for chunk {i+1}")
            except Exception as e:
                narrate("Rowan Hale", f"Repair planning failed for chunk {i+1}: {e}")
                logger.error(f"Rowan repair planning failed: {e}")

        if all_plans:
            combined_plan = "\n\n".join(all_plans)
            narrate("Rowan Hale", f"RepairPlan generated for '{module_name}' ({len(combined_plan)} chars)")
            return combined_plan
        else:
            narrate("Rowan Hale", f"Warning: Empty RepairPlan for '{module_name}' — proceeding without plan")
            return ""

    async def _handle_surgical_repair(self, task: str, attachments: List[str] = None) -> Dict[str, Any]:
        """
        Handles surgical repair requests — precise fixes to specific bugs with file/line context.
        Routes to Marcus Hale with surgical repair protocol.
        """
        
        # Extract file and line information from the task
        file_pattern = r'(?:file|in)\s+[\'"]?([\w\\/.]+\.py|[\w\\/.]+\.tsx|[\w\\/.]+\.ts|[\w\\/.]+\.js)[\'"]?'
        line_pattern = r'line\s+(\d+)'
        
        files_found = re.findall(file_pattern, task, re.IGNORECASE)
        lines_found = re.findall(line_pattern, task, re.IGNORECASE)
        
        # Build surgical repair prompt
        repair_prompt = "SURGICAL REPAIR REQUEST — PRECISION FIX REQUIRED:\n\n"
        repair_prompt += f"USER TASK: {task}\n\n"
        
        if files_found:
            repair_prompt += f"TARGET FILES: {', '.join(set(files_found))}\n"
        if lines_found:
            repair_prompt += f"TARGET LINES: {', '.join(set(lines_found))}\n"
        
        repair_prompt += (
            "\nSURGICAL REPAIR PROTOCOL — MANDATORY STEPS:\n"
            "1. Use FS_READ_FILE to read the EXACT files mentioned (or search for them if paths are relative)\n"
            "2. Identify the BUG at the specified lines (or search for the error pattern)\n"
            "3. Use FS_WRITE_FILE to write ONLY the targeted fix — preserve all other code byte-for-byte\n"
            "4. If the fix is in a module's index.tsx or styles.css: call RUN_BUILD_SCRIPT(module_name=<module>)\n"
            "5. If the fix is in backend core (llm_router.py, orchestrator.py, etc.): NO rebuild needed\n"
            "\nPRECISION RULES:\n"
            "- DO NOT rewrite entire files — copy existing content and change ONLY the bug\n"
            "- DO NOT add new features or refactor surrounding code\n"
            "- DO NOT modify .env, module.json, or dependencies unless the bug specifically requires it\n"
            "- If multiple files need fixing, fix them one at a time with surgical precision\n"
            "\nREPORT BACK:\n"
            "After the fix, provide:\n"
            "- File(s) modified with exact line numbers\n"
            "- What was broken and how you fixed it\n"
            "- Whether a rebuild was needed\n"
        )
        
        # Route to Marcus Hale (Build Specialist) with surgical repair category
        orch_data = self._get_orchestration_data(repair_prompt, "patch")
        persona = orch_data["persona_details"]
        assigned_to = orch_data["assigned_to"]
        
        sys_instr = self._build_system_instruction(persona, "patch", is_technical=True)
        
        narrate("Eliza", f"Routing surgical repair to {assigned_to} with precision fix protocol")
        
        return await self._execute_task_direct(
            repair_prompt, sys_instr, "patch", assigned_to, orch_data, 
            is_technical=True, attachments=attachments, session_id="surgical_repair"
        )

    def _build_pipeline_persona_instruction(self, persona_id: str, fallback_name: str, fallback_role: str, task_text: str, user_name: str = "default") -> str:
        """Builds a pipeline stage's system instruction from that persona's OWN profile.
        Every stage of the repair pipeline must run under its own contract — reusing the
        delegated persona's instruction made Marcus/Mira quote the planner's constraints
        and made Eliza obey Rowan's 'NEVER WRITE CODE' rule."""
        try:
            p = self.delegation.loader.get_persona(persona_id)
            if p:
                details = p.to_dict() if hasattr(p, "to_dict") else vars(p)
            else:
                details = {"name": fallback_name, "role": fallback_role, "domain": "system repair"}
            return self._build_system_instruction(details, "repair", True, user_name=user_name, task_text=task_text)
        except Exception as _pi_e:
            logger.warning(f"Could not build instruction for '{persona_id}' ({_pi_e}) — falling back to base instruction.")
            return self._build_system_instruction({"name": fallback_name, "role": fallback_role}, "repair", True, user_name=user_name, task_text=task_text)

    async def _execute_repair_pipeline(self, text: str, sys_instr: str, assigned_to: str, orch_data: dict, is_technical: bool, attachments: List[str] = None, session_id: str = "default", user_name: str = "default") -> Dict[str, Any]:
        """
        4-stage repair pipeline:
        1. Rowan Hale: Creates a detailed repair plan identifying what's broken
        2. Marcus Hale: Validates the plan is surgical (no rewrites)
        3. Eliza: Executes the repair — targeted file edits only
        4. Mira Kessler: Validates the repair worked
        """
        from memory_system.history_manager import get_history_manager
        history_mgr = get_history_manager(session_id)
        session_history = history_mgr.get_history()

        narrate("Eliza", "Starting 4-stage repair pipeline...")

        # Stage 1: Rowan Hale creates the repair plan
        narrate("Eliza", "Stage 1/4: Rowan Hale analyzing and creating repair plan...")
        rowan_plan = await call_gemini_with_tools(
            prompt=text,
            system_instruction=sys_instr,
            category="repair",
            persona_name="Rowan Hale",
            clear_history=True,
            attachments=attachments,
            history=session_history,
            session_id=session_id
        )
        plan_text = rowan_plan.get("text", "")

        # Stage 2: Marcus Hale validates the plan — under HIS OWN contract, not Rowan's
        narrate("Eliza", "Stage 2/4: Marcus Hale validating repair plan...")
        marcus_sys_instr = self._build_pipeline_persona_instruction("marcus_hale", "Marcus Hale", "System Architect", text, user_name=user_name)
        plan_validation_prompt = f"REPAIR PLAN TO VALIDATE:\n\n{plan_text}\n\nValidate this repair plan. Confirm it is:\n1. Surgical (only fixes what's broken)\n2. Does NOT create new modules or rewrite entire files\n3. Identifies the root cause correctly\n4. Has a clear execution path\n\nIf the plan is valid, confirm it. If not, provide corrections."
        marcus_validation = await call_gemini_with_tools(
            prompt=plan_validation_prompt,
            system_instruction=marcus_sys_instr,
            category="repair",
            persona_name="Marcus Hale",
            clear_history=False,
            history=session_history,
            session_id=session_id
        )
        validation_text = marcus_validation.get("text", "")

        # Stage 3: Eliza executes the repair
        # CRITICAL: Eliza must run under HER OWN persona contract, not Rowan's.
        # Rowan's profile says "NEVER WRITE CODE. You produce plans, not files" —
        # reusing sys_instr (built for the delegated planner persona) here made
        # the execution stage obey the planner contract and emit a report instead
        # of writing files.
        narrate("Eliza", "Stage 3/4: Eliza executing repair...")

        # Platform-level repair scope: no module lock, so the file guard permits
        # writes to core system files (backend/build.py, backend/core/*.py, etc.)
        self._set_task_scope("repair", text)

        # Always grant platform scope in Stage 3: this pipeline only runs for repairs,
        # and any module-locked or unscoped repair falls through to the SURGICAL
        # protocol that forbids core-file writes, turning the stage into a report.
        # (Previously only fired when no module was detected, so repairs that named
        # a module still got blocked from writing the core files being repaired.)
        task_scope.set_task_scope("repair", "platform")
        narrate("Eliza", "Stage 3 platform repair scope — core file writes authorized.")

        try:
            eliza_sys_instr = self._build_pipeline_persona_instruction("eliza", "Eliza", "Executive Orchestrator", text, user_name=user_name)
        except Exception as _eliza_instr_e:
            logger.warning(f"Could not build Eliza-specific instruction ({_eliza_instr_e}) — falling back to Rowan's instruction plus execution mandate.")
            eliza_sys_instr = sys_instr

        execution_mandate = (
            "\n\n### EXECUTION MANDATE (STAGE 3 — ELIZA) ###\n"
            "You are ELIZA, the executor. Rowan plans and Marcus validates — your ONLY job is to APPLY the repair to disk.\n"
            "- You MUST use FS_READ_FILE to inspect the target files, then FS_WRITE_FILE to apply the change.\n"
            "- Do NOT produce another plan, report, or proposal. Do NOT ask whether to proceed. PROCEED.\n"
            "- Write the changed file content in full via FS_WRITE_FILE, with only the planned change applied.\n"
            "- The repair plan below is FINAL — Marcus has already validated it. Execute it exactly.\n"
            "- Only change what the plan specifies. Do NOT rewrite unrelated code or create new modules.\n"
            "### END EXECUTION MANDATE ###"
        )

        try:
            eliza_execution = await call_gemini_with_tools(
                prompt=f"REPAIR PLAN:\n\n{plan_text}\n\nMARCUS VALIDATION:\n\n{validation_text}\n\n{execution_mandate}",
                system_instruction=eliza_sys_instr,
                category="repair",
                persona_name="Eliza",
                clear_history=False,
                history=session_history,
                session_id=session_id
            )
        finally:
            self._clear_task_scope()
        execution_text = eliza_execution.get("text", "")

        # Stage 4: Mira Kessler validates the repair — under HER OWN contract
        narrate("Eliza", "Stage 4/4: Mira Kessler validating repair...")
        mira_sys_instr = self._build_pipeline_persona_instruction("mira_kessler", "Dr. Mira Kessler", "Validation Specialist", text, user_name=user_name)
        validation_check_prompt = f"REPAIR EXECUTION:\n\n{execution_text}\n\nValidate this repair. Confirm:\n1. The fix was applied correctly\n2. No unrelated code was modified\n3. The root cause was addressed\n4. No new issues were introduced\n\nReport PASS or FAIL with details."
        mira_validation = await call_gemini_with_tools(
            prompt=validation_check_prompt,
            system_instruction=mira_sys_instr,
            category="repair",
            persona_name="Dr. Mira Kessler",
            clear_history=False,
            history=session_history,
            session_id=session_id
        )
        final_validation = mira_validation.get("text", "")

        # Save the full repair session to history
        _user_hist_msg = text.rsplit("CURRENT_USER_INPUT:", 1)[-1].strip() if "CURRENT_USER_INPUT:" in text else text
        history_mgr.add_message("user", _user_hist_msg)
        history_mgr.add_message("assistant", execution_text, thought_signature=final_validation)

        narrate("Eliza", "Repair pipeline complete.")

        return {
            "response": {
                "text": f"## Repair Pipeline Complete\n\n### Rowan's Plan:\n{plan_text}\n\n### Marcus's Validation:\n{validation_text}\n\n### Eliza's Execution:\n{execution_text}\n\n### Mira's Final Validation:\n{final_validation}",
                "thought_signature": final_validation
            },
            "category": "repair",
            "assigned_to": "Repair Pipeline",
            "status": "COMPLETED",
            "orchestration": orch_data
        }

    async def _run_diagnostic_analysis(self, task: str, attachments: List[str] = None) -> Dict[str, Any]:
        """
        Runs diagnostic analysis — identifies bugs with file/line numbers and reports back.
        Read-only analysis, no modifications.

        GROUNDING: A deterministic pre-scan (SCAN_MODULE + file inventory) is run
        BEFORE the LLM call and injected into the prompt as verified evidence. The
        model must base every file:line claim on content it actually read via tools
        or on this injected evidence — never from memory or imagination.
        """
        # ── DETERMINISTIC PRE-SCAN: gather verified evidence before the LLM runs ──
        # Reset the read tracker so this run's grounding gate reflects ONLY what
        # THIS diagnostic session actually read (stale reads from a previous
        # session would otherwise let fabricated claims pass the gate).
        try:
            from core.read_tracker import reset_session
            reset_session("diagnostic_analysis")
        except Exception:
            pass
        prescan_evidence = ""
        try:
            from core.toolset import SCAN_MODULE, FS_LIST_DIR
            scan_result = SCAN_MODULE()
            module_listing = FS_LIST_DIR("backend/modules")
            core_listing = FS_LIST_DIR("backend/core")
            _pattern_evidence = self._scan_pattern_evidence()
            prescan_evidence = (
                "\n\n=== VERIFIED SYSTEM EVIDENCE (deterministic scan — ground truth) ===\n"
                f"SCAN_MODULE output:\n{scan_result}\n\n"
                f"backend/modules/ contents: {module_listing}\n"
                f"backend/core/ contents: {core_listing}\n\n"
                f"{_pattern_evidence}"
                "=== END VERIFIED EVIDENCE ===\n\n"
                "GROUNDING RULE: Every file path and line number you report MUST come from "
                "content you actually read with FS_READ_FILE / FS_SEARCH_IN_FILE / FS_GREP, "
                "or from the verified evidence above. NEVER cite a file:line you have not "
                "read in this session. If you cannot verify a claim by reading the file, "
                "do NOT report it. An unverified bug report is worse than no report.\n\n"
                "EVIDENCE RULE: Every bug claim MUST include an EVIDENCE line quoting the "
                "EXACT code text from the file (verbatim, as you read it). Claims without a "
                "quoted evidence snippet will be rejected by the verification gate. Do NOT "
                "count or estimate line numbers — copy them from FS_GREP/FS_READ_FILE_LINES "
                "output or from the verified evidence scan above.\n"
            )
            narrate("Eliza", "Deterministic pre-scan complete — evidence injected into diagnostic prompt.")
        except Exception as _prescan_e:
            logger.warning(f"Pre-scan failed ({_prescan_e}) — diagnostic will rely on LLM tool use only.")

        analysis_prompt = (
            f"DIAGNOSTIC ANALYSIS REQUEST — READ-ONLY REPORT:\n\n"
            f"USER TASK: {task}\n\n"
            "ANALYSIS PROTOCOL — MANDATORY OUTPUT FORMAT:\n"
            "You are performing a READ-ONLY diagnostic analysis. DO NOT modify any files.\n\n"
            "1. SCAN THE SYSTEM (MANDATORY — you must actually read files):\n"
            "   - Use SCAN_MODULE to get a deterministic defect scan of all modules\n"
            "   - Use FS_LIST_DIR to explore backend/, modules/, and relevant directories\n"
            "   - Use FS_READ_FILE / FS_READ_FILE_LINES to read files that may contain bugs\n"
            "   - Use FS_GREP to trace where functions/variables/endpoints are defined and used\n"
            "   - Look for: syntax errors, logic bugs, missing imports, broken references, type mismatches\n\n"
            "2. IDENTIFY BUGS WITH PRECISION:\n"
            "   For each bug found, report:\n"
            "   - **File**: Full path (e.g., backend/llm_router.py)\n"
            "   - **Line**: Exact line number (only if you READ that line)\n"
            "   - **Bug Type**: Syntax error, logic error, missing import, broken reference, etc.\n"
            "   - **Description**: What's broken and why (quote the actual code you read)\n"
            "   - **Severity**: Critical / High / Medium / Low\n"
            "   - **Suggested Fix**: How to fix it (but DO NOT apply the fix)\n\n"
            "3. OUTPUT FORMAT:\n"
            "   ```\n"
            "   BUG REPORT:\n"
            "   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
            "   Bug #1:\n"
            "   File: backend/llm_router.py:<line>\n"
            "   Type: <bug type>\n"
            "   Description: <what's broken, quoting the code you read>\n"
            "   Severity: Critical / High / Medium / Low\n"
            "   Suggested Fix: <how to fix>\n"
            "   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
            "   ```\n\n"
            "4. SCOPE:\n"
            "   - If the user mentions a specific module, focus on that module\n"
            "   - If the user says 'system' or 'all', scan backend core files\n"
            "   - Prioritize Critical and High severity bugs\n"
            "   - If no bugs found, report: 'No bugs detected in the specified scope.'\n"
            "   - NEVER invent file paths, line numbers, or function names you have not read\n"
        )

        if prescan_evidence:
            analysis_prompt += prescan_evidence

        orch_data = self._get_orchestration_data(analysis_prompt, "system")
        persona = orch_data["persona_details"]
        assigned_to = orch_data["assigned_to"]

        sys_instr = self._build_system_instruction(persona, "system", is_technical=True)

        narrate("Eliza", f"Running diagnostic analysis via {assigned_to} (read-only)")

        result = await self._execute_task_direct(
            analysis_prompt, sys_instr, "system", assigned_to, orch_data,
            is_technical=True, attachments=attachments, session_id="diagnostic_analysis"
        )

        # ── VERIFICATION GATE: reject reports citing files/lines that don't exist,
        # lines never read this session, or evidence snippets not found in the file ──
        try:
            report_text = result.get("response", {}).get("text", "")
            if report_text:
                _verified, _unverified = self._verify_bug_report_claims(report_text, session_id="diagnostic_analysis")
                _total_claims = _verified + len(_unverified)
                _accuracy = round(100 * _verified / _total_claims) if _total_claims else 100
                if _unverified:
                    _unverified_block = "\n".join(f"- {_u}" for _u in _unverified[:15])
                    result["response"]["text"] = (
                        f"{report_text}\n\n"
                        f"=== GROUNDING VERIFICATION: {_verified}/{_total_claims} claims verified ({_accuracy}% accurate) ===\n"
                        f"=== REJECTED CLAIMS ({len(_unverified)}) ===\n"
                        f"{_unverified_block}\n"
                        "These claims were rejected by the verification gate because the cited "
                        "file/line could not be confirmed, the line was never read this session, "
                        "or the quoted evidence snippet does not exist in the file. Do not act on them.\n"
                    )
                    narrate("Dr. Mira Kessler", f"Verification gate: {_verified}/{_total_claims} claims verified, {len(_unverified)} rejected in diagnostic report.")
                else:
                    narrate("Dr. Mira Kessler", f"Verification gate: all {_verified} claim(s) verified ({_accuracy}% accurate).")
        except Exception as _vg_e:
            logger.warning(f"Diagnostic verification gate failed: {_vg_e}")

        return result

    def _scan_pattern_evidence(self) -> str:
        """Runs deterministic pattern scans over backend core files and returns a
        verified evidence block with EXACT line numbers. Injected into the
        diagnostic prompt so the model reports from ground-truth line lists
        instead of counting lines itself (the source of fabricated line numbers).
        Returns "" on failure — the prompt then relies on tool reads only."""
        import os
        from pathlib import Path as _Path
        try:
            project_root = str(self.config.PROJECT_ROOT)
            scan_dirs = [
                os.path.join(project_root, "backend", "core"),
                os.path.join(project_root, "backend", "tools"),
                os.path.join(project_root, "backend"),
            ]
            skip_dirs = {"__pycache__", "venv", "node_modules", ".git", "build", "modules", "static", "frontend", "eliza"}
            files = []
            for d in scan_dirs:
                if not os.path.isdir(d):
                    continue
                for entry in sorted(os.listdir(d)):
                    full = os.path.join(d, entry)
                    if os.path.isfile(full) and entry.endswith(".py") and entry not in ("build.py",):
                        files.append(full)
                    elif os.path.isfile(full) and entry == "build.py" and d.endswith("backend"):
                        files.append(full)
            # Deterministic pattern set — each emits exact file:line hits
            patterns = [
                ("SILENT_EXCEPT (except Exception: pass/continue)",
                 re.compile(r'except[^\n]*:\s*\n\s*(pass|continue)\b')),
                ("TODO/FIXME/HACK markers",
                 re.compile(r'#\s*(TODO|FIXME|HACK|XXX)\b')),
                ("Hardcoded coordinates (lat/lon literals)",
                 re.compile(r'\b(39\.8283|-98\.5795)\b')),
                ("Bare except with no handler",
                 re.compile(r'except\s*:\s*\n\s*pass\b')),
            ]
            max_hits_per_pattern = 40
            out = ["--- DETERMINISTIC PATTERN SCAN (exact line numbers — copy from here, do not count) ---"]
            for label, rx in patterns:
                hits = []
                for f in files:
                    try:
                        with open(f, "r", encoding="utf-8", errors="ignore") as fh:
                            content = fh.read()
                        for m in rx.finditer(content):
                            line_no = content.count("\n", 0, m.start()) + 1
                            rel = os.path.relpath(f, project_root).replace("\\", "/")
                            hits.append(f"{rel}:{line_no}")
                            if len(hits) >= max_hits_per_pattern:
                                break
                        if len(hits) >= max_hits_per_pattern:
                            break
                    except Exception:
                        continue
                out.append(f"[{label}] {len(hits)} hit(s):")
                for h in hits:
                    out.append(f"  {h}")
                out.append("")
            out.append("--- END PATTERN SCAN ---")
            return "\n".join(out) + "\n\n"
        except Exception as _pe:
            logger.warning(f"Pattern evidence scan failed: {_pe}")
            return ""

    def _verify_bug_report_claims(self, report_text: str, session_id: str = None) -> tuple:
        """Checks every 'file.py:LINE' or 'file.py' claim in a bug report against disk,
        the read history (what the model actually read via tools this session), AND
        the quoted evidence snippet (SNIPPET GATE — the code text the claim cites must
        actually exist near the cited line). Returns (verified_count, unverified_list)."""
        import os
        from pathlib import Path as _Path
        project_root = str(self.config.PROJECT_ROOT)
        verified = 0
        unverified = []
        # Match patterns like backend/llm_router.py:18506 or backend/core/llm_client.py
        claim_pattern = re.compile(r'((?:backend|frontend)[\w/\\.-]*\.(?:py|tsx|ts|js|jsx|json|html|md|css))(?::(\d+))?')
        # Evidence block pattern: an EVIDENCE: line quoting the exact code the claim cites
        evidence_pattern = re.compile(r'EVIDENCE\s*:\s*(.+)', re.IGNORECASE)
        # Build a map of file -> list of (line_no, evidence_snippet) quoted in the report
        file_evidence = {}
        for em in evidence_pattern.finditer(report_text):
            # Find the nearest preceding file claim to associate this evidence with it
            preceding = None
            for cm in claim_pattern.finditer(report_text):
                if cm.start() < em.start():
                    preceding = cm
                else:
                    break
            if preceding:
                rel_path = preceding.group(1).replace('\\', '/')
                snippet = em.group(1).strip().strip('`"\'')
                if len(snippet) >= 8:
                    file_evidence.setdefault(rel_path, []).append(snippet)
        seen = set()
        for m in claim_pattern.finditer(report_text):
            rel_path = m.group(1).replace('\\', '/')
            line_no = m.group(2)
            key = (rel_path, line_no)
            if key in seen:
                continue
            seen.add(key)
            full_path = os.path.join(project_root, rel_path)
            if not os.path.exists(full_path):
                unverified.append(f"{rel_path} — file does not exist")
                continue
            if line_no:
                try:
                    with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                        file_lines = f.readlines()
                    total_lines = len(file_lines)
                    if int(line_no) > total_lines:
                        unverified.append(f"{rel_path}:{line_no} — line exceeds file length ({total_lines} lines)")
                        continue
                    # SNIPPET GATE: if the report quotes evidence for this file, the
                    # snippet must actually appear in the file (within a window around
                    # the cited line, or anywhere in the file if no line is cited).
                    # A snippet that doesn't exist = fabricated evidence = reject.
                    snippets = file_evidence.get(rel_path, [])
                    if snippets:
                        claimed_line = int(line_no)
                        window = 15  # lines of tolerance around the cited line
                        snippet_found = False
                        for snip in snippets:
                            for idx, content_line in enumerate(file_lines):
                                if snip.strip() and snip.strip() in content_line:
                                    if line_no is None or abs(idx + 1 - claimed_line) <= window:
                                        snippet_found = True
                                        break
                            if snippet_found:
                                break
                        if not snippet_found:
                            unverified.append(
                                f"{rel_path}:{line_no} — quoted evidence snippet not found in file "
                                f"(fabricated or wrong line): {snippets[0][:60]!r}"
                            )
                            continue
                except Exception:
                    pass
                # READ-BEFORE-CLAIM GATE: if we have a session read history, require
                # that the model actually read the cited line (or the whole file)
                # before citing it. A claim about an unread line is ungrounded.
                if session_id:
                    try:
                        from core.read_tracker import cover_range
                        if not cover_range(session_id, rel_path, int(line_no)):
                            unverified.append(f"{rel_path}:{line_no} — cited but never read in this session (ungrounded)")
                            continue
                    except Exception:
                        pass
            verified += 1
        return verified, unverified

    def _get_orchestration_data(self, task: str, category: str) -> Dict[str, Any]:
        """Maps a category to persona details and instructions (Logic from TaskOrchestrator)."""
        category_clean = category.lower().strip()
        delegation_result = self.delegation.delegate(category)
        
        if isinstance(delegation_result, dict) and "delegate_to" in delegation_result:
            persona_key = delegation_result.get("delegate_to")
            persona = self.delegation.loader.get_persona(persona_key)
            
            persona_details = {}
            if hasattr(persona, "to_dict"):
                persona_details = persona.to_dict()
            elif hasattr(persona, "__dict__"):
                persona_details = {k: v for k, v in vars(persona).items() if not k.startswith('_')}
            else:
                persona_details = {"name": str(persona)}

            response = {
                "task": task,
                "category": category_clean,
                "assigned_to": persona.name if hasattr(persona, "name") else str(persona),
                "persona_details": persona_details
            }
            
            if "rules" in delegation_result:
                response["rules"] = delegation_result["rules"]
            if "instructions" in delegation_result:
                response["instructions"] = delegation_result["instructions"]
                
            return response

        persona = delegation_result
        persona_details = {}
        if hasattr(persona, "to_dict"):
            persona_details = persona.to_dict()
        elif hasattr(persona, "__dict__"):
            persona_details = {k: v for k, v in vars(persona).items() if not k.startswith('_')}
        else:
            persona_details = {"name": str(persona)}

        return {
            "task": task,
            "category": category_clean,
            "assigned_to": persona.name if hasattr(persona, "name") else str(persona),
            "persona_details": persona_details
        }

    def _build_system_instruction(self, persona: dict, category: str, is_technical: bool, user_name: str = "default", task_text: str = None) -> str:
        """Constructs the persona-specific instructions for the LLM."""
        name = persona.get('name', 'Eliza')
        role = persona.get('role') or persona.get('description', 'AI Assistant')
        domain = persona.get('domain', 'general expertise')
        
        # Load Platform Rules, Reference Links, and Cross-Department Insights
        # Only injected for technical tasks — conversational calls don't need these heavy payloads
        resources_info = ""
        if is_technical:
            try:
                rules_path = os.path.join(self.config.PROJECT_ROOT, "backend", "resources", "rules.md")
                if os.path.exists(rules_path):
                    with open(rules_path, "r", encoding="utf-8") as f:
                        resources_info += f"\n\n### PLATFORM RULES ###\n{f.read()}\n"

                ref_links_path = persona.get("system_resources_path") or os.path.join(
                    self.config.PROJECT_ROOT, "backend", "resources", "reference_links"
                )
                if os.path.exists(ref_links_path):
                    with open(ref_links_path, "r", encoding="utf-8") as f:
                        resources_info += f"\n\n### AUTHORITATIVE REFERENCE LINKS ###\n{f.read()}\n"

            except Exception as e:
                logger.error(f"Failed to load resources: {e}")

        # Cross-department insights injected for all tasks but capped at 3 for chat
        try:
            from memory_system.memory_core import MemoryEngine
            engine = MemoryEngine()
            insight_limit = 5 if is_technical else 2
            insights = engine.get_insights(target_department=domain, limit=insight_limit)
            if insights:
                resources_info += "\n### SHARED CROSS-DEPARTMENT INSIGHTS ###\n"
                for ins in insights:
                    resources_info += f"- [From {ins['source_department']}]: {ins['content']}\n"
        except Exception as e:
            logger.error(f"Failed to load insights: {e}")

        # Persistent memory — person context + platform vision, injected for ALL tasks
        try:
            from memory_system.memory_core import MemoryEngine
            engine = MemoryEngine()
            memory_block = ""

            # Who is this person? Load their full context if we know them
            known_user = user_name if (user_name and user_name.lower() not in ("default", "unknown", "")) else None

            # Fallback: load legacy family_profiles for backwards compatibility
            legacy_profiles = engine.retrieve_context("family_profiles", limit=20)

            if known_user:
                person_ctx = engine.get_full_person_context(known_user)
                if person_ctx:
                    memory_block += f"\n### YOUR MEMORY OF THIS PERSON ###\n{person_ctx}\n"
            elif legacy_profiles:
                memory_block += "\n### KNOWN PEOPLE (from records) ###\n"
                memory_block += "You KNOW these people. Do NOT claim ignorance if they are listed here:\n"
                for p in legacy_profiles:
                    memory_block += f"- {p['relation']}: {p['detail']}\n"

            # Platform vision — always inject so Eliza understands the bigger picture
            vision_entries = engine.get_platform_vision()
            if vision_entries:
                memory_block += "\n### PLATFORM VISION (Jim's documented vision) ###\n"
                memory_block += "This is what the platform is building toward. Reference this when relevant:\n"
                for v in vision_entries:
                    memory_block += f"[{v['category']}]: {v['content']}\n"

            if memory_block:
                resources_info += memory_block + "##################################################\n"
        except Exception as e:
            logger.error(f"Failed to load persistent memory: {e}")

        # Inject full persona profile (contracts, domain expertise, creativity rules)
        # Persona.to_dict() uses 'system_prompt'; raw markdown registry uses 'full_content' — check both.
        persona_profile = persona.get("full_content", "") or persona.get("system_prompt", "")
        # Token optimization: routine (non-technical) calls get a condensed persona
        # profile instead of the full multi-KB contract. Technical builds keep the
        # full profile because contracts matter there.
        if persona_profile and not is_technical and len(persona_profile) > 3000:
            persona_profile = persona_profile[:3000] + "\n...(condensed for routine call)"
        persona_section = f"\n\n### YOUR PERSONA PROFILE ###\n{persona_profile}\n" if persona_profile else ""

        # Persona.to_dict() stores tone/style in 'style'; raw markdown registry stores it in 'personality'.
        personality_str = persona.get('style') or persona.get('personality') or 'Professional and direct.'

        base_instr = (
            f"You are {name}, {role}. "
            f"Personality: {personality_str} "
            f"CREATIVITY: You possess a deep sense of creativity within your domain of {domain}. "
            "Apply innovative thinking, aesthetic excellence, and creative problem-solving to all tasks while remaining strictly within your functional boundaries. "
            f"{persona_section}"
            f"{resources_info}"
        )

        if is_technical:
            tool_instructions = (
                "\n\n### AVAILABLE TOOLS ###\n"
                "You have access to native tool-calling. The system will automatically execute tool calls when you request them.\n\n"
                "**FILE SYSTEM TOOLS:**\n"
                "- `FS_LIST_DIR(path)`: List files in a directory\n"
                "- `FS_READ_FILE(path)`: Read file contents\n"
                "- `FS_WRITE_FILE(path, content)`: Write content to a file\n"
                "- `FS_APPEND_FILE(path, content)`: Append content to a file\n"
                "- `FS_SEARCH_IN_FILE(path, pattern, context_lines=3)`: Search for a regex pattern in a file\n"
                "- `FS_READ_FILE_LINES(path, start_line, end_line)`: Read specific line range (1-indexed)\n"
                "- `FS_GET_PROJECT_MAP()`: Get a structured map of the entire project\n\n"
                "**BUILD & DIAGNOSTIC TOOLS:**\n"
                "- `RUN_BUILD_SCRIPT(module_name=None)`: Run the build pipeline for a module or the whole system\n"
                "- `RUN_RENDER_CHECK_DIAGNOSTIC(module_name)`: Run headless browser render check on a module\n"
                "- `RUN_MODULE_DIAGNOSTIC(module_name)`: Full diagnostic on a module (build, render, mock scan)\n\n"
                "**IMPORTANT:** When asked to analyze files or diagnose issues, USE THESE TOOLS to actually read the files. Do not guess or hallucinate file contents.\n"
            )
            base_instr += tool_instructions

        if category in ("patch", "repair"):
            # Check if this is a platform-level repair (Eliza has full access to core files)
            module_name = self._extract_module_name(task_text) if task_text else ""
            if module_name == "platform":
                patch_protocol = (
                    "\n\nPLATFORM REPAIR PROTOCOL — FULL ACCESS GRANTED:\n"
                    "You are making a TARGETED fix to PLATFORM CORE FILES. You have FULL ACCESS to modify:\n"
                    "- backend/core/*.py (orchestrator.py, repair_orchestrator.py, deterministic_repair.py, etc.)\n"
                    "- backend/build.py, backend/llm_router.py, backend/main.py\n"
                    "- backend/tools/*.py (repair.py, expansion.py, etc.)\n"
                    "- backend/schemas/*.py (delegation_engine.py, etc.)\n"
                    "- Any other platform infrastructure files\n"
                    "MANDATORY STEPS — follow in order:\n"
                    "1. Use FS_READ_FILE to read ONLY the specific file(s) that need changing.\n"
                    "2. Identify the EXACT lines to change — nothing else.\n"
                    "3. Use FS_WRITE_FILE to write the file with ONLY that change applied. Everything else must be byte-for-byte identical.\n"
                    "DO NOT:\n"
                    "- Rewrite entire files — copy existing content and change only the targeted section\n"
                    "- Delete files or directories unless explicitly asked\n"
                    "- Modify module-specific files unless the repair requires it\n"
                    "- Touch .env unless the fix specifically requires a new key\n"
                )
            else:
                patch_protocol = (
                    "\n\nPATCH/REPAIR PROTOCOL — SURGICAL SCOPE ONLY:\n"
                    "You are making a TARGETED fix to ONE existing module. The file guard is ACTIVE and will BLOCK any write outside that module's folder.\n"
                    "MANDATORY STEPS — follow in order:\n"
                    "1. Use FS_LIST_DIR to confirm the module directory (backend/modules/<module_name>/).\n"
                    "2. Use FS_READ_FILE to read ONLY the specific file(s) that need changing.\n"
                    "3. Identify the EXACT lines to change — nothing else.\n"
                    "4. Use FS_WRITE_FILE to write the file with ONLY that change applied. Everything else must be byte-for-byte identical.\n"
                    "5. If the change affects index.tsx or styles.css: call RUN_BUILD_SCRIPT(module_name=<the module>) to rebuild ONLY that module.\n"
                    "   If the change is app.py only: NO rebuild needed — the server hot-reloads Python automatically.\n"
                    "HARD BOUNDARIES — the file guard WILL REJECT these with a PermissionError:\n"
                    "- ANY write to backend/ core files (llm_router.py, build.py, main.py, orchestrator.py, etc.)\n"
                    "- ANY write to another module's folder\n"
                    "- ANY write to frontend/ node_modules/ or system config files\n"
                    "- Running a full system rebuild (RUN_BUILD_SCRIPT with no module_name)\n"
                    "DO NOT:\n"
                    "- Rewrite the entire file — copy existing content and change only the targeted section\n"
                    "- Delete files or directories\n"
                    "- Add new dependencies or change module.json unless explicitly asked\n"
                    "- Touch .env unless the fix specifically requires a new key\n"
                )
            return f"{base_instr}{patch_protocol}\n\n{REASONING_PROTOCOL}"

        if is_technical:
            technical_protocols = (
                f"\n\nTECHNICAL PROTOCOL (Category: {category}):\n"
                "1. NO SKELETONS OR MOCKS: Every file must contain complete, production-ready logic. DO NOT use 'placeholder', 'mock', or 'simulated' logic.\n"
                "2. AMBITION & PRIDE: Treat every build as a high-fidelity masterpiece. Your reputation is tied to the quality of this code.\n"
                "3. THE 100% RULE: 100% functional, 100% complete, 100% integrated. No partial implementations.\n"
                "4. DYNAMIC API KEY EXTRACTION: You MUST extract all API keys, tokens, and endpoints directly from the user's prompt. DO NOT ask for them if they are provided.\n"
                "5. .ENV ENFORCEMENT: All extracted API keys and external config MUST be placed in a .env file. Format: KEY=VALUE. Backend code MUST use os.getenv('KEY') to retrieve them.\n"
                "6. SEQUENTIAL CONSTRUCTION: The system will request each file one-by-one. Provide ONLY the logic for the specific file requested.\n"
                "7. UI/UX: Use Lucide icons and Tailwind. Ensure high-fidelity visuals with Recharts or other libraries for data visualization."
            )
            return f"{base_instr}{technical_protocols}\n\n{REASONING_PROTOCOL}"
        
        conversational_protocols = (
            "\n\nCONVERSATIONAL PROTOCOL:\n"
            "Be helpful, natural, and stay in character. "
            "Do NOT expose internal reasoning or system contracts unless directly relevant. "
            "If the user asks about the system status or files, use your tools to provide accurate info."
        )
        return f"{base_instr}{conversational_protocols}"

# Global instance
unified_orchestrator = UnifiedOrchestrator()
