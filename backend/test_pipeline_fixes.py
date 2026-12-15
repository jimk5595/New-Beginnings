import ast
import sys
import os

print("=" * 60)
print("PIPELINE FIXES VERIFICATION TEST")
print("=" * 60)

# Test 1: ast module import
try:
    code = 'ast.parse("x = 1")'
    exec(code)
    print("[PASS] Test 1: ast module import works")
except Exception as e:
    print(f"[FAIL] Test 1 FAILED: {e}")
    sys.exit(1)

# Test 2: render_check.py imports
try:
    sys.path.insert(0, '.')
    from tools import render_check
    print("[PASS] Test 2: render_check.py imports successfully")
except Exception as e:
    print(f"[FAIL] Test 2 FAILED: {e}")
    sys.exit(1)

# Test 3: llm_router.py syntax
try:
    with open('llm_router.py', 'r', encoding='utf-8') as f:
        code = f.read()
    ast.parse(code)
    print("[PASS] Test 3: llm_router.py syntax valid")
except Exception as e:
    print(f"[FAIL] Test 3 FAILED: {e}")
    sys.exit(1)

# Test 4: render_check.py syntax
try:
    with open('tools/render_check.py', 'r', encoding='utf-8') as f:
        code = f.read()
    ast.parse(code)
    print("[PASS] Test 4: render_check.py syntax valid")
except Exception as e:
    print(f"[FAIL] Test 4 FAILED: {e}")
    sys.exit(1)

# Test 5: Verify template literal stripping removed
try:
    with open('llm_router.py', 'r', encoding='utf-8') as f:
        content = f.read()
    # Check that the problematic line 5237 is fixed
    if "re.sub(r'\\$\\{[^}]+\\}', '', _feat_text)" in content:
        print("[FAIL] Test 5 FAILED: Template literal stripping still present")
        sys.exit(1)
    print("[PASS] Test 5: Template literal stripping removed")
except Exception as e:
    print(f"[FAIL] Test 5 FAILED: {e}")
    sys.exit(1)

# Test 6: Verify BUTTON_CLICK_TEST_JS is raw string
try:
    with open('tools/render_check.py', 'r', encoding='utf-8') as f:
        content = f.read()
    if 'BUTTON_CLICK_TEST_JS = r"""' in content:
        print("[PASS] Test 6: BUTTON_CLICK_TEST_JS is raw string")
    else:
        print("[FAIL] Test 6 FAILED: BUTTON_CLICK_TEST_JS not raw string")
        sys.exit(1)
except Exception as e:
    print(f"[FAIL] Test 6 FAILED: {e}")
    sys.exit(1)

# Test 7: Verify ast import added to pre-render check
try:
    with open('llm_router.py', 'r', encoding='utf-8') as f:
        content = f.read()
    # Look for the import ast in the pre-render section
    if 'import ast' in content and 'ast.parse(_route_content)' in content:
        print("[PASS] Test 7: ast import added to pre-render check")
    else:
        print("[FAIL] Test 7 FAILED: ast import not found in pre-render check")
        sys.exit(1)
except Exception as e:
    print(f"[FAIL] Test 7 FAILED: {e}")
    sys.exit(1)

# Test 8: Verify chat bubble exclusion
try:
    with open('tools/render_check.py', 'r', encoding='utf-8') as f:
        content = f.read()
    if 'chat' in content.lower() and 'exclude' in content.lower():
        print("[PASS] Test 8: Chat bubble exclusion added")
    else:
        print("[FAIL] Test 8 FAILED: Chat bubble exclusion not found")
        sys.exit(1)
except Exception as e:
    print(f"[FAIL] Test 8 FAILED: {e}")
    sys.exit(1)

print("=" * 60)
print("[PASS] ALL TESTS PASSED")
print("=" * 60)
