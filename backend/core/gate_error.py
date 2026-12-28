"""
Phase 2.2: GateError exception class and fail-loud policy.

A gate that errors is a gate that fails. Every swallowed exception in
validation/repair paths must be recorded as a typed GateError and surfaced
in the diagnostic, never silently absorbed.
"""


class GateError(Exception):
    """
    Raised when a validation or repair gate encounters an error.
    
    Unlike generic Exception, GateError carries structured context:
    - gate_name: which gate failed (e.g., "esbuild_validation", "render_check")
    - module_name: which module was being validated
    - cause: the underlying exception or error message
    - recoverable: whether the gate can be retried
    
    Usage:
        try:
            result = run_some_gate()
        except Exception as e:
            raise GateError(
                gate_name="esbuild_validation",
                module_name="weather",
                cause=e
            ) from e
    """
    
    def __init__(
        self,
        gate_name: str,
        module_name: str,
        cause: str | Exception = "",
        recoverable: bool = True,
        details: dict | None = None,
    ):
        self.gate_name = gate_name
        self.module_name = module_name
        self.recoverable = recoverable
        self.details = details or {}
        
        cause_str = str(cause) if cause else "unknown"
        self.cause = cause_str
        
        super().__init__(
            f"Gate '{gate_name}' failed for module '{module_name}': {cause_str}"
        )
    
    def to_dict(self) -> dict:
        """Serialize to dict for diagnostic reporting."""
        return {
            "gate_name": self.gate_name,
            "module_name": self.module_name,
            "cause": self.cause,
            "recoverable": self.recoverable,
            "details": self.details,
        }


class GateErrorCollector:
    """
    Collects GateErrors during a validation/repair cycle so they can be
    surfaced in the diagnostic report instead of being silently swallowed.
    
    Usage:
        collector = GateErrorCollector()
        try:
            run_some_gate()
        except Exception as e:
            collector.record("gate_name", "module_name", e)
        
        # Later, include in diagnostic
        errors = collector.get_all()
    """
    
    def __init__(self):
        self._errors: list[GateError] = []
    
    def record(
        self,
        gate_name: str,
        module_name: str,
        cause: str | Exception,
        recoverable: bool = True,
        details: dict | None = None,
    ) -> GateError:
        """Record a gate error."""
        error = GateError(
            gate_name=gate_name,
            module_name=module_name,
            cause=cause,
            recoverable=recoverable,
            details=details,
        )
        self._errors.append(error)
        return error
    
    def record_if_exception(self, gate_name: str, module_name: str, e: Exception) -> None:
        """Record an exception as a GateError if it isn't already one."""
        if isinstance(e, GateError):
            if e not in self._errors:
                self._errors.append(e)
        else:
            self.record(gate_name, module_name, e)
    
    def get_all(self) -> list[dict]:
        """Get all recorded gate errors as dicts."""
        return [e.to_dict() for e in self._errors]
    
    def get_recoverable(self) -> list[dict]:
        """Get only recoverable gate errors."""
        return [e.to_dict() for e in self._errors if e.recoverable]
    
    def get_blocking(self) -> list[dict]:
        """Get only non-recoverable (blocking) gate errors."""
        return [e.to_dict() for e in self._errors if not e.recoverable]
    
    def has_errors(self) -> bool:
        """Check if any gate errors were recorded."""
        return len(self._errors) > 0
    
    def count(self) -> int:
        """Number of recorded gate errors."""
        return len(self._errors)
    
    def clear(self) -> None:
        """Clear all recorded errors."""
        self._errors.clear()
    
    def summary(self) -> str:
        """Human-readable summary of gate errors."""
        if not self._errors:
            return "No gate errors"
        blocking = len([e for e in self._errors if not e.recoverable])
        recoverable = len(self._errors) - blocking
        parts = []
        if blocking:
            parts.append(f"{blocking} blocking")
        if recoverable:
            parts.append(f"{recoverable} recoverable")
        return f"{len(self._errors)} gate error(s): {', '.join(parts)}"
