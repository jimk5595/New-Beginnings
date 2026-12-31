import asyncio
import httpx
import json
import logging
from providers.base_provider import BaseProvider

logger = logging.getLogger("LocalQwenProvider")

class LocalQwenProvider(BaseProvider):
    def __init__(self, model_id: str, port: int = 11434):
        self.model_id = model_id
        self.port = port
        self.base_url = f"http://localhost:{self.port}"

    async def _ensure_ollama_running(self):
        try:
            async with httpx.AsyncClient() as client:
                resp = await client.get(f"{self.base_url}/api/tags", timeout=2.0)
                if resp.status_code == 200:
                    return True
        except (httpx.ConnectError, httpx.TimeoutException):
            pass
        except Exception:
            pass

        logger.warning("Ollama is not responding. Ensure Ollama is running.")
        return False

    async def generate(self, system_prompt: str, user_prompt: str, history: list = None, previous_response: str = None) -> str:
        if not await self._ensure_ollama_running():
            return "Error: Ollama is not running."

        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        
        # Add chat history if provided
        if history:
            for turn in history:
                role = turn.get("role", "")
                content = turn.get("content", "") or ""
                if role and content:
                    messages.append({"role": role, "content": content})
        
        messages.append({"role": "user", "content": user_prompt})

        if previous_response:
            messages.append({"role": "assistant", "content": previous_response})
            messages.append({"role": "user", "content": "Continue exactly from where you left off. Output the rest of your response now — no re-explanation, just continue."})

        payload = {
            "model": self.model_id,
            "messages": messages,
            "stream": True,
            "options": {
                "temperature": 0.7,
                "num_predict": 300000
            }
        }

        try:
            from llm_router import _BUILD_STOPPED
            if _BUILD_STOPPED:
                logger.info("STOP SIGNAL received before Ollama call — aborting")
                return ""
        except ImportError:
            pass

        collected = []
        try:
            async with httpx.AsyncClient() as client:
                _ollama_timeout = httpx.Timeout(connect=30.0, read=15000.0, write=30.0, pool=30.0)
                async with client.stream(
                    "POST",
                    f"{self.base_url}/api/chat",
                    json=payload,
                    timeout=_ollama_timeout
                ) as resp:
                    if resp.status_code != 200:
                        error_body = await resp.aread()
                        return f"Error from Ollama: {error_body.decode('utf-8', errors='replace')}"

                    async for line in resp.aiter_lines():
                        try:
                            from llm_router import _BUILD_STOPPED as _bs
                            if _bs:
                                logger.info("STOP SIGNAL received mid-stream — aborting Ollama response")
                                return "".join(collected)
                        except ImportError:
                            pass

                        if not line:
                            continue
                        try:
                            chunk = json.loads(line)
                            if chunk.get("done", False):
                                break
                            message = chunk.get("message", {})
                            content = message.get("content", "")
                            if content:
                                collected.append(content)
                        except json.JSONDecodeError:
                            continue

        except Exception as e:
            return f"Exception in Ollama generation: {str(e)}"

        return "".join(collected).strip()
