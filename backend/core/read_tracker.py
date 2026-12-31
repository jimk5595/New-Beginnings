"""Read-before-claim tracker.

Records which files a persona actually READ via tools during a session, so the
verification gate can reject bug-report claims that cite file:line locations the
model never actually opened. This is the enforcement layer behind the grounding
rules in the diagnostic prompt — the prompt asks the model to read before citing;
this module checks that it actually did.

Usage:
    from core.read_tracker import record_read, get_reads, reset_session

    record_read("session_123", "backend/llm_router.py", full=True)
    record_read("session_123", "backend/llm_router.py", start=100, end=200)
    record_read("session_123", "backend/llm_router.py", grep_only=True)

    get_reads("session_123")  # -> {"backend/llm_router.py": {"full": False, "ranges": [(100,200)], "grepped": True}}
"""

import threading

_READ_TOOLS = {"FS_READ_FILE", "FS_READ_FILE_LINES", "FS_SEARCH_IN_FILE", "FS_GREP"}

_lock = threading.Lock()
_sessions = {}  # session_id -> {normalized_path -> read_record}


def _normalize(path: str) -> str:
    """Normalizes a file path to a comparable forward-slash, lowercase form."""
    if not path:
        return ""
    return str(path).replace("\\", "/").lower().strip()


def record_read(session_id: str, path: str, full: bool = False, start: int = None, end: int = None, grep_only: bool = False):
    """Records that a file was read (fully, by line range, or by grep) in a session."""
    if not session_id or not path:
        return
    norm = _normalize(path)
    if not norm:
        return
    with _lock:
        sess = _sessions.setdefault(session_id, {})
        rec = sess.setdefault(norm, {"full": False, "ranges": [], "grepped": False})
        if full:
            rec["full"] = True
        elif start is not None and end is not None:
            rec["ranges"].append((int(start), int(end)))
        elif grep_only:
            rec["grepped"] = True


def record_tool_call(session_id: str, tool_name: str, args: dict):
    """Records a read from a tool call's name + arguments.

    Maps tool names to their read semantics:
      FS_READ_FILE      -> full file read
      FS_READ_FILE_LINES -> line-range read
      FS_SEARCH_IN_FILE / FS_GREP -> grep-only (partial visibility)
    """
    if tool_name not in _READ_TOOLS:
        return
    path = None
    if isinstance(args, dict):
        path = args.get("path") or args.get("file_path") or args.get("target_file")
    if not path:
        return
    if tool_name == "FS_READ_FILE":
        record_read(session_id, path, full=True)
    elif tool_name == "FS_READ_FILE_LINES":
        record_read(session_id, path, start=args.get("start_line"), end=args.get("end_line"))
    elif tool_name in ("FS_SEARCH_IN_FILE", "FS_GREP"):
        record_read(session_id, path, grep_only=True)


def get_reads(session_id: str) -> dict:
    """Returns the read record for a session: {normalized_path -> record}."""
    with _lock:
        return dict(_sessions.get(session_id, {}))


def was_read(session_id: str, path: str) -> dict:
    """Returns the read record for a specific path, or None if never read."""
    with _lock:
        return _sessions.get(session_id, {}).get(_normalize(path))


def cover_range(session_id: str, path: str, line_no: int) -> bool:
    """True if the model read the specific line (or the whole file) in this session."""
    rec = was_read(session_id, path)
    if not rec:
        return False
    if rec["full"]:
        return True
    return any(start <= line_no <= end for start, end in rec["ranges"])


def reset_session(session_id: str):
    """Clears the read record for a session (call at the start of a new diagnostic)."""
    with _lock:
        _sessions.pop(session_id, None)


def reset_all():
    """Clears all session records (e.g. on server restart)."""
    with _lock:
        _sessions.clear()