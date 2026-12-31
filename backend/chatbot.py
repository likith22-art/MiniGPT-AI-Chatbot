"""Google Gemini API integration using the official google-genai SDK."""

from __future__ import annotations

import asyncio
import logging
import os
import random
import threading
import time
from typing import Any, AsyncGenerator

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

logger = logging.getLogger("minigpt.chatbot")

DEFAULT_MODEL_FALLBACK = "gemini-3.8-flash"

# Per-attempt HTTP timeout in milliseconds (prevents hanging indefinitely).
HTTP_TIMEOUT_MS = 18000

# Retry policy for temporary errors (ONLY before any text chunk is streamed).
MAX_RETRIES_5XX = 2        # 503/500 fast rejections: up to 3 attempts total
MAX_RETRIES_429_RATE = 1   # Transient per-minute 429 rate limit: up to 2 attempts total
BASE_BACKOFF_SECONDS = 0.6

# Models confirmed in client.models.list() for this API key.
# Flash-Lite models verified with <1.5s live streaming TTFT; 3.8 Flash kept as default.
AVAILABLE_MODELS = [
    {
        "id": "gemini-3.8-flash",
        "name": "Gemini 3.8 Flash",
        "description": "Default flagship Flash model. May occasionally hit temporary high demand.",
    },
    {
        "id": "gemini-3.1-flash-lite",
        "name": "Gemini 3.1 Flash-Lite",
        "description": "Verified fastest model (~0.9s). Recommended fallback when 3.8 Flash is busy.",
    },
    {
        "id": "gemini-3.5-flash-lite",
        "name": "Gemini 3.5 Flash-Lite",
        "description": "Verified fast model (~1.0s) with balanced everyday quality.",
    },
    {
        "id": "gemini-flash-lite-latest",
        "name": "Gemini Flash-Lite Latest",
        "description": "Verified rolling latest Flash-Lite alias for fast streaming.",
    },
]

# Ordered list of verified fast alternatives offered when the active model fails.
FALLBACK_MODEL_IDS = [
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
]


class ChatbotError(Exception):
    """User-friendly error wrapper that never leaks secret values."""

    def __init__(
        self,
        message: str,
        code: str = "ai_error",
        status_code: int = 500,
        model: str | None = None,
        suggested_models: list[dict[str, str]] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.model = model
        self.suggested_models = suggested_models or []


def is_api_key_configured() -> bool:
    key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not key or key == "your_gemini_api_key_here":
        return False
    return True


def get_default_model() -> str:
    return (os.getenv("GEMINI_MODEL") or DEFAULT_MODEL_FALLBACK).strip() or DEFAULT_MODEL_FALLBACK


def get_model_display_name(model_id: str | None) -> str:
    mid = (model_id or "").strip()
    for m in AVAILABLE_MODELS:
        if m["id"] == mid:
            return m["name"]
    return mid or get_default_model()


def get_fallback_models(current_model: str | None, limit: int = 2) -> list[dict[str, str]]:
    """Return verified alternative models, strictly excluding the active/failing model."""
    current = (current_model or "").strip().lower()
    by_id = {m["id"]: m for m in AVAILABLE_MODELS}
    results: list[dict[str, str]] = []
    for mid in FALLBACK_MODEL_IDS:
        if mid.lower() != current and mid in by_id:
            results.append({"id": mid, "name": by_id[mid]["name"]})
            if len(results) >= limit:
                return results
    for m in AVAILABLE_MODELS:
        if m["id"].lower() != current and all(r["id"] != m["id"] for r in results):
            results.append({"id": m["id"], "name": m["name"]})
            if len(results) >= limit:
                break
    return results


def _alternative_models_hint(current_model: str | None) -> str:
    alternatives = [f"`{m['id']}`" for m in get_fallback_models(current_model, limit=2)]
    if alternatives:
        return " or ".join(alternatives)
    return "another available model"


def _create_client() -> genai.Client:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        raise ChatbotError(
            "Gemini API key is not configured yet. Copy `backend/.env.example` to `backend/.env`, "
            "add your `GEMINI_API_KEY` from Google AI Studio (https://aistudio.google.com/apikey), "
            "and restart the backend server.",
            code="missing_api_key",
            status_code=503,
        )
    # Disable opaque SDK retries so our own cancel-aware retry logic manages backoff & timeouts.
    http_opts = types.HttpOptions(
        timeout=HTTP_TIMEOUT_MS,
        retry_options=types.HttpRetryOptions(attempts=1) if hasattr(types, "HttpRetryOptions") else None,
    )
    return genai.Client(api_key=api_key, http_options=http_opts)


def build_system_instruction(
    assistant_prompt: str,
    global_custom_prompt: str = "",
    conversation_custom_prompt: str = "",
    language: str = "English",
    response_style: str = "balanced",
) -> str:
    parts: list[str] = []
    if assistant_prompt and assistant_prompt.strip():
        parts.append(assistant_prompt.strip())

    style_instructions = {
        "concise": "Prefer concise, direct, well-organized answers without unnecessary filler.",
        "detailed": "Provide thorough, comprehensive explanations with examples and context when helpful.",
        "balanced": "Match your answer length and depth naturally to the user's question.",
    }
    if response_style in style_instructions:
        parts.append(f"Response style preference: {style_instructions[response_style]}")

    if language and language.strip() and language.strip().lower() != "auto":
        parts.append(
            f"Default response language: {language.strip()}. "
            "If the user explicitly writes in another language, reply in their language."
        )

    if global_custom_prompt and global_custom_prompt.strip():
        parts.append(f"User global instructions:\n{global_custom_prompt.strip()}")

    if conversation_custom_prompt and conversation_custom_prompt.strip():
        parts.append(f"Conversation-specific instructions:\n{conversation_custom_prompt.strip()}")

    return "\n\n".join(parts)


def build_gemini_contents(messages: list[dict[str, Any]]) -> list[types.Content]:
    """Convert stored SQLite messages into Gemini multi-turn Content history."""
    contents: list[types.Content] = []
    for msg in messages:
        # Skip empty error messages so they do not pollute future context.
        if msg.get("error"):
            continue
        text = (msg.get("content") or "").strip()
        if not text:
            continue
        role = "model" if msg.get("role") == "model" else "user"

        # Merge consecutive same-role entries if any exist (e.g., after deleted messages)
        if contents and contents[-1].role == role:
            existing_text = contents[-1].parts[0].text or ""
            contents[-1] = types.Content(
                role=role,
                parts=[types.Part.from_text(text=f"{existing_text}\n\n{text}")],
            )
        else:
            contents.append(
                types.Content(
                    role=role,
                    parts=[types.Part.from_text(text=text)],
                )
            )
    return contents


def _classify_retry_max(exc: Exception) -> int:
    """Return max retries for temporary errors; 0 for permanent errors or timeouts."""
    if isinstance(exc, ChatbotError):
        return 0
    raw = str(exc) or exc.__class__.__name__
    lower = raw.lower()
    status_code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    try:
        status_int = int(status_code) if status_code is not None else None
    except (TypeError, ValueError):
        status_int = None

    # Never retry permanent client/auth/model errors
    if status_int in (400, 401, 403, 404):
        return 0
    if "api_key_invalid" in lower or ("api key" in lower and "invalid" in lower):
        return 0
    if "no longer available" in lower or "not found" in lower:
        return 0

    # Never retry billing/plan quota exhaustion (won't clear on immediate retry)
    if "exceeded your current quota" in lower or "billing details" in lower:
        return 0

    # Avoid doubling user wait after a full read timeout
    if "timed out" in lower or "timeout" in lower:
        return 0

    # Transient per-minute rate limit
    if status_int == 429 or "rate limit" in lower:
        return MAX_RETRIES_429_RATE

    # Temporary server unavailability / high demand spikes
    if (status_int is not None and status_int >= 500) or "high demand" in lower or "unavailable" in lower:
        return MAX_RETRIES_5XX

    return 0


def map_gemini_error(exc: Exception, model_name: str | None = None) -> ChatbotError:
    """Convert SDK/network exceptions into clear, safe, actionable messages."""
    if isinstance(exc, ChatbotError):
        return exc

    raw = str(exc) or exc.__class__.__name__
    lower = raw.lower()
    status_code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    try:
        status_int = int(status_code) if status_code is not None else None
    except (TypeError, ValueError):
        status_int = None

    active_model = (model_name or get_default_model()).strip()
    alt_hint = _alternative_models_hint(active_model)
    suggestions = get_fallback_models(active_model, limit=2)

    if isinstance(exc, genai_errors.APIError) or status_int is not None:
        if status_int == 400 and ("api key" in lower or "api_key_invalid" in lower):
            return ChatbotError(
                "Your Gemini API key appears to be invalid. Please verify `GEMINI_API_KEY` in `backend/.env`.",
                code="invalid_api_key",
                status_code=401,
                model=active_model,
            )
        if status_int in (401, 403) or "permission" in lower or "unauthenticated" in lower:
            return ChatbotError(
                "Authentication failed with the Gemini API. Please check that your API key is valid and enabled.",
                code="auth_error",
                status_code=401,
                model=active_model,
            )
        if status_int == 404 or "not found" in lower or "no longer available" in lower:
            return ChatbotError(
                f"The selected Gemini model (`{active_model}`) is unavailable or not supported for this API key. "
                f"Try switching to {alt_hint}.",
                code="model_not_found",
                status_code=404,
                model=active_model,
                suggested_models=suggestions,
            )
        if status_int == 429 or "rate limit" in lower or "quota" in lower or "resource_exhausted" in lower:
            is_quota = "exceeded your current quota" in lower or "billing details" in lower
            detail = (
                f"API quota exceeded for `{active_model}` on your current plan."
                if is_quota
                else f"Gemini API rate limit reached for `{active_model}`. Please wait a moment and try again."
            )
            return ChatbotError(
                f"{detail} You can also switch to {alt_hint}.",
                code="quota_exceeded" if is_quota else "rate_limit",
                status_code=429,
                model=active_model,
                suggested_models=suggestions,
            )
        if status_int and status_int >= 500:
            if "high demand" in lower or "unavailable" in lower or "overloaded" in lower:
                return ChatbotError(
                    f"The Gemini model (`{active_model}`) is temporarily experiencing high demand. "
                    f"Please wait a moment and try again, or switch to {alt_hint}.",
                    code="model_busy",
                    status_code=503,
                    model=active_model,
                    suggested_models=suggestions,
                )
            return ChatbotError(
                f"Google's Gemini service is temporarily unavailable for `{active_model}`. "
                f"Please try again shortly or switch to {alt_hint}.",
                code="upstream_error",
                status_code=503,
                model=active_model,
                suggested_models=suggestions,
            )

    if "api_key" in lower and ("invalid" in lower or "not valid" in lower):
        return ChatbotError(
            "Your Gemini API key appears to be invalid. Please double-check `backend/.env`.",
            code="invalid_api_key",
            status_code=401,
            model=active_model,
        )
    if "quota" in lower or "429" in lower or "rate limit" in lower:
        return ChatbotError(
            f"Gemini API rate limit reached for `{active_model}`. Please pause briefly and retry or try {alt_hint}.",
            code="rate_limit",
            status_code=429,
            model=active_model,
            suggested_models=suggestions,
        )
    if "timed out" in lower or "timeout" in lower:
        return ChatbotError(
            f"The Gemini model (`{active_model}`) timed out after {HTTP_TIMEOUT_MS // 1000}s without responding. "
            f"Try retrying or switching to {alt_hint} for faster replies.",
            code="model_timeout",
            status_code=504,
            model=active_model,
            suggested_models=suggestions,
        )
    if any(tok in lower for tok in ("connect", "network", "dns", "nodename", "getaddrinfo")):
        return ChatbotError(
            "Unable to reach Google Gemini servers. Please check your internet connection and try again.",
            code="network_error",
            status_code=503,
            model=active_model,
        )

    logger.error("Gemini API error (%s) for model=%s", exc.__class__.__name__, active_model)
    return ChatbotError(
        f"Sorry, something went wrong while generating a response from `{active_model}`. Please try again.",
        code="ai_error",
        status_code=500,
        model=active_model,
        suggested_models=suggestions,
    )


async def stream_gemini_response(
    messages: list[dict[str, Any]],
    system_instruction: str,
    model: str | None = None,
    temperature: float = 0.7,
    stop_event: threading.Event | None = None,
) -> AsyncGenerator[str, None]:
    """Stream real chunks from Google Gemini API with controlled retries & timeouts."""
    client = _create_client()
    chosen_model = (model or get_default_model()).strip() or get_default_model()
    contents = build_gemini_contents(messages)
    if not contents:
        raise ChatbotError(
            "Cannot send an empty conversation to Gemini.",
            code="empty_input",
            status_code=400,
            model=chosen_model,
        )

    cfg_kwargs: dict[str, Any] = {
        "system_instruction": system_instruction or None,
        "temperature": max(0.0, min(2.0, float(temperature))),
    }
    if hasattr(types, "AutomaticFunctionCallingConfig"):
        cfg_kwargs["automatic_function_calling"] = types.AutomaticFunctionCallingConfig(disable=True)
    config = types.GenerateContentConfig(**cfg_kwargs)

    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[tuple[str, Any]] = asyncio.Queue()

    def _producer() -> None:
        attempt = 0
        yielded_any = False
        started_at = time.perf_counter()

        while True:
            if stop_event and stop_event.is_set():
                loop.call_soon_threadsafe(queue.put_nowait, ("done", None))
                return

            try:
                logger.info(
                    "Streaming response from Gemini model=%s (attempt=%d)",
                    chosen_model,
                    attempt + 1,
                )
                response_stream = client.models.generate_content_stream(
                    model=chosen_model,
                    contents=contents,
                    config=config,
                )
                for chunk in response_stream:
                    if stop_event and stop_event.is_set():
                        break
                    text = getattr(chunk, "text", None)
                    if text:
                        if not yielded_any:
                            yielded_any = True
                            logger.info(
                                "Gemini model=%s first token in %.2fs",
                                chosen_model,
                                time.perf_counter() - started_at,
                            )
                        loop.call_soon_threadsafe(queue.put_nowait, ("delta", text))
                loop.call_soon_threadsafe(queue.put_nowait, ("done", None))
                return
            except Exception as exc:  # noqa: BLE001
                max_retries = 0 if yielded_any else _classify_retry_max(exc)
                if attempt < max_retries and not (stop_event and stop_event.is_set()):
                    delay = BASE_BACKOFF_SECONDS * (2 ** attempt) + random.uniform(0.0, 0.25)
                    logger.warning(
                        "Transient Gemini error (%s) for model=%s on attempt %d/%d; retrying in %.2fs",
                        exc.__class__.__name__,
                        chosen_model,
                        attempt + 1,
                        max_retries + 1,
                        delay,
                    )
                    attempt += 1
                    if stop_event:
                        if stop_event.wait(timeout=delay):
                            loop.call_soon_threadsafe(queue.put_nowait, ("done", None))
                            return
                    else:
                        time.sleep(delay)
                    continue
                loop.call_soon_threadsafe(queue.put_nowait, ("error", exc))
                return

    worker = threading.Thread(target=_producer, daemon=True)
    worker.start()

    while True:
        if stop_event and stop_event.is_set():
            break
        try:
            kind, payload = await asyncio.wait_for(queue.get(), timeout=0.25)
        except asyncio.TimeoutError:
            continue

        if kind == "delta":
            yield payload
        elif kind == "done":
            break
        elif kind == "error":
            raise map_gemini_error(payload, model_name=chosen_model)
