"""
Build lock management with PID tracking and heartbeat.
FIX 6: Replaces simple timestamp-based lock with PID + heartbeat system.
"""
import os
import json
import time
import asyncio
import threading
from typing import Optional, Dict, Any

_HEARTBEAT_TASKS: Dict[str, asyncio.Task] = {}
_HEARTBEAT_THREADS: Dict[str, threading.Thread] = {}
_HEARTBEAT_STOP_EVENTS: Dict[str, threading.Event] = {}


def _pid_is_alive(pid: int) -> bool:
    """Windows-safe PID liveness check."""
    if pid <= 0:
        return False
    if os.name == 'nt':
        try:
            import ctypes
            kernel32 = ctypes.windll.kernel32
            handle = kernel32.OpenProcess(0x100000, False, pid)
            if handle:
                kernel32.CloseHandle(handle)
                return True
            return False
        except Exception:
            pass
        try:
            import subprocess
            result = subprocess.run(
                ['tasklist', '/FI', f'PID eq {pid}', '/NH'],
                capture_output=True, text=True, timeout=5,
                creationflags=0x08000000
            )
            return str(pid) in result.stdout
        except Exception:
            return False
    else:
        try:
            os.kill(pid, 0)
            return True
        except OSError:
            return False


def write_build_lock(lock_path: str) -> Optional[Dict[str, Any]]:
    """Atomically create a build lock with PID and timestamp.
    Returns lock_data on success, None if lock already exists (another process won the race).
    Uses O_CREAT|O_EXCL for atomic creation — no TOCTOU window.
    """
    lock_data = {
        "pid": os.getpid(),
        "timestamp": time.time(),
        "heartbeat": time.time(),
    }
    os.makedirs(os.path.dirname(lock_path), exist_ok=True)
    try:
        fd = os.open(lock_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(lock_data, f)
        except Exception:
            os.close(fd)
            raise
        return lock_data
    except FileExistsError:
        return None


def read_build_lock(lock_path: str) -> Optional[Dict[str, Any]]:
    """Read lock data. Returns None if lock doesn't exist or is unreadable."""
    if not os.path.exists(lock_path):
        return None
    try:
        with open(lock_path, "r", encoding="utf-8") as f:
            content = f.read().strip()
        try:
            data = json.loads(content)
            if "pid" in data and "timestamp" in data:
                if "heartbeat" not in data:
                    data["heartbeat"] = data["timestamp"]
                return data
        except json.JSONDecodeError:
            try:
                ts = float(content)
                return {"pid": 0, "timestamp": ts, "heartbeat": ts}
            except ValueError:
                return None
    except Exception:
        return None


def update_lock_heartbeat(lock_path: str) -> bool:
    """Update the heartbeat timestamp in the lock file."""
    lock_data = read_build_lock(lock_path)
    if lock_data is None:
        return False
    lock_data["heartbeat"] = time.time()
    try:
        with open(lock_path, "w", encoding="utf-8") as f:
            json.dump(lock_data, f)
        return True
    except Exception:
        return False


async def _async_heartbeat_loop(lock_path: str, interval: float = 60.0):
    """Async heartbeat loop that updates lock timestamp every interval seconds."""
    while os.path.exists(lock_path):
        update_lock_heartbeat(lock_path)
        await asyncio.sleep(interval)


def start_lock_heartbeat(lock_path: str, interval: float = 60.0):
    """Start a background heartbeat task for the lock."""
    if lock_path in _HEARTBEAT_TASKS:
        return
    try:
        loop = asyncio.get_running_loop()
        task = loop.create_task(_async_heartbeat_loop(lock_path, interval))
        _HEARTBEAT_TASKS[lock_path] = task
    except RuntimeError:
        stop_event = threading.Event()
        _HEARTBEAT_STOP_EVENTS[lock_path] = stop_event

        def _thread_loop():
            while not stop_event.is_set() and os.path.exists(lock_path):
                update_lock_heartbeat(lock_path)
                stop_event.wait(interval)

        t = threading.Thread(target=_thread_loop, daemon=True)
        t.start()
        _HEARTBEAT_THREADS[lock_path] = t


def stop_lock_heartbeat(lock_path: str):
    """Stop the heartbeat task for the lock."""
    task = _HEARTBEAT_TASKS.pop(lock_path, None)
    if task and not task.done():
        task.cancel()
    stop_event = _HEARTBEAT_STOP_EVENTS.pop(lock_path, None)
    if stop_event:
        stop_event.set()
    _HEARTBEAT_THREADS.pop(lock_path, None)


_BUILD_LOCK_STALE_TTL_S = 5 * 60


def is_build_lock_active(lock_path: str) -> bool:
    """
    Returns True if the lock is ACTIVE (heartbeat < 5 min AND PID alive).
    A lock is stale only if BOTH conditions are true:
    1. Heartbeat timestamp is older than 5 minutes
    2. The owning PID is no longer alive
    """
    lock_data = read_build_lock(lock_path)
    if lock_data is None:
        return False

    heartbeat_age = time.time() - lock_data.get("heartbeat", lock_data["timestamp"])

    if heartbeat_age < _BUILD_LOCK_STALE_TTL_S:
        return True

    pid = lock_data.get("pid", 0)
    if pid > 0 and _pid_is_alive(pid):
        return True

    return False


def remove_build_lock(lock_path: str) -> bool:
    """Remove the lock file and stop its heartbeat."""
    stop_lock_heartbeat(lock_path)
    try:
        if os.path.exists(lock_path):
            os.remove(lock_path)
        return True
    except Exception:
        return False
