import asyncio
import logging
import time as _time
from google import genai
from google.genai import types
from core.config import Config
from persona_logger import narrate
from providers.local_qwen_provider import LocalQwenProvider
from datetime import datetime

logger = logging.getLogger("LLMClient")
logger.setLevel(logging.INFO)

config = Config()

# --- TOKEN OPTIMIZATION: PROMPT CACHING (Tier 1) ---
# Structures system instructions and core physics constants as immutable headers
# to trigger provider-side caching.
SYSTEM_CACHE_PREFIX = f"""
<cache-tier-1-immutable>
CORE SYSTEM INSTRUCTIONS:
- Act as the central intelligence for the platform.
- Maintain absolute high-fidelity in all technical builds.
- Adhere to the Reasoning Protocol and Modular Architecture.

CORE RUNTIME CONSTANTS:
- Workspace: {config.PROJECT_ROOT}
- Stack: FastAPI, React/Vite, PostgreSQL, Local Qwen 14B
- Deployment: Local Execution Environment
</cache-tier-1-immutable>
"""

TEXT_MIME_PREFIXES = ("text/",)
TEXT_MIME_EXACT = {
    "application/json", "application/xml", "application/javascript",
    "application/x-python", "application/x-sh", "application/x-yaml",
    "application/toml", "application/csv",
}

def _is_text_mime(mime: str) -> bool:
    return mime.startswith(TEXT_MIME_PREFIXES) or mime in TEXT_MIME_EXACT


def _build_attachment_parts(att) -> list:
    """Convert an attachment dict into a list of Part dicts for generate_content contents."""
    import base64
    if isinstance(att, str):
        return [{"text": att}]
    if not isinstance(att, dict):
        return [att]

    name = att.get("name", "file")
    mime = att.get("mimeType", "application/octet-stream")
    data = att.get("data", "")
    is_text = att.get("isText", False) or _is_text_mime(mime)

    if is_text:
        return [{"text": f"[Attached file: {name}]\n{data}"}]

    try:
        raw = base64.b64decode(data)
        return [{"inline_data": {"mime_type": mime, "data": raw}}]
    except Exception:
        return [{"text": f"[Attached file: {name} — could not decode binary data]"}]


def _build_sdk_parts(att) -> list:
    """Convert an attachment dict into a list of genai.types.Part objects for chat.send_message."""
    import base64
    if isinstance(att, str):
        return [genai.types.Part(text=att)]
    if not isinstance(att, dict):
        return [att]

    name = att.get("name", "file")
    mime = att.get("mimeType", "application/octet-stream")
    data = att.get("data", "")
    is_text = att.get("isText", False) or _is_text_mime(mime)

    if is_text:
        return [genai.types.Part(text=f"[Attached file: {name}]\n{data}")]

    try:
        raw = base64.b64decode(data)
        return [genai.types.Part(inline_data=genai.types.Blob(mime_type=mime, data=raw))]
    except Exception:
        return [genai.types.Part(text=f"[Attached file: {name} — could not decode binary data]")]


def get_client(api_version: str = "v1beta"):
    """Lazily initialize version-specific Gemini clients."""
    attr_name = f"_client_{api_version.replace('.', '_')}"
    if not hasattr(get_client, attr_name):
        if not config.GEMINI_API_KEY:
            logger.error("GEMINI_API_KEY is missing from configuration!")
        client = genai.Client(
            api_key=config.GEMINI_API_KEY,
            http_options={'api_version': api_version}
        )
        setattr(get_client, attr_name, client)
    return getattr(get_client, attr_name)


def reset_client(api_version: str = None):
    """Reset cached Gemini client(s) to force fresh HTTP connections on the next call.

    When asyncio.wait_for() times out, the thread running the Gemini SDK call cannot
    be cancelled — it continues as a zombie, holding the old client's connection pool
    slots open. If the fallback model uses the same cached client, it competes for
    those same slots and is often slow or stalled too. Resetting the client forces a
    brand-new connection pool for the fallback, completely isolated from zombie threads.
    """
    if api_version:
        attr_name = f"_client_{api_version.replace('.', '_')}"
        if hasattr(get_client, attr_name):
            delattr(get_client, attr_name)
    else:
        for attr in list(vars(get_client)):
            if attr.startswith("_client_"):
                delattr(get_client, attr)


def _scrub_api_keys(text: str) -> str:
    """Replace known API key values with ${ENV_VAR} placeholders.
    
    FIX 8b: Prevents API keys from being sent to LLMs. Real values stay in .env only.
    """
    import os
    import re
    
    # Map of env var names to patterns that identify their values
    key_patterns = {
        'WEATHER_API_KEY': r'[a-f0-9]{31,32}',
        'AIRNOW_API_KEY': r'[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}',
        'NASA_API_KEY': r'[a-zA-Z0-9]{40}',
        'NASA_FIRMS_API_KEY': r'[a-f0-9]{31,32}',
        'OPENWEATHER_API_KEY': r'[a-f0-9]{31,32}',
        'GEMINI_API_KEY': r'AIza[a-zA-Z0-9_-]{35}',
        'ALIBABA_API_KEY': r'sk-[a-zA-Z0-9]{32}',
        'DEEPSEEK_API_KEY': r'sk-[a-zA-Z0-9]{32}',
    }
    
    scrubbed = text
    for env_var, pattern in key_patterns.items():
        # Find all matches of this pattern
        matches = re.finditer(pattern, scrubbed)
        # Replace from end to start to preserve positions
        replacements = []
        for match in matches:
            key_value = match.group(0)
            # Verify this is actually an API key (not just a random hex string)
            # by checking if it appears near the env var name or in a key-like context
            context_start = max(0, match.start() - 50)
            context = scrubbed[context_start:match.end()]
            if (env_var.replace('_', ' ').lower() in context.lower() or
                'api' in context.lower() or
                'key' in context.lower() or
                len(key_value) >= 32):  # Long enough to be a key
                replacements.append((match.start(), match.end(), f'${{{env_var}}}'))
        
        # Apply replacements in reverse order
        for start, end, replacement in reversed(replacements):
            scrubbed = scrubbed[:start] + replacement + scrubbed[end:]
    
    return scrubbed


def _check_for_raw_keys(text: str) -> list:
    """Check if text contains potential raw API keys. Returns list of warnings."""
    import re
    
    warnings = []
    # Patterns that look like API keys
    suspicious_patterns = [
        (r'AIza[a-zA-Z0-9_-]{35}', 'GEMINI_API_KEY'),
        (r'sk-[a-zA-Z0-9]{32}', 'ALIBABA/DEEPSEEK_API_KEY'),
        (r'[a-f0-9]{32}', 'WEATHER/NASA_FIRMS_API_KEY'),
        (r'[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{12}', 'AIRNOW_API_KEY'),
    ]
    
    for pattern, key_name in suspicious_patterns:
        matches = re.finditer(pattern, text)
        for match in matches:
            # Check if it's already scrubbed
            context_start = max(0, match.start() - 10)
            context = text[context_start:match.end()]
            if f'${{{key_name}}}' not in context:
                warnings.append(f"Potential raw API key detected ({key_name} pattern) at position {match.start()}")
    
    return warnings

async def call_llm_async(model_name: str, prompt: str, system_instruction: str = "", tools: list = None, max_tokens: int = 65536, persona_name: str = "Integrity Monitor", history: list = None, attachments: list = None, blocked_models: list = None, thinking_level: str = None, disable_search: bool = False) -> dict:
    """Unified LLM entry point with version-aware routing, Tier-1 caching, and Thought Signature persistence."""
    if tools is not None and not isinstance(tools, list):
        logger.error(
            f"call_llm_async BUG: 'tools' received a {type(tools).__name__} (value={repr(tools)[:80]}) "
            f"instead of a list. This is almost always a positional-arg mistake — a persona name or "
            f"system instruction was passed at position 3 (the 'tools' slot) instead of using keyword "
            f"args. Setting tools=None to prevent SDK crash. Caller should use: "
            f"call_llm_async(model, prompt, system_instruction=..., persona_name=...)"
        )
        tools = None
    current_date = datetime.now().strftime("%B %d, %Y")
    
    # FIX 8b: Scrub API keys from prompt and system instruction before sending to LLM
    prompt = _scrub_api_keys(prompt)
    system_instruction = _scrub_api_keys(system_instruction)
    
    # Check for remaining raw keys and log warnings
    raw_key_warnings = _check_for_raw_keys(prompt) + _check_for_raw_keys(system_instruction)
    if raw_key_warnings:
        logger.warning(f"Potential raw API keys detected in LLM call: {'; '.join(raw_key_warnings[:3])}")
    
    # Tier 1: Cache-First Immutable Prefix
    full_system_instruction = f"{SYSTEM_CACHE_PREFIX}\n\nDate: {current_date}\n\n{system_instruction}"
    
    # Tier 3: Logic 3 - Request Reconstructor
    # Updated to 2026 SDK requirements: using list of Parts or strings for single-turn
    history_payload = []
    if history:
        for turn in history:
            role = "user" if turn["role"] == "user" else "model"
            part = {"text": turn["content"]}
            if role == "model" and turn.get("thought_signature"):
                part["thought_signature"] = turn["thought_signature"]
            history_payload.append({"role": role, "parts": [part]})
    
    # Current message parts — SDK requires Part dicts {"text": "..."}, NOT raw strings
    current_parts = [{"text": prompt}]
    if attachments:
        for att in attachments:
            current_parts += _build_attachment_parts(att)

    # Resolve "default" to the actual configured model before fast-path checks
    # so that Qwen/DeepSeek fast-paths trigger correctly when model_name="default"
    if not model_name or model_name == "default":
        model_name = config.DEFAULT_MODEL

    # Qwen fast-path — intercepts before Gemini chain for planning/building tasks
    if model_name and model_name.startswith("qwen"):
        from providers.qwen_provider import QwenProvider
        from llm_router import _BUILD_STOPPED, _ACTIVE_LLM_TASKS
        narrate(persona_name, f"Attempting connection to {model_name} (Qwen/Alibaba)...")
        try:
            _qw = QwenProvider()
            _qw_stop = asyncio.Event()

            async def _qw_heartbeat():
                _start = _time.time()
                while not _qw_stop.is_set():
                    await asyncio.sleep(15)
                    if _BUILD_STOPPED:
                        narrate(persona_name, "STOP SIGNAL RECEIVED — cancelling Qwen generation")
                        _qw_stop.set()
                        break
                    if not _qw_stop.is_set():
                        narrate(persona_name, f"Still generating with Qwen (Elapsed: {int(_time.time() - _start)}s)...")

            _qw_system = f"Date: {current_date}\n\n{system_instruction}".strip()
            _qw_hb_task = asyncio.create_task(_qw_heartbeat())
            _ACTIVE_LLM_TASKS.append(_qw_hb_task)
            # HARD CALL CEILING: httpx's read timeout only bounds the gap between
            # individual stream chunks, not the total call duration — a slow/stuck
            # generation that keeps trickling chunks can run unbounded (observed in
            # production logs: single calls hanging 15-35+ minutes), burning wall
            # clock time and LLM cost with no cap. Enforce an absolute ceiling here.
            _QW_MAX_CALL_SECONDS = 1200
            try:
                _qw_text = await asyncio.wait_for(
                    _qw.generate(
                        system_prompt=_qw_system,
                        user_prompt=prompt,
                        max_tokens=max_tokens,
                        model=model_name,
                        tools=tools if tools else None,
                    ),
                    timeout=_QW_MAX_CALL_SECONDS,
                )
            finally:
                _qw_stop.set()
                _qw_hb_task.cancel()
                try:
                    await _qw_hb_task
                except asyncio.CancelledError:
                    pass
                if _qw_hb_task in _ACTIVE_LLM_TASKS:
                    _ACTIVE_LLM_TASKS.remove(_qw_hb_task)
            if _BUILD_STOPPED:
                narrate(persona_name, "Build stopped — aborting Qwen response")
                return {"text": "ERROR: Build stopped by user", "thought_signature": None}
            narrate(persona_name, f"Qwen response received ({len(_qw_text)} chars).")
            return {"text": _qw_text, "thought_signature": None}
        except asyncio.TimeoutError:
            narrate(persona_name, f"Qwen call exceeded {_QW_MAX_CALL_SECONDS}s hard ceiling — aborting (no fallback configured).")
            return {"text": f"ERROR: Qwen call exceeded {_QW_MAX_CALL_SECONDS}s timeout", "thought_signature": None}
        except asyncio.CancelledError:
            narrate(persona_name, "Qwen generation cancelled by stop signal")
            return {"text": "ERROR: Generation cancelled", "thought_signature": None}
        except Exception as _qw_err:
            narrate(persona_name, f"Qwen failed after retries ({_qw_err}). Task aborted — no fallback configured.")
            return {"text": f"ERROR: Qwen unavailable — {_qw_err}", "thought_signature": None}

    # DeepSeek fast-path — intercepts before Gemini chain for targeted patch calls
    if model_name and model_name.startswith("deepseek"):
        from providers.deepseek_provider import DeepSeekProvider
        narrate(persona_name, f"Attempting connection to {model_name} (DeepSeek)...")
        try:
            _ds = DeepSeekProvider()
            _ds_stop = asyncio.Event()

            async def _ds_heartbeat():
                _start = _time.time()
                while not _ds_stop.is_set():
                    await asyncio.sleep(15)
                    if not _ds_stop.is_set():
                        narrate(persona_name, f"Still generating with DeepSeek (Elapsed: {int(_time.time() - _start)}s)...")

            # DeepSeek ignores Gemini-specific <cache-tier-1-immutable> hints,
            # so strip the cache prefix and only send the date + caller's
            # system_instruction.  This saves input tokens on every DeepSeek
            # call (the cache wrapper is ~400 chars repeated per file gen).
            _ds_system = f"Date: {current_date}\n\n{system_instruction}".strip()
            _ds_hb_task = asyncio.create_task(_ds_heartbeat())
            _DS_MAX_CALL_SECONDS = 1200
            try:
                _ds_text = await asyncio.wait_for(
                    _ds.generate(
                        system_prompt=_ds_system,
                        user_prompt=prompt,
                        max_tokens=max_tokens,
                        model=model_name,
                    ),
                    timeout=_DS_MAX_CALL_SECONDS,
                )
            finally:
                _ds_stop.set()
                _ds_hb_task.cancel()
                try:
                    await _ds_hb_task
                except asyncio.CancelledError:
                    pass
            narrate(persona_name, f"DeepSeek response received ({len(_ds_text)} chars).")
            return {"text": _ds_text, "thought_signature": None}
        except asyncio.TimeoutError:
            narrate(persona_name, f"DeepSeek call exceeded {_DS_MAX_CALL_SECONDS}s hard ceiling — aborting (no fallback configured).")
            return {"text": f"ERROR: DeepSeek call exceeded {_DS_MAX_CALL_SECONDS}s timeout", "thought_signature": None}
        except Exception as _ds_err:
            narrate(persona_name, f"DeepSeek failed ({_ds_err}). Task aborted — no fallback configured.")
            return {"text": f"ERROR: DeepSeek unavailable — {_ds_err}", "thought_signature": None}

    # GEMINI REMOVED: Gemini API credits are permanently exhausted (every call
    # fails with 402 RESOURCE_EXHAUSTED across all 8 configured models), so
    # cascading through the Gemini fallback chain was pure wasted latency
    # (~9s/turn) before eventually falling back anyway. Any caller that
    # reaches this point with a non-Qwen/DeepSeek model name (e.g. a stray
    # Gemini model constant) is redirected straight to the working, already
    # paid-for Qwen cloud provider instead.
    target_model = model_name if model_name and model_name != "default" else config.DEFAULT_MODEL
    if target_model != config.DEFAULT_MODEL:
        narrate(persona_name, f"Model '{target_model}' is no longer routable (Gemini removed) — redirecting to {config.DEFAULT_MODEL}.")
    return await call_llm_async(
        config.DEFAULT_MODEL, prompt, system_instruction=system_instruction, tools=tools,
        max_tokens=max_tokens, persona_name=persona_name, history=history,
        attachments=attachments, blocked_models=blocked_models, thinking_level=thinking_level,
        disable_search=disable_search,
    )

def call_llm(model_name: str, prompt: str, system_instruction: str = "", persona_name: str = "Integrity Monitor", history: list = None, attachments: list = None, blocked_models: list = None, max_tokens: int = 65536) -> dict:
    """Consolidated LLM entry point (blocking wrapper).

    Safe to call from:
      • a worker thread spawned via loop.run_in_executor (no current loop)
      • a synchronous script (no current loop anywhere)
      • inside a running event loop (re-entrant via nest_asyncio)
    """
    coro_factory = lambda: call_llm_async(
        model_name, prompt, system_instruction,
        persona_name=persona_name, history=history, attachments=attachments,
        blocked_models=blocked_models, max_tokens=max_tokens,
    )

    # Worker-thread path: no event loop present at all.  This is the common
    # case when called from RepairOrchestrator via run_in_executor.  Build a
    # fresh loop, run, and tear down — never touch the caller's main loop.
    try:
        running = asyncio.get_running_loop()
    except RuntimeError:
        running = None

    if running is None:
        new_loop = asyncio.new_event_loop()
        try:
            return new_loop.run_until_complete(coro_factory())
        finally:
            try:
                new_loop.close()
            except Exception:
                pass

    # Re-entrant path: caller is already inside an event loop (e.g. an async
    # FastAPI handler that, mid-flight, invoked a sync helper).  nest_asyncio
    # patches the running loop so run_until_complete works recursively.
    import nest_asyncio
    nest_asyncio.apply(running)
    return running.run_until_complete(coro_factory())
