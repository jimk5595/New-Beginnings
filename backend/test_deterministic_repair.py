"""Test the deterministic repair engine with various error scenarios"""
from pathlib import Path
from core.deterministic_repair import DeterministicRepairEngine

# Test 1: Missing React hook import
print("Test 1: Missing React hook import")
engine = DeterministicRepairEngine(Path("."))
error = "ReferenceError: useState is not defined"
content = """import React from 'react';

function MyComponent() {
  const [state, setState] = useState(0);
  return <div>{state}</div>;
}"""
success, new_content, desc = engine.repair("test.tsx", error, content)
print(f"  Success: {success}")
print(f"  Description: {desc}")
print(f"  Fixed content preview: {new_content[:200]}...")
print()

# Test 2: Missing lucide-react icon import
print("Test 2: Missing lucide-react icon import")
error = 'Error: "Sun" is not exported from "lucide-react"'
content = """import { Moon } from 'lucide-react';

function IconComponent() {
  return <Sun />;
}"""
success, new_content, desc = engine.repair("test.tsx", error, content)
print(f"  Success: {success}")
print(f"  Description: {desc}")
print(f"  Fixed content preview: {new_content[:200]}...")
print()

# Test 3: Syntax error (missing comma)
print("Test 3: Syntax error (missing comma)")
error = "SyntaxError: Expected ',' but found ':' at line 5:10"
content = """const obj = {
  a: 1,
  b: 2
  c: 3,
  d: 4
};"""
success, new_content, desc = engine.repair("test.tsx", error, content)
print(f"  Success: {success}")
print(f"  Description: {desc}")
print(f"  Fixed content preview: {new_content[:200]}...")
print()

# Test 4: Data shape mismatch
print("Test 4: Data shape mismatch")
error = "TypeError: Cannot read properties of undefined (reading 'temperature')"
content = """function WeatherDisplay({ data }) {
  return <div>{data.temperature}</div>;
}"""
success, new_content, desc = engine.repair("test.tsx", error, content)
print(f"  Success: {success}")
print(f"  Description: {desc}")
print(f"  Fixed content preview: {new_content[:200]}...")
print()

# Test 5: Missing Python import
print("Test 5: Missing Python import")
error = "NameError: name 'httpx' is not defined"
content = """import os
import sys

def fetch_data():
    response = httpx.get('https://api.example.com')
    return response.json()"""
success, new_content, desc = engine.repair("test.py", error, content)
print(f"  Success: {success}")
print(f"  Description: {desc}")
print(f"  Fixed content preview: {new_content[:200]}...")
print()

print("All tests completed!")
