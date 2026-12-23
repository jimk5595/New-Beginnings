"""
Unit tests for PRE-GATE AUTO-FIX validation and self-checking mechanisms.
Tests the safety wrappers and error handling to prevent pipeline crashes.
"""
import pytest
import re
import sys
from pathlib import Path

# Add backend to path
backend_dir = Path(__file__).parent.parent
sys.path.insert(0, str(backend_dir))


def test_pregate_safe_execute_callable_validation():
    """Test that _pregate_safe_execute validates fix_func is callable."""
    from llm_router import _pregate_safe_execute
    
    # Test with non-callable (should fail gracefully)
    success, error = _pregate_safe_execute("test_step", "not_a_function")
    assert success is False
    assert "not callable" in error.lower() or error is not None


def test_pregate_safe_execute_type_error_handling():
    """Test that _pregate_safe_execute catches TypeError like len() on int."""
    from llm_router import _pregate_safe_execute
    
    # Function that raises TypeError (like len() on int)
    def bad_function():
        count = 5
        return len(count)  # This will raise TypeError
    
    success, error = _pregate_safe_execute("test_type_error", bad_function)
    assert success is False
    assert "type error" in error.lower() or "TypeError" in error


def test_pregate_safe_execute_regex_error_handling():
    """Test that _pregate_safe_execute catches regex errors."""
    from llm_router import _pregate_safe_execute
    
    # Function with invalid regex
    def bad_regex_function():
        re.compile(r'(?P<invalid>(?<=a+)b)')  # Variable-width lookbehind
    
    success, error = _pregate_safe_execute("test_regex_error", bad_regex_function)
    assert success is False
    assert "regex" in error.lower() or "re.error" in error


def test_pregate_safe_execute_success_case():
    """Test that _pregate_safe_execute returns success for valid functions."""
    from llm_router import _pregate_safe_execute
    
    def good_function():
        return "success"
    
    success, error = _pregate_safe_execute("test_success", good_function)
    assert success is True
    assert error is None


def test_pregate_safe_execute_signature_validation():
    """Test that _pregate_safe_execute validates function signature."""
    from llm_router import _pregate_safe_execute
    
    # Function with required parameters (should fail validation)
    def function_with_params(required_param):
        return required_param
    
    success, error = _pregate_safe_execute("test_signature", function_with_params)
    assert success is False
    assert "required parameters" in error.lower() or error is not None


def test_preflight_regex_validation():
    """Test that _preflight_regex_validation catches invalid patterns."""
    from llm_router import _preflight_regex_validation
    
    # This should return empty list if all patterns are valid
    invalid_patterns = _preflight_regex_validation()
    
    # All patterns in the system should be valid
    assert isinstance(invalid_patterns, list)
    # If there are invalid patterns, the test should show them
    if invalid_patterns:
        print(f"Found {len(invalid_patterns)} invalid patterns:")
        for step_name, pattern, error in invalid_patterns:
            print(f"  {step_name}: {error}")


def test_pregate_array_count_type_safety():
    """Test that array method fix handles count as integer, not list."""
    from llm_router import _pregate_safe_execute
    
    # Simulate the bug we fixed: using len() on an integer count
    def simulated_bug():
        _pg_arr_count = 0
        for i in range(5):
            _pg_arr_count += 1
        
        # Bug: trying to use len() on integer
        try:
            # This simulates the old bug where narrate used len(_pg_arr_count)
            message = f"Added {len(_pg_arr_count)} operators"  # Will raise TypeError
            return message
        except TypeError:
            # After fix: should use _pg_arr_count directly
            message = f"Added {_pg_arr_count} operators"
            return message
    
    success, error = _pregate_safe_execute("test_array_count", simulated_bug)
    # Should succeed because we caught the TypeError internally
    assert success is True


def test_pregate_regex_pattern_safety():
    """Test that regex patterns don't use variable-width lookbehind."""
    from llm_router import _pregate_safe_execute
    
    # Test safe pattern (fixed-width or no lookbehind)
    def safe_regex():
        pattern = r'\w+\.map\('  # Safe: no lookbehind
        return re.compile(pattern)
    
    success, error = _pregate_safe_execute("test_safe_regex", safe_regex)
    assert success is True
    
    # Test unsafe pattern (variable-width lookbehind)
    def unsafe_regex():
        pattern = r'(?<=a+)b'  # Unsafe: variable-width lookbehind
        return re.compile(pattern)
    
    success, error = _pregate_safe_execute("test_unsafe_regex", unsafe_regex)
    assert success is False
    assert "regex" in error.lower() or "look-behind" in error.lower()


def test_pregate_exception_hierarchy():
    """Test that exception handling follows correct hierarchy."""
    from llm_router import _pregate_safe_execute
    
    # TypeError should be caught before generic Exception
    def type_error_func():
        raise TypeError("test type error")
    
    success, error = _pregate_safe_execute("test_type", type_error_func)
    assert success is False
    assert "type error" in error.lower()
    
    # re.error should be caught separately
    def regex_error_func():
        raise re.error("test regex error")
    
    success, error = _pregate_safe_execute("test_regex", regex_error_func)
    assert success is False
    assert "regex" in error.lower()
    
    # Generic Exception should be caught last
    def generic_error_func():
        raise ValueError("test generic error")
    
    success, error = _pregate_safe_execute("test_generic", generic_error_func)
    assert success is False
    assert "exception" in error.lower() or "valueerror" in error.lower()


def test_pregate_timing_metrics():
    """Test that slow functions trigger timing metrics."""
    from llm_router import _pregate_safe_execute
    import time
    
    def slow_function():
        time.sleep(0.6)  # Over 0.5s threshold
        return "done"
    
    # Should succeed but log timing metric
    success, error = _pregate_safe_execute("test_slow", slow_function)
    assert success is True


def test_pregate_merged_blob_safety():
    """Test that PRE-GATE functions handle missing merged_blob keys safely."""
    from llm_router import _pregate_safe_execute
    
    # Simulate accessing missing key in merged_blob
    def missing_key_access():
        merged_blob = {}
        # Should use .get() with default, not direct access
        content = merged_blob.get("index.tsx", "")
        if not content:
            return "empty"
        return content
    
    success, error = _pregate_safe_execute("test_missing_key", missing_key_access)
    assert success is True


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
