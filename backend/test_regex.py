import re

# Test the current regex pattern
prompt = """═══════════════════════════════════════
PAGE 1 — WEATHER
═══════════════════════════════════════
content

═══════════════════════════════════════
PAGE 2 — GLOBAL REAL-TIME MAP
═══════════════════════════════════════
content

═══════════════════════════════════════
PAGE 3 — OCEANIC INTELLIGENCE
═══════════════════════════════════════
content

═══════════════════════════════════════
PAGE 4 — SEISMIC AND VOLCANIC
═══════════════════════════════════════
content

═══════════════════════════════════════
PAGE 5 — SPACE WEATHER
═══════════════════════════════════════
content

═══════════════════════════════════════
PAGE 6 — PLANETARY EXPLORER
═══════════════════════════════════════
content

═══════════════════════════════════════
PAGE 7 — AI LAB
═══════════════════════════════════════
content

═══════════════════════════════════════
PAGE 8 — SETTINGS
═══════════════════════════════════════
content"""

# Current pattern (missing hyphen in character class)
pattern_old = r'PAGE\s*\d+\s*[—\-–]+\s*([A-Z][A-Z0-9\s&/,]+?)(?:\s*[═=\n]|$)'
matches_old = list(re.finditer(pattern_old, prompt, re.IGNORECASE))
print(f'OLD pattern found {len(matches_old)} matches:')
for m in matches_old:
    print(f'  "{m.group(1).strip()}"')

# Fixed pattern (added hyphen to character class)
pattern_new = r'PAGE\s*\d+\s*[—\-–]+\s*([A-Z][A-Z0-9\s&/,.\-]+?)(?:\s*[═=\n]|$)'
matches_new = list(re.finditer(pattern_new, prompt, re.IGNORECASE))
print(f'\nNEW pattern found {len(matches_new)} matches:')
for m in matches_new:
    print(f'  "{m.group(1).strip()}"')
