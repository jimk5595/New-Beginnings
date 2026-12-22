import requests
import time
import json

print("Waiting for server to start...")
time.sleep(5)

try:
    print("Sending test build request...")
    resp = requests.post(
        'http://127.0.0.1:8000/api/chat/chat',
        json={
            'message': 'Build a simple test module called test_simple with one page showing Hello World text and a button that displays the current time when clicked.',
            'session_id': 'test_build_1234'
        },
        timeout=300
    )
    print(f'Status: {resp.status_code}')
    print(f'Response: {resp.text[:1000]}')
except Exception as e:
    print(f'Error: {e}')
