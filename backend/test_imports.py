#!/usr/bin/env python3
"""Test script to verify orchestrator and classifier imports"""
import sys

try:
    from core.orchestrator import unified_orchestrator
    print("[PASS] Orchestrator imports OK")
except Exception as e:
    print(f"[FAIL] Orchestrator import failed: {e}")
    sys.exit(1)

try:
    from schemas.task_classifier import task_classifier
    print("[PASS] Classifier imports OK")
except Exception as e:
    print(f"[FAIL] Classifier import failed: {e}")
    sys.exit(1)

try:
    from core.feedback_parser import feedback_parser
    print("[PASS] Feedback parser imports OK")
except Exception as e:
    print(f"[FAIL] Feedback parser import failed: {e}")
    sys.exit(1)

print("\n[PASS] All imports successful")
