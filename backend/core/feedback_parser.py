import re
from typing import Dict, List
from dataclasses import dataclass


@dataclass
class FeedbackItem:
    component: str
    status: str  # "keep", "fix", "broken", "works"
    reason: str = ""


class FeedbackParser:
    """
    Parses natural language feedback to extract actionable items.
    Identifies what to preserve vs what needs fixing.
    """
    
    KEEP_PATTERNS = [
        r'(?:i\s+)?(?:like|love|keep|preserve|maintain)\s+(?:the\s+)?([a-z0-9\s_]+?)(?:\s+but|\s+however|\s+though|,|\.|$)',
        r'([a-z0-9\s_]+?)\s+(?:is\s+)?(?:good|fine|perfect|works|working|correct)(?:\s+but|\s+however|,|\.|$)',
        r"(?:don'?t\s+)?(?:change|modify|touch|alter)\s+(?:the\s+)?([a-z0-9\s_]+)",
        r'([a-z0-9\s_]+?)\s+(?:looks?\s+)?(?:great|awesome|nice)(?:\s+but|\s+however|,|\.|$)',
    ]
    
    FIX_PATTERNS = [
        r'(?:but|however|though|except)\s+(?:the\s+)?(\w+(?:\s+\w+)?)\s+(?:is\s+)?(?:broken|not\s+working|failing|wrong|bad|crashes?|isn\'?t\s+loading|isn\'?t\s+working)',
        r'(\w+(?:\s+\w+)?)\s+(?:is\s+)?(?:not\s+working|doesn\'?t\s+work|isn\'?t\s+working|isn\'?t\s+loading)(?:\s+but|\s+however|,|\.|$)',
        r'(?:fix|repair|correct)\s+(?:the\s+)?(\w+(?:\s+\w+)?)',
        r'(\w+(?:\s+\w+)?)\s+(?:has\s+)?(?:issues?|problems?|errors?|bugs?)(?:\s+but|\s+however|,|\.|$)',
        r'(?:the\s+)?(\w+(?:\s+\w+)?)\s+(?:needs?\s+)?(?:to\s+be\s+)?(?:fixed|repaired|corrected)',
    ]
    
    COMPONENT_ALIASES = {
        "layout": ["layout", "ui", "design", "appearance", "look"],
        "data": ["data", "data fetching", "api", "backend", "routes"],
        "frontend": ["frontend", "tsx", "component", "view", "page"],
        "styling": ["styling", "css", "colors", "fonts", "spacing"],
        "functionality": ["functionality", "features", "buttons", "interactions"],
    }
    
    def parse(self, text: str) -> List[FeedbackItem]:
        """Extract feedback items from natural language."""
        text_lower = text.lower()
        items = []
        
        for pattern in self.KEEP_PATTERNS:
            matches = re.finditer(pattern, text_lower, re.IGNORECASE)
            for match in matches:
                component = self._normalize_component(match.group(1).strip())
                if component:
                    items.append(FeedbackItem(component, "keep", "User wants to preserve this"))
        
        for pattern in self.FIX_PATTERNS:
            matches = re.finditer(pattern, text_lower, re.IGNORECASE)
            for match in matches:
                component = self._normalize_component(match.group(1).strip())
                if component:
                    items.append(FeedbackItem(component, "fix", "User flagged as broken"))
        
        return items
    
    def _normalize_component(self, raw: str) -> str:
        """Normalize component names to standard identifiers."""
        raw_lower = raw.lower().strip()
        
        for canonical, aliases in self.COMPONENT_ALIASES.items():
            if any(alias in raw_lower for alias in aliases):
                return canonical
        
        cleaned = re.sub(r'[^a-z0-9_]', '_', raw_lower)
        if len(cleaned) <= 2:
            return ""
        
        # Reject fake components that are clearly not real module/file names
        # (e.g., "system_can", "files_and", "anything_just_report_back")
        _fake_patterns = (
            r'^(?:system|files?|anything|everything|nothing|something)_(?:can|will|should|and|or|but|is|has|just|only)',
            r'_(?:and|or|but|can|will|should|just|only|report|back|please)$',
            r'^(?:just|only|please|can|will|should|would|could)_',
        )
        if any(re.search(p, cleaned) for p in _fake_patterns):
            return ""
        
        return cleaned
    
    def has_actionable_feedback(self, items: List[FeedbackItem]) -> bool:
        """Check if feedback contains actionable items."""
        return any(item.status in ("fix", "broken") for item in items)
    
    def get_repair_targets(self, items: List[FeedbackItem]) -> Dict[str, str]:
        """Get components that need repair with their reasons."""
        return {
            item.component: item.reason
            for item in items
            if item.status in ("fix", "broken")
        }
    
    def get_preserve_targets(self, items: List[FeedbackItem]) -> List[str]:
        """Get components that should be preserved."""
        return [
            item.component
            for item in items
            if item.status == "keep"
        ]


feedback_parser = FeedbackParser()
