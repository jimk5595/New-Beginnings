import os
import re
import logging
import sys
from typing import Dict, Optional

# Add parent directory to path to find persona_manager
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
try:
    from persona_manager import persona_manager
except ImportError:
    persona_manager = None

# Configure logger
logger = logging.getLogger("DelegationEngine")
logger.setLevel(logging.INFO)

class DelegationEngine:
    def __init__(self):
        self.loader = persona_manager
        self.current_module_name = None
        self.routing_map = self._build_routing_map()
        self.stopwords = {
            "the", "a", "an", "this", "that", "is", "it", "to", "for", 
            "with", "like", "module", "named", "name", "called", "folder",
            "create", "generate", "build", "make", "setup", "new", "this",
            "using", "follows", "follow", "exactly", "five", "core", "contract",
            "full", "beginnings", "all", "of", "as", "a"
        }
        self.banned_names = {
            "name", "successfully", "module", "app", "system", "service", 
            "project", "feature", "task", "fully", "perfectly", "completed", 
            "creation", "it", "new", "this", "everything", "operational",
            "using", "contract", "files", "needed", "beginnings"
        }

    def _build_routing_map(self) -> Dict[str, str]:
        """Builds a dynamic routing map from persona_manager."""
        # Defaults (Enforced by Governance Layer)
        routing = {
            "executive": "eliza",
            "conversational": "eliza",
            "build": "marcus_hale",
            "backend": "caleb_monroe",
            "frontend": "jordan_reyes",
            "system": "rowan_hale",
            "architecture": "rowan_hale",
            "data": "selene_ward",
            "logic": "orion_locke",
            "creative": "kaia_riven",
            "integration": "caleb_monroe",
            "validation": "mira_kessler",
            "debugging": "alex_rivera",
            "repair": "eliza",
            "patch": "eliza",
            "expansion": "alex_rivera"
        }
        
        if persona_manager:
            dynamic_routing = persona_manager.get_routing_rules()
            routing.update(dynamic_routing)
            
        return routing

    def reset_task_context(self):
        """Full reset of Eliza's module-creation task context."""
        logger.info("SYSTEM: Resetting module creation task context.")
        self.current_module_name = None
        return "Task context has been fully reset."

    def delegate(self, category: str):
        # Handle reset requests
        if category.lower() in ["reset", "start_over", "clear_context"]:
            return self.reset_task_context()

        # INTEGRATION TASK HANDLER
        if category == "INTEGRATION_TASK" or category == "integration":
            return {
                "task_type": "integration",
                "rules": {
                    "must_use_existing_module": True,
                    "must_use_existing_files": True,
                    "no_new_folders": True,
                    "no_manifest": True,
                    "allow_dashboard_update": True
                },
                "instructions": (
                    "Perform a module integration. You MUST link the module to the dashboard and ensure connectivity. "
                    "Modify existing files only. You are authorized to update frontend/index.html or backend/main.py "
                    "if necessary to ensure the module is fully registered and visible. "
                    "CRITICAL: You MUST ensure the module's own index.html contains a 'Back to Dashboard' link (href='/index.html') in its header or navigation."
                ),
                "delegate_to": "jordan_reyes"
            }

        # REPAIR TASK HANDLER
        if category == "REPAIR_TASK" or category == "repair":
            return {
                "task_type": "repair",
                "rules": {
                    "must_use_modules_root": False,  # Platform repairs can modify core files
                    "strict_prefix": "",  # No prefix restriction for platform repairs
                    "mandatory_contract": True,
                    "targeted_only": True  # CRITICAL: This is a repair, NOT a build
                },
                "instructions": (
                    "REPAIR WORKFLOW: This is a TARGETED REPAIR of existing broken functionality, NOT a new module build.\n\n"
                    "TEAM WORKFLOW:\n"
                    "1. ROWAN HALE: Creates a detailed repair plan identifying what's broken and the minimal fix\n"
                    "2. MARCUS HALE: Validates the plan — ensures it's surgical (no new modules, no rewrites)\n"
                    "3. ELIZA: Executes the repair — targeted file edits only, NO new module creation\n"
                    "4. MIRA KESSLER: Validates the repair worked and didn't break anything else\n\n"
                    "HARD PROHIBITIONS — this is a REPAIR, not a build:\n"
                    "- DO NOT create new modules, folders, or files outside the repair scope\n"
                    "- DO NOT invoke RUN_EXPANSION_TASK or sequential module construction\n"
                    "- DO NOT rewrite entire files — only change the specific broken lines\n"
                    "- DO NOT overwrite working logic that isn't part of the reported failure\n\n"
                    "For platform-level repairs (backend/core/, backend/tools/, backend/build.py), "
                    "you have FULL ACCESS to modify core infrastructure. For module-level repairs, "
                    "restrict changes to backend/modules/<module_name>/. "
                    "Use FS_READ_FILE to inspect, FS_WRITE_FILE to patch the minimum fix."
                ),
                "delegate_to": "rowan_hale"
            }

        # BUILD & EXPANSION TASK HANDLER (Delegated to specialized Sequential Build Engine in llm_router.py)
        if category in ["build", "expansion", "EXPANSION_TASK", "complex_build", "web_build"]:
            delegate_to = "marcus_hale" # Default builder
            
            if category == "complex_build":
                delegate_to = "marcus_hale" # Default Lead
            elif category == "web_build":
                delegate_to = "chloe_bennett" # Lead for Web Dev team

            return {
                "task_type": "expansion",
                "rules": {
                    "must_use_modules_root": True,
                    "strict_prefix": "backend/modules/",
                    "mandatory_contract": True
                },
                "instructions": "Lead the sequential high-fidelity construction of this module. Refer to the architecture plan and mandate for specific file requirements.",
                "delegate_to": delegate_to
            }

        key = self.routing_map.get(category.lower())
        if not key:
            raise KeyError(f"No persona assigned for task category: {category}")
        return self.loader.get_persona(key)
    
    def _extract_module_name(self, task: str) -> Optional[str]:
        """Deterministic module name extraction. Supports multi-word names."""
        task_lower = task.lower().replace("+", " ").replace("-", " ")
        
        # Priority 0: Explicit name extraction if using quotes (Support multi-word quoted names)
        quoted = re.findall(r"['\"]([\w\s\-_]+)['\"]", task)
        if quoted:
            for q in quoted:
                clean_q = q.strip().lower().replace(" ", "_")
                if clean_q not in self.banned_names and len(clean_q) > 2:
                    return clean_q

        # Tokenize for multi-word search
        tokens = re.findall(r"[\w\-_]+", task_lower)
        
        # Priority 1: Names following explicit build indicators (e.g., "Build the Planetary Intelligence System")
        # This prevents picking up 'premium' when it follows 'System' as a generic indicator.
        build_triggers = ["build", "create", "make", "generate", "setup", "start"]
        for i, token in enumerate(tokens):
            if token in build_triggers:
                # Look for tokens after 'build the' or 'build a'
                start_idx = i + 1
                if start_idx < len(tokens) and tokens[start_idx] in ["the", "a", "an"]:
                    start_idx += 1
                
                candidate_tokens = []
                for j in range(start_idx, min(start_idx + 5, len(tokens))):
                    t = tokens[j]
                    if t in self.stopwords or t in self.banned_names:
                        break
                    candidate_tokens.append(t)
                
                if candidate_tokens:
                    # If the name ends with an indicator like 'system', keep it.
                    # e.g. "Planetary Intelligence System"
                    candidate = "_".join(candidate_tokens)
                    self.current_module_name = candidate
                    return candidate

        # Priority 2: Names following labels (e.g., "named Planetary Intelligence System")
        indicators = {"named", "called", "module", "app"}
        for i, token in enumerate(tokens):
            if token in indicators:
                candidate_tokens = []
                for j in range(i + 1, min(i + 5, len(tokens))):
                    t = tokens[j]
                    if t in self.stopwords or t in self.banned_names:
                        if candidate_tokens: break # Stop at stopwords if we already have tokens
                        continue
                    candidate_tokens.append(t)
                
                if candidate_tokens:
                    candidate = "_".join(candidate_tokens)
                    self.current_module_name = candidate
                    return candidate
        
        # Priority 2: Snake_case or kebab-case tokens
        for token in tokens:
            if token in self.stopwords or token in self.banned_names:
                continue
            if ("_" in token or "-" in token) and len(token) > 3:
                self.current_module_name = token.replace("-", "_")
                return self.current_module_name
        
        # Priority 3: First robust token
        for token in tokens:
            if token in self.stopwords or token in self.banned_names:
                continue
            if len(token) > 3:
                self.current_module_name = token
                return token
        
        return self.current_module_name

delegation_engine = DelegationEngine()
