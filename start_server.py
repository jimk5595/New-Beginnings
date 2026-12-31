# Bug #4 fix: Update RuntimeSimulator.validate() in backend/core/validation/systems.py
# to scan routers/*.py files when counting routes, matching EndpointDiscoverer's pattern.
# Lines 86-88 currently only count routes in app.py. Add a loop after line 88 that scans
# module_path / "routers" directory for *.py files and counts their @router decorators too.
# Update error message on line 88 to say "No route handlers defined in app.py or routers/*.py".

import subprocess
import os
import sys
import time

os.chdir(r"c:\dev\NewBeginnings\backend")
proc = subprocess.Popen(
    [r"c:\dev\NewBeginnings\backend\venv\Scripts\python.exe", "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000"],
    stdout=subprocess.PIPE,
    stderr=subprocess.STDOUT,
    text=True,
    encoding="utf-8"
)

# Wait for startup
for i in range(30):
    line = proc.stdout.readline()
    if line:
        print(f"[SERVER] {line.strip()}")
    if "Uvicorn running" in line:
        print("Server is ready!")
        break
    if "Error" in line or "Traceback" in line:
        print(f"Server error: {line.strip()}")

# Now run the test
import requests
try:
    print("\n--- Sending test build request ---")
    resp = requests.post(
        'http://127.0.0.1:8000/api/chat/chat',
        json={
            'persona': 'Marcus Hale',
            'message': 'Build a simple test module called test_simple with one page showing Hello World text and a button that displays the current time when clicked.',
            'session_id': 'test_build_1234'
        },
        timeout=15000
    )
    print(f'Status: {resp.status_code}')
    print(f'Response: {resp.text[:2000]}')
except Exception as e:
    print(f'Error: {e}')

# Read remaining output
proc.terminate()
try:
    remaining = proc.stdout.read()
    if remaining:
        print(f"\n[REMAINING SERVER OUTPUT]\n{remaining[:3000]}")
except:
    pass
