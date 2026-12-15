"""
Test FIX 7: Domain splitter must extract all PAGE headers and handle global context.
"""
import re

# Sample spec with 8 pages
SAMPLE_SPEC = """
═══════════════════════════════════════
PAGE 1 — WEATHER
═══════════════════════════════════════
Weather content here...

═══════════════════════════════════════
PAGE 2 — GLOBAL REAL-TIME MAP
═══════════════════════════════════════
Global map content...

═══════════════════════════════════════
PAGE 3 — OCEANIC INTELLIGENCE
═══════════════════════════════════════
Ocean content...

═══════════════════════════════════════
PAGE 4 — SEISMIC AND VOLCANIC
═══════════════════════════════════════
Seismic content...

═══════════════════════════════════════
PAGE 5 — SPACE WEATHER
═══════════════════════════════════════
Space content...

═══════════════════════════════════════
PAGE 6 — PLANETARY EXPLORER AND STAR MAP
═══════════════════════════════════════
Planetary content...

═══════════════════════════════════════
PAGE 7 — AI LAB AND MODEL COMPARISON
═══════════════════════════════════════
AI lab content...

═══════════════════════════════════════
PAGE 8 — SETTINGS AND PREFERENCES
═══════════════════════════════════════
Settings content...

═══════════════════════════════════════
NAVIGATION
═══════════════════════════════════════
Navigation structure...

═══════════════════════════════════════
DESIGN STANDARDS
═══════════════════════════════════════
Design guidelines...

═══════════════════════════════════════
AI TOOL RULES
═══════════════════════════════════════
AI tool usage rules...
"""

def extract_page_headers(spec_text: str):
    """Extract all PAGE N — TITLE headers from spec."""
    pages = []
    # Match PAGE N — TITLE with em-dash, en-dash, or hyphen
    pattern = r'PAGE\s+(\d+)\s*[—\-–]+\s*([A-Z][A-Z0-9\s&/,]+?)(?:\s*[═=\n]|$)'
    for m in re.finditer(pattern, spec_text, re.IGNORECASE | re.MULTILINE):
        page_num = int(m.group(1))
        title = m.group(2).strip().rstrip('=').strip()
        if title and len(title) > 2:
            pages.append((page_num, title))
    return pages

def extract_global_context(spec_text: str):
    """Extract trailing sections that should be global context."""
    global_sections = {}
    # Look for NAVIGATION, DESIGN STANDARDS, AI TOOL RULES sections
    for section_name in ["NAVIGATION", "DESIGN STANDARDS", "AI TOOL RULES"]:
        pattern = rf'═+\s*{section_name}\s*═+\s*\n(.*?)(?=\n═+|$)'
        m = re.search(pattern, spec_text, re.IGNORECASE | re.DOTALL)
        if m:
            global_sections[section_name] = m.group(1).strip()
    return global_sections

if __name__ == "__main__":
    print("Testing domain splitter...")
    
    pages = extract_page_headers(SAMPLE_SPEC)
    print(f"\nFound {len(pages)} pages:")
    for num, title in pages:
        print(f"  PAGE {num}: {title}")
    
    global_ctx = extract_global_context(SAMPLE_SPEC)
    print(f"\nFound {len(global_ctx)} global sections:")
    for name, content in global_ctx.items():
        print(f"  {name}: {len(content)} chars")
    
    # Validation
    assert len(pages) == 8, f"Expected 8 pages, got {len(pages)}"
    assert len(global_ctx) == 3, f"Expected 3 global sections, got {len(global_ctx)}"
    
    print("\n✓ All tests passed!")
