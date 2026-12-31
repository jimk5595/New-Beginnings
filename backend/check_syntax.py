import ast
import sys

files = [
    'core/validation/systems.py',
    'core/deterministic_repair.py',
    'core/repair_orchestrator.py'
]

for f in files:
    try:
        with open(f, encoding='utf-8') as fh:
            ast.parse(fh.read())
        print(f"{f}: OK")
    except SyntaxError as e:
        print(f"{f}: SYNTAX ERROR - {e}")
        sys.exit(1)
