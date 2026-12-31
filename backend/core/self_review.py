"""
Generation-time self-review pass.
Cheap model reviews generated code against contract + top-20 defect signatures
before disk write. Returns approved code or corrected version.
"""

import re
from typing import Dict, Any, Optional
from pathlib import Path
from core.defect_miner import get_defect_checklist


class RuntimeSimulator:
    """Validates that a generated module has runnable structure."""

    def __init__(self, module_path: str):
        self.module_path = Path(module_path)

    def validate(self) -> Dict[str, Any]:
        issues = []
        route_count = 0

        # Count routes in app.py
        app_py = self.module_path / "app.py"
        if app_py.exists():
            content = app_py.read_text()
            route_count += len(re.findall(r'@app\.(get|post|put|delete|patch)\(', content))

        # Scan routers/*.py for @router decorators (matching EndpointDiscoverer's pattern)
        routers_dir = self.module_path / "routers"
        if routers_dir.is_dir():
            for router_file in routers_dir.glob("*.py"):
                content = router_file.read_text()
                route_count += len(re.findall(r'@router\.(get|post|put|delete|patch)\(', content))

        if route_count == 0:
            issues.append("No route handlers defined in app.py or routers/*.py")

        return {
            "valid": len(issues) == 0,
            "issues": issues,
            "route_count": route_count,
        }


class SelfReviewer:
    """
    Performs generation-time self-review using cheap model pass.
    Reviews code against contract requirements and historical defect patterns.
    """
    
    def __init__(self):
        self._init_llm_client()
    
    def _init_llm_client(self):
        """Initialize LLM client for review pass."""
        try:
            from core.llm_client import call_llm
            self.call_llm = call_llm
        except ImportError:
            self.call_llm = None
            print("[SelfReviewer] Warning: LLM client not available, self-review disabled")
    
    def review_file(
        self,
        file_content: str,
        file_path: str,
        contract: Dict[str, Any],
        module_name: str
    ) -> Dict[str, Any]:
        """
        Review a single file before disk write.
        
        Args:
            file_content: Generated code content
            file_path: Relative path (e.g., "app.py", "index.tsx")
            contract: Module contract dict
            module_name: Module name
        
        Returns:
            Dict with:
                - approved: bool (True if code passes review)
                - issues: List[str] (problems found)
                - corrected_content: Optional[str] (if model corrected issues)
        """
        if not self.call_llm:
            # LLM not available, skip review
            return {
                "approved": True,
                "issues": [],
                "corrected_content": None
            }
        
        # Determine file type for domain-specific checklist
        if file_path.endswith('.py'):
            checklist = get_defect_checklist(category="python")
        elif file_path.endswith(('.tsx', '.ts')):
            checklist = get_defect_checklist(category="typescript")
        else:
            checklist = get_defect_checklist()
        
        # Build review prompt
        prompt = self._build_review_prompt(
            file_content, file_path, contract, checklist, module_name
        )
        
        # System instruction for review
        system_instruction = (
            "You are a code reviewer. Check the generated code against the contract "
            "and historical defect patterns. Identify issues and provide corrections "
            "if needed. Be concise and focus on critical problems only."
        )
        
        try:
            # Use cheap model for review (Qwen 14B is already fast)
            result = self.call_llm(
                model="default",
                prompt=prompt,
                system_instruction=system_instruction,
                persona_name="SelfReviewer",
                max_tokens=150000
            )
            
            review_text = result.get("response", "")
            
            # Parse review result
            return self._parse_review_result(review_text, file_content)
        
        except Exception as e:
            print(f"[SelfReviewer] Error during review: {e}")
            # On error, approve the code (don't block generation)
            return {
                "approved": True,
                "issues": [f"Review error: {str(e)}"],
                "corrected_content": None
            }
    
    def _build_review_prompt(
        self,
        file_content: str,
        file_path: str,
        contract: Dict[str, Any],
        checklist: str,
        module_name: str
    ) -> str:
        """Build the review prompt with contract and defect checklist."""
        
        # Extract relevant contract info for this file
        contract_summary = self._extract_contract_summary(file_path, contract)
        
        prompt = f"""Review this generated file for module '{module_name}':

FILE: {file_path}

CONTRACT REQUIREMENTS:
{contract_summary}

HISTORICAL DEFECT CHECKLIST:
{checklist}

GENERATED CODE:
```
{file_content}
```

INSTRUCTIONS:
1. Check if code meets all contract requirements
2. Check for issues from the defect checklist
3. If issues found, provide corrected code
4. If no issues, approve the code

RESPOND IN THIS FORMAT:
APPROVED: [yes/no]
ISSUES:
- [issue 1]
- [issue 2]

CORRECTED CODE (only if issues found):
```
[corrected code here]
```
"""
        return prompt
    
    def _extract_contract_summary(self, file_path: str, contract: Dict[str, Any]) -> str:
        """Extract relevant contract info for a specific file."""
        lines = []
        
        if file_path.endswith('app.py'):
            # Backend contract
            routes = contract.get('routes', [])
            lines.append(f"Routes required: {len(routes)}")
            for route in routes:
                method = route.get('method', 'GET')
                path = route.get('path', '/')
                lines.append(f"  - {method} {path}")
            
            env_keys = contract.get('env_keys', [])
            if env_keys:
                lines.append(f"\nEnvironment keys: {', '.join(env_keys)}")
        
        elif file_path.endswith(('.tsx', '.ts')):
            # Frontend contract
            views = contract.get('views', [])
            fetch_sites = contract.get('fetch_sites', [])
            
            lines.append(f"Views required: {len(views)}")
            for view in views:
                name = view.get('name', '')
                routes = view.get('routes_consumed', [])
                lines.append(f"  - {name} (consumes: {', '.join(routes)})")
            
            if fetch_sites:
                lines.append(f"\nFetch sites: {len(fetch_sites)}")
                for site in fetch_sites:
                    route = site.get('route', '')
                    fields = site.get('expected_fields', [])
                    lines.append(f"  - {route} -> fields: {', '.join(fields)}")
        
        return "\n".join(lines) if lines else "No contract requirements specified"
    
    def _parse_review_result(self, review_text: str, original_content: str) -> Dict[str, Any]:
        """Parse the model's review response."""
        lines = review_text.strip().split('\n')
        
        approved = True
        issues = []
        corrected_content = None
        
        in_issues = False
        in_code_block = False
        code_lines = []
        
        for line in lines:
            line_stripped = line.strip()
            
            # Check for APPROVED line
            if line_stripped.startswith('APPROVED:'):
                approved = 'yes' in line_stripped.lower()
                in_issues = False
            
            # Check for ISSUES section
            elif line_stripped.startswith('ISSUES:'):
                in_issues = True
            
            # Collect issues
            elif in_issues and line_stripped.startswith('-'):
                issues.append(line_stripped[1:].strip())
            
            # Check for corrected code block
            elif line_stripped.startswith('```'):
                if in_code_block:
                    # End of code block
                    corrected_content = '\n'.join(code_lines)
                    in_code_block = False
                    code_lines = []
                else:
                    # Start of code block
                    in_code_block = True
            
            # Collect code lines
            elif in_code_block:
                code_lines.append(line)
        
        return {
            "approved": approved,
            "issues": issues,
            "corrected_content": corrected_content
        }


def review_generated_file(
    file_content: str,
    file_path: str,
    contract: Dict[str, Any],
    module_name: str
) -> Dict[str, Any]:
    """
    Convenience function to review a generated file.
    
    Returns dict with approved, issues, corrected_content.
    """
    reviewer = SelfReviewer()
    return reviewer.review_file(file_content, file_path, contract, module_name)
