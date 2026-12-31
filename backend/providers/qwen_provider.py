import os
import asyncio
import inspect
import functools
import threading
import httpx
import json
import logging
import time as _time
from providers.base_provider import BaseProvider

logger = logging.getLogger("QwenProvider")

_PYTHON_TYPE_TO_JSON = {
    "str": "string", "int": "integer", "float": "number",
    "bool": "boolean", "list": "array", "dict": "object",
}


def _fn_to_openai_tool(fn) -> dict:
    sig = inspect.signature(fn)
    properties = {}
    required = []
    for name, param in sig.parameters.items():
        ann = param.annotation
        if ann is inspect.Parameter.empty:
            json_type = "string"
        else:
            ann_name = ann.__name__ if hasattr(ann, "__name__") else str(ann)
            json_type = _PYTHON_TYPE_TO_JSON.get(ann_name, "string")
        properties[name] = {"type": json_type}
        if param.default is inspect.Parameter.empty:
            required.append(name)
    return {
        "type": "function",
        "function": {
            "name": fn.__name__,
            "description": (fn.__doc__ or "").strip(),
            "parameters": {
                "type": "object",
                "properties": properties,
                "required": required,
            },
        },
    }


_DEFAULT_API_BASE = "https://ws-ghu2x5pzia8itwe4.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1"
_DEFAULT_MAX_TOKENS = int(os.getenv("QWEN_MAX_TOKENS", "65536"))
# qwen4-max supports up to 131072 output tokens in non-thinking mode (262144 in thinking mode).
# This is the real model ceiling — callers may request up to this amount via max_tokens.
# Previously this file clamped EVERY call down to _DEFAULT_MAX_TOKENS (16384) regardless of
# what the caller asked for, silently truncating large file generations (index.tsx, app.py, etc.)
# that explicitly requested 32768/65536 tokens.
_HARD_MAX_TOKENS = int(os.getenv("QWEN_HARD_MAX_TOKENS", "131072"))

_CONCURRENCY_LIMIT = int(os.getenv("QWEN_CONCURRENCY", "20"))
_qwen_semaphores: dict = {}
_qwen_semaphores_lock = threading.Lock()


def _get_qwen_semaphore() -> asyncio.Semaphore:
    loop = asyncio.get_running_loop()
    loop_id = id(loop)
    with _qwen_semaphores_lock:
        if loop_id not in _qwen_semaphores:
            _qwen_semaphores[loop_id] = asyncio.Semaphore(_CONCURRENCY_LIMIT)
        return _qwen_semaphores[loop_id]


class QwenProvider(BaseProvider):
    def __init__(self, default_model: str = None):
        self.api_key = os.getenv("ALIBABA_API_KEY", "")
        self.api_base = os.getenv("ALIBABA_API_BASE", _DEFAULT_API_BASE)
        self.api_url = f"{self.api_base.rstrip('/')}/chat/completions"
        self.default_model = default_model or os.getenv("QWEN_MAX_MODEL", "qwen3:30b-a3b")

    async def generate(self, system_prompt: str, user_prompt: str, max_tokens: int = _DEFAULT_MAX_TOKENS, model: str = None, tools: list = None, max_tool_rounds: int = 200, session_id: str = None) -> str:
        if not self.api_key:
            raise ValueError("ALIBABA_API_KEY not set")

        chosen_model = (model or self.default_model).strip()
        safe_max_tokens = max(1, min(int(max_tokens or _DEFAULT_MAX_TOKENS), _HARD_MAX_TOKENS))

        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": user_prompt})

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        timeout = httpx.Timeout(connect=30.0, read=1200.0, write=30.0, pool=30.0)
        max_retries = 4
        backoff = 5

        if tools:
            tool_defs = [_fn_to_openai_tool(fn) for fn in tools if callable(fn)]
            tool_map = {fn.__name__: fn for fn in tools if callable(fn)}
            payload = {
                "model": chosen_model,
                "messages": messages,
                "max_tokens": safe_max_tokens,
                "temperature": 0.6,
                "tools": tool_defs,
                "tool_choice": "auto",
                "enable_thinking": False,
            }
            loop = asyncio.get_running_loop()

            async with _get_qwen_semaphore():
                for _round in range(max_tool_rounds):
                    for attempt in range(max_retries):
                        try:
                            async with httpx.AsyncClient(timeout=timeout) as client:
                                resp = await client.post(self.api_url, json=payload, headers=headers)
                            if resp.status_code == 429:
                                wait = backoff * (2 ** attempt)
                                logger.warning(f"Qwen 429 on tool round {_round} attempt {attempt + 1}, retrying in {wait}s...")
                                await asyncio.sleep(wait)
                                continue
                            if resp.status_code >= 400:
                                raise RuntimeError(f"Qwen API {resp.status_code}: {resp.text[:500]}")
                            data = resp.json()
                            choice = data["choices"][0]
                            msg = choice["message"]
                            tool_calls = msg.get("tool_calls") or []
                            if not tool_calls:
                                _finish_reason = choice.get("finish_reason")
                                _content = msg.get("content") or ""
                                if _finish_reason == "length":
                                    logger.warning(
                                        f"Qwen completion truncated by finish_reason='length' on tool round {_round} "
                                        f"for model '{chosen_model}' — {len(_content)} chars returned, "
                                        f"requested max_tokens={safe_max_tokens}. Accumulated conversation history "
                                        f"may be consuming most of the context window, leaving less room for "
                                        f"the completion than max_tokens requested."
                                    )
                                else:
                                    logger.info(f"Qwen completion finished with finish_reason='{_finish_reason}' ({len(_content)} chars).")
                                return _content
                            messages.append(msg)
                            for tc in tool_calls:
                                fn_name = tc["function"]["name"]
                                try:
                                    fn_args = json.loads(tc["function"].get("arguments") or "{}")
                                except json.JSONDecodeError:
                                    fn_args = {}
                                if session_id:
                                    try:
                                        from core.read_tracker import record_tool_call
                                        record_tool_call(session_id, fn_name, fn_args)
                                    except Exception:
                                        pass
                                fn = tool_map.get(fn_name)
                                _tool_start = _time.time()
                                if fn:
                                    try:
                                        tool_result = await loop.run_in_executor(
                                            None, functools.partial(fn, **fn_args)
                                        )
                                    except Exception as _te:
                                        tool_result = f"Error calling {fn_name}: {_te}"
                                else:
                                    tool_result = f"Error: Unknown tool '{fn_name}'"
                                _tool_elapsed = _time.time() - _tool_start
                                _result_preview = str(tool_result)[:120]
                                logger.info(f"Qwen tool call: {fn_name}({fn_args}) -> {_result_preview}")
                                try:
                                    from persona_logger import narrate
                                    narrate("Tool Audit", f"{fn_name}({json.dumps(fn_args, default=str)[:200]}) [{_tool_elapsed:.2f}s] -> {_result_preview}")
                                except Exception:
                                    pass
                                messages.append({
                                    "role": "tool",
                                    "tool_call_id": tc["id"],
                                    "content": str(tool_result),
                                })
                            payload["messages"] = messages
                            break
                        except RuntimeError:
                            raise
                        except Exception as e:
                            if attempt < max_retries - 1:
                                wait = backoff * (2 ** attempt)
                                error_type = type(e).__name__
                                error_msg = str(e) if str(e) else repr(e)
                                logger.warning(f"Qwen tool-call error on attempt {attempt + 1}: {error_type}: {error_msg}. Retrying in {wait}s...")
                                await asyncio.sleep(wait)
                            else:
                                raise

                # Round budget exhausted but the model still wanted to call tools.
                # Rather than discarding everything gathered so far, force a final
                # no-tools completion so the model summarizes/reports on what it
                # already found instead of the caller getting nothing at all.
                logger.warning(f"Qwen tool-calling loop exceeded {max_tool_rounds} rounds for model '{chosen_model}' — forcing final wrap-up completion.")
                
                messages.append({
                    "role": "user",
                    "content": "You have reached the tool-call limit for this task. Do not call any more tools. Based on everything you have gathered so far, provide your COMPLETE final answer/report now. Do not truncate or abbreviate — provide the full detailed report.",
                })
                wrapup_payload = {
                    "model": chosen_model,
                    "messages": messages,
                    "max_tokens": _HARD_MAX_TOKENS,
                    "temperature": 0.6,
                    "enable_thinking": False,
                }
                _accumulated_report = ""
                _max_continuation_rounds = 10
                for _cont_round in range(_max_continuation_rounds):
                    for attempt in range(max_retries):
                        try:
                            async with httpx.AsyncClient(timeout=timeout) as client:
                                resp = await client.post(self.api_url, json=wrapup_payload, headers=headers)
                            if resp.status_code == 429:
                                wait = backoff * (2 ** attempt)
                                await asyncio.sleep(wait)
                                continue
                            if resp.status_code >= 400:
                                raise RuntimeError(f"Qwen API {resp.status_code}: {resp.text[:500]}")
                            data = resp.json()
                            _choice = data["choices"][0]
                            _finish_reason = _choice.get("finish_reason")
                            _content = _choice["message"].get("content") or ""
                            _accumulated_report += _content
                            if _finish_reason == "length":
                                logger.info(
                                    f"Qwen wrap-up part {_cont_round + 1} truncated (finish_reason='length') — "
                                    f"{len(_content)} chars this part, {len(_accumulated_report)} total so far. "
                                    f"Continuing..."
                                )
                                messages.append({"role": "assistant", "content": _content})
                                messages.append({
                                    "role": "user",
                                    "content": "Continue your report from EXACTLY where you left off. Do not repeat any content. Output ONLY the remaining portion.",
                                })
                                wrapup_payload["messages"] = messages
                                break
                            else:
                                logger.info(f"Qwen wrap-up completion finished with finish_reason='{_finish_reason}' ({len(_content)} chars, total report: {len(_accumulated_report)} chars).")
                                return _accumulated_report
                        except RuntimeError:
                            raise
                        except Exception as e:
                            if attempt < max_retries - 1:
                                wait = backoff * (2 ** attempt)
                                await asyncio.sleep(wait)
                            else:
                                if _accumulated_report:
                                    logger.warning(f"Qwen wrap-up failed after {_cont_round + 1} parts but returning accumulated content ({len(_accumulated_report)} chars).")
                                    return _accumulated_report
                                raise RuntimeError(f"Qwen tool-calling loop exceeded {max_tool_rounds} rounds for model '{chosen_model}' and wrap-up completion also failed: {e}")
                if _accumulated_report:
                    logger.warning(f"Qwen wrap-up reached {_max_continuation_rounds} continuation rounds — returning accumulated content ({len(_accumulated_report)} chars).")
                    return _accumulated_report
                raise RuntimeError(f"Qwen wrap-up exceeded {_max_continuation_rounds} continuation rounds with no content for model '{chosen_model}'")

        payload = {
            "model": chosen_model,
            "messages": messages,
            "max_tokens": safe_max_tokens,
            "temperature": 0.6,
            "enable_thinking": False,
            "stream": True,
        }

        async with _get_qwen_semaphore():
            for attempt in range(max_retries):
                collected = []
                stream_resp = None
                try:
                    async with httpx.AsyncClient(timeout=timeout) as client:
                        stream_resp = await client.send(
                            client.build_request("POST", self.api_url, json=payload, headers=headers),
                            stream=True
                        )
                        try:
                            if stream_resp.status_code == 429:
                                err_body = ""
                                try:
                                    err_body = (await stream_resp.aread()).decode("utf-8", errors="replace")
                                except Exception:
                                    pass
                                wait = backoff * (2 ** attempt)
                                logger.warning(f"Qwen 429 rate limit on attempt {attempt + 1}, retrying in {wait}s...")
                                await asyncio.sleep(wait)
                                continue
                            if stream_resp.status_code >= 400:
                                err_body = ""
                                try:
                                    err_body = (await stream_resp.aread()).decode("utf-8", errors="replace")
                                except Exception:
                                    pass
                                raise RuntimeError(
                                    f"Qwen API {stream_resp.status_code} for model '{chosen_model}': {err_body[:500]}"
                                )
                            _stream_finish_reason = None
                            async for line in stream_resp.aiter_lines():
                                try:
                                    from llm_router import _BUILD_STOPPED as _bs
                                    if _bs:
                                        logger.info("STOP SIGNAL received mid-stream — aborting Qwen response")
                                        stream_resp.aclose()
                                        return ""
                                except ImportError:
                                    pass
                                if not line or not line.startswith("data: "):
                                    continue
                                data_str = line[6:]
                                if data_str == "[DONE]":
                                    break
                                try:
                                    chunk = json.loads(data_str)
                                    _fr = chunk["choices"][0].get("finish_reason")
                                    if _fr:
                                        _stream_finish_reason = _fr
                                    delta = chunk["choices"][0]["delta"].get("content", "")
                                    if delta:
                                        collected.append(delta)
                                except (json.JSONDecodeError, KeyError, IndexError):
                                    continue
                        finally:
                            await stream_resp.aclose()
                    _stream_text = "".join(collected)
                    if _stream_finish_reason == "length":
                        logger.warning(
                            f"Qwen streamed completion TRUNCATED by finish_reason='length' for model "
                            f"'{chosen_model}' — {len(_stream_text)} chars returned, requested "
                            f"max_tokens={safe_max_tokens}. Attempting retry with doubled max_tokens."
                        )
                        # Retry with higher max_tokens (double it, up to hard limit)
                        if attempt < max_retries - 1 and safe_max_tokens < _HARD_MAX_TOKENS:
                            payload['max_tokens'] = min(safe_max_tokens * 2, _HARD_MAX_TOKENS)
                            logger.info(f"Qwen retrying with max_tokens={payload['max_tokens']}")
                            wait = backoff * (2 ** attempt)
                            await asyncio.sleep(wait)
                            continue
                        else:
                            # Accumulate and continue instead of truncating
                            _accumulated_stream = _stream_text
                            _max_stream_continuations = 10
                            for _stream_cont in range(_max_stream_continuations):
                                logger.info(
                                    f"Qwen stream continuation {_stream_cont + 1}: accumulated {len(_accumulated_stream)} chars so far. Continuing..."
                                )
                                messages.append({"role": "assistant", "content": _stream_text})
                                messages.append({
                                    "role": "user",
                                    "content": "Continue from EXACTLY where you left off. Do not repeat any content. Output ONLY the remaining portion.",
                                })
                                payload["messages"] = messages
                                payload["max_tokens"] = _HARD_MAX_TOKENS
                                
                                # Stream the continuation
                                _cont_collected = []
                                _cont_stream_resp = None
                                try:
                                    async with httpx.AsyncClient(timeout=timeout) as client:
                                        _cont_stream_resp = await client.send(
                                            client.build_request("POST", self.api_url, json=payload, headers=headers),
                                            stream=True
                                        )
                                        if _cont_stream_resp.status_code >= 400:
                                            err_body = await _cont_stream_resp.aread()
                                            logger.warning(f"Stream continuation failed: {_cont_stream_resp.status_code}")
                                            break
                                        
                                        _cont_finish = None
                                        async for line in _cont_stream_resp.aiter_lines():
                                            try:
                                                from llm_router import _BUILD_STOPPED as _bs
                                                if _bs:
                                                    logger.info("STOP SIGNAL received mid-continuation — aborting Qwen response")
                                                    _cont_stream_resp.aclose()
                                                    return _accumulated_stream
                                            except ImportError:
                                                pass
                                            if not line or not line.startswith("data: "):
                                                continue
                                            data_str = line[6:]
                                            if data_str == "[DONE]":
                                                break
                                            try:
                                                chunk = json.loads(data_str)
                                                _fr = chunk["choices"][0].get("finish_reason")
                                                if _fr:
                                                    _cont_finish = _fr
                                                delta = chunk["choices"][0]["delta"].get("content", "")
                                                if delta:
                                                    _cont_collected.append(delta)
                                            except (json.JSONDecodeError, KeyError, IndexError):
                                                continue
                                except Exception as e:
                                    logger.warning(f"Stream continuation error: {e}")
                                    break
                                finally:
                                    if _cont_stream_resp:
                                        await _cont_stream_resp.aclose()
                                
                                _stream_text = "".join(_cont_collected)
                                _accumulated_stream += _stream_text
                                
                                if _cont_finish != "length":
                                    logger.info(f"Stream continuation complete. Total: {len(_accumulated_stream)} chars.")
                                    return _accumulated_stream
                            
                            logger.warning(f"Stream reached {_max_stream_continuations} continuations. Returning {len(_accumulated_stream)} chars.")
                            return _accumulated_stream
                    else:
                        logger.info(f"Qwen streamed completion finished with finish_reason='{_stream_finish_reason}' ({len(_stream_text)} chars).")
                    return _stream_text
                except RuntimeError:
                    if stream_resp:
                        await stream_resp.aclose()
                    raise
                except Exception as e:
                    if stream_resp:
                        await stream_resp.aclose()
                    if attempt < max_retries - 1:
                        wait = backoff * (2 ** attempt)
                        logger.warning(f"Qwen request error on attempt {attempt + 1}: {e}. Retrying in {wait}s...")
                        await asyncio.sleep(wait)
                    else:
                        raise

        raise RuntimeError(f"Qwen API rate limit exceeded after {max_retries} retries for model '{chosen_model}'")
