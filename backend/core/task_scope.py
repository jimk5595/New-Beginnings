"""
Per-task (not per-process) scoping for CURRENT_MODULE / CURRENT_TASK_CATEGORY.

Previously these were stored in os.environ, which is a single process-wide dict.
Builds/repairs run concurrently as asyncio Tasks sharing one process, so one
task's _clear_task_scope() (which runs in its own `finally` block the instant
THAT task finishes) could wipe out os.environ["CURRENT_MODULE"]/
["CURRENT_TASK_CATEGORY"] while a second task was still mid-build relying on
those same keys being set to ITS module. Depending on timing this let a repair
run completely unscoped (eliza_file_guard.py falls back to "executive"/no
module, i.e. full filesystem write access) or scoped to the WRONG module,
letting one task's repair silently write into a different module's folder.

contextvars.ContextVar is the correct fix: each asyncio Task gets its own
Context, and a ContextVar.set() performed inside a running task is only
visible within that task (and any children it spawns), never to sibling tasks
or the caller that created it — giving the same "set once per task" semantics
the code always intended, without the cross-task interference of os.environ.
"""
import contextvars

_current_module_var: contextvars.ContextVar[str] = contextvars.ContextVar(
    "current_module", default=""
)
_current_category_var: contextvars.ContextVar[str] = contextvars.ContextVar(
    "current_task_category", default=""
)


def set_task_scope(category: str, module_name: str = "") -> None:
    _current_category_var.set(category or "")
    _current_module_var.set(module_name or "")


def clear_task_scope() -> None:
    _current_category_var.set("")
    _current_module_var.set("")


def get_current_module() -> str:
    return _current_module_var.get()


def get_current_task_category() -> str:
    return _current_category_var.get()
