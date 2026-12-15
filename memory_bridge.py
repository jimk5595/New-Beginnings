# This used to be:
#   from backend.memory_system.memory_core import MemoryEngine
#   from backend.system_config import OFFICIAL_FILE_MAP
#   _engine = MemoryEngine()
#
# backend/system_config.py does not exist anywhere in the repo, so this module
# could never be imported successfully. Its only caller, eliza_file_guard.py,
# wraps the import in `except Exception: pass`, so the failure was silent and
# file-operation audit logging simply never ran. Fixed by dropping the
# nonexistent OFFICIAL_FILE_MAP dependency (integrity checking against a file
# map that doesn't exist) and lazily constructing MemoryEngine so importing
# this module doesn't force a DB connection (and doesn't raise at import time
# if DATABASE_URL isn't configured in this process).
_engine = None


def _get_engine():
    global _engine
    if _engine is None:
        from backend.memory_system.memory_core import MemoryEngine
        _engine = MemoryEngine()
    return _engine


def quick_save(category: str, data: dict):
    """
    Exposes the memory module to the agent system for rapid persistence.
    Categories: 'lessons_learned', 'family_profiles', 'build_registry', 'file_operations'
    """
    try:
        _get_engine().log_experience(category, data)
        return True
    except Exception as e:
        print(f"Memory Bridge Error: {e}")
        return False


def get_recent_context(category: str, limit: int = 5):
    """
    Retrieves the most recent context for a category.
    """
    try:
        return _get_engine().retrieve_context(category, limit)
    except Exception as e:
        print(f"Memory Bridge Error: {e}")
        return []
