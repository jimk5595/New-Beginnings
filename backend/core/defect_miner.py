"""
Defect signature miner - extracts top failure modes from repair_attempts memory.
Mines historical repair data to build ranked "known failure modes" for self-review.
"""

from typing import List, Dict, Any
from collections import Counter
from pathlib import Path


class DefectMiner:
    """
    Mines repair_attempts table to extract top-20 historical defect signatures.
    Groups by category and ranks by frequency.
    """
    
    def __init__(self):
        try:
            from memory_system.memory_core import MemoryEngine
            self.memory = MemoryEngine()
        except Exception:
            self.memory = None
    
    def get_top_defects(self, category: str = None, limit: int = 20) -> List[Dict[str, Any]]:
        """
        Get top defect signatures from repair history.
        
        Args:
            category: Optional filter (e.g., 'build', 'syntax', 'import')
            limit: Max number of defects to return
        
        Returns:
            List of defect dicts with: category, issue_text, frequency, patch_summary
        """
        if not self.memory:
            return []
        
        try:
            # Get all fixed repairs (successful patches)
            repairs = self.memory.get_global_fixed_repairs(category=category, limit=100)
            
            if not repairs:
                return []
            
            # Group by issue_text pattern (normalized)
            issue_groups = {}
            for repair in repairs:
                issue = repair.get('issue_text', '')
                # Normalize issue text for grouping
                normalized = self._normalize_issue(issue)
                
                if normalized not in issue_groups:
                    issue_groups[normalized] = {
                        'category': repair.get('category', 'unknown'),
                        'issue_text': issue,
                        'frequency': 0,
                        'patch_summaries': []
                    }
                
                issue_groups[normalized]['frequency'] += 1
                if repair.get('patch_summary'):
                    issue_groups[normalized]['patch_summaries'].append(repair['patch_summary'])
            
            # Sort by frequency and take top N
            sorted_defects = sorted(
                issue_groups.values(),
                key=lambda x: x['frequency'],
                reverse=True
            )[:limit]
            
            # Add most common patch for each defect
            for defect in sorted_defects:
                if defect['patch_summaries']:
                    # Most common patch
                    patch_counter = Counter(defect['patch_summaries'])
                    defect['common_patch'] = patch_counter.most_common(1)[0][0]
                else:
                    defect['common_patch'] = None
                
                del defect['patch_summaries']  # Clean up
            
            return sorted_defects
        
        except Exception as e:
            print(f"[DefectMiner] Error mining defects: {e}")
            return []
    
    def _normalize_issue(self, issue_text: str) -> str:
        """
        Normalize issue text for grouping similar defects.
        Strips line numbers, file paths, variable names.
        """
        import re
        
        normalized = issue_text
        
        # Remove line numbers
        normalized = re.sub(r'line \d+', 'line N', normalized)
        normalized = re.sub(r':\d+:\d+', ':N:N', normalized)
        
        # Remove file paths
        normalized = re.sub(r'[/\\][\w./\\-]+\.py', 'PATH.py', normalized)
        normalized = re.sub(r'[/\\][\w./\\-]+\.tsx', 'PATH.tsx', normalized)
        
        # Remove variable names in quotes
        normalized = re.sub(r"'[^']*'", "'VAR'", normalized)
        normalized = re.sub(r'"[^"]*"', '"VAR"', normalized)
        
        # Truncate to first 200 chars
        normalized = normalized[:200].strip()
        
        return normalized
    
    def build_defect_checklist(self, category: str = None) -> str:
        """
        Build a formatted checklist of top defects for inclusion in self-review prompt.
        
        Returns:
            Formatted string with defect checklist
        """
        defects = self.get_top_defects(category=category, limit=20)
        
        if not defects:
            return "No route handlers defined in app.py or routers/*.py"
        
        checklist_lines = ["TOP HISTORICAL DEFECTS (check for these):"]
        
        for i, defect in enumerate(defects, 1):
            freq = defect['frequency']
            issue = defect['issue_text'][:150]
            cat = defect['category']
            
            checklist_lines.append(f"{i}. [{cat}] (seen {freq}x) {issue}")
            
            if defect.get('common_patch'):
                patch = defect['common_patch'][:100]
                checklist_lines.append(f"   Fix: {patch}")
        
        return "\n".join(checklist_lines)


def get_defect_checklist(category: str = None) -> str:
    """Convenience function to get defect checklist."""
    miner = DefectMiner()
    return miner.build_defect_checklist(category)
