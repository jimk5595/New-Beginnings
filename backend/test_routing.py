#!/usr/bin/env python3
"""Test classification and routing logic"""
import asyncio
from schemas.task_classifier import task_classifier

test_cases = [
    # Discussion about future modules (should be conversational)
    ("Let's discuss building a weather module", "conversational"),
    ("What if we create a planetary intelligence system?", "conversational"),
    ("Could we build a solar monitoring dashboard?", "conversational"),
    ("I want to understand how to design a new module", "conversational"),
    
    # Diagnostic/analysis requests (should be system)
    ("Diagnose the system and report back", "system"),
    ("Find bugs in the code", "system"),
    ("What's broken in the system?", "system"),
    ("Self diagnose and report bugs with file and line numbers", "system"),
    ("Analyze the system for errors", "system"),
    
    # Build requests (should be build)
    ("Build a weather module", "build"),
    ("Create a new dashboard", "build"),
    ("Implement a planetary tracker", "build"),
    
    # Repair requests (should be repair)
    ("Fix the bug in llm_router.py line 18506", "repair"),
    ("The module is broken", "repair"),
    ("Fix this error", "repair"),
]

async def run_tests():
    print("Testing task classification...\n")
    passed = 0
    failed = 0
    
    for task, expected in test_cases:
        result = await task_classifier.classify(task)
        status = "PASS" if result == expected else "FAIL"
        
        if result == expected:
            passed += 1
            print(f"[{status}] '{task[:50]}...' -> {result}")
        else:
            failed += 1
            print(f"[{status}] '{task[:50]}...' -> {result} (expected {expected})")
    
    print(f"\n{'='*60}")
    print(f"Results: {passed} passed, {failed} failed")
    print(f"{'='*60}")
    
    return failed == 0

if __name__ == "__main__":
    success = asyncio.run(run_tests())
    exit(0 if success else 1)
