import requests
import time
import json

print("Waiting 5 seconds for server to fully start...")
time.sleep(5)

print("\n=== SENDING TEST BUILD REQUEST ===")
try:
    resp = requests.post(
        'http://127.0.0.1:8000/api/chat/chat',
        json={
            'persona': 'Marcus Hale',
            'message': 'Build a simple test module called test_simple with one page showing Hello World text and a button that displays the current time when clicked.',
            'session_id': 'test_build_1234'
        },
        timeout=10
    )
    print(f"Status: {resp.status_code}")
    print(f"Response: {resp.text}")
    
    # Now monitor the build process
    print("\n=== MONITORING BUILD PROCESS ===")
    print("Server is running in background. Check the server logs for build progress.")
    print("The build will:")
    print("1. Generate architecture contract (Stage 1)")
    print("2. Generate module files (Stage 2)")
    print("3. Run domain assembly if complex")
    print("4. Run validation and repair if needed")
    print("\nWatch the server terminal for real-time progress...")
    
except Exception as e:
    print(f"ERROR: {e}")
