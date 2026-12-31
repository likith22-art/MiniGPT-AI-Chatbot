"""FastAPI backend server for MiniGPT."""

from __future__ import annotations

import json
import logging
import os
import threading
import uuid
from pathlib import Path
from typing import Any, AsyncGenerator

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

# Load backend/.env before reading environment variables
ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)

from .chatbot import (  # noqa: E402
    AVAILABLE_MODELS,
    ChatbotError,
    build_system_instruction,
    get_default_model,
    get_model_display_name,
    is_api_key_configured,
    stream_gemini_response,
)
from .database import Database, make_title  # noqa: E402
from .models import (  # noqa: E402
    AssistantCreate,
    AssistantUpdate,
    ChatStreamRequest,
    ConversationCreate,
    ConversationUpdate,
    FeedbackUpdate,
    SettingsUpdate,
    StopStreamRequest,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("minigpt.api")

APP_VERSION = "1.0.0"

app = FastAPI(
    title="MiniGPT API",
    description="Backend API for MiniGPT — Chat • Learn • Create",
    version=APP_VERSION,
)

# Configure CORS from environment variable
_cors_raw = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
)
ALLOWED_ORIGINS = [origin.strip() for origin in _cors_raw.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

db = Database()

# Track active SSE streams so Stop Generation works instantaneously
_streams_lock = threading.Lock()
_active_streams: dict[str, threading.Event] = {}
_active_by_conversation: dict[str, str] = {}
_recent_request_ids: dict[str, float] = {}


def _sse_event(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _register_stream(stream_id: str, conversation_id: str) -> threading.Event:
    stop_event = threading.Event()
    with _streams_lock:
        # Stop any previous active stream on the same conversation to avoid duplicates
        prev_id = _active_by_conversation.get(conversation_id)
        if prev_id and prev_id in _active_streams:
            _active_streams[prev_id].set()
        _active_streams[stream_id] = stop_event
        _active_by_conversation[conversation_id] = stream_id
    return stop_event


def _unregister_stream(stream_id: str, conversation_id: str) -> None:
    with _streams_lock:
        _active_streams.pop(stream_id, None)
        if _active_by_conversation.get(conversation_id) == stream_id:
            _active_by_conversation.pop(conversation_id, None)


# ----------------------------------------------------------------------
# Health & Info
# ----------------------------------------------------------------------
@app.get("/api/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "app": "MiniGPT",
        "tagline": "Chat • Learn • Create",
        "version": APP_VERSION,
        "api_key_configured": is_api_key_configured(),
        "default_model": get_default_model(),
        "available_models": AVAILABLE_MODELS,
    }


# ----------------------------------------------------------------------
# Conversations
# ----------------------------------------------------------------------
@app.get("/api/conversations")
def list_conversations(q: str = Query(default="", max_length=200)) -> list[dict[str, Any]]:
    return db.list_conversations(query=q)


@app.post("/api/conversations", status_code=201)
def create_conversation(payload: ConversationCreate) -> dict[str, Any]:
    settings = db.get_settings()
    assistant_id = payload.assistant_id or settings.get("default_assistant", "general")
    model = payload.model or settings.get("default_model") or get_default_model()
    return db.create_conversation(
        title=payload.title,
        assistant_id=assistant_id,
        custom_system_prompt=payload.custom_system_prompt,
        model=model,
    )


@app.get("/api/conversations/{conversation_id}")
def get_conversation(conversation_id: str) -> dict[str, Any]:
    conv = db.get_conversation(conversation_id, include_messages=True)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return conv


@app.patch("/api/conversations/{conversation_id}")
def update_conversation(conversation_id: str, payload: ConversationUpdate) -> dict[str, Any]:
    updated = db.update_conversation(
        conversation_id,
        title=payload.title,
        assistant_id=payload.assistant_id,
        custom_system_prompt=payload.custom_system_prompt,
        model=payload.model,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return updated


@app.delete("/api/conversations/{conversation_id}")
def delete_conversation(conversation_id: str) -> dict[str, Any]:
    with _streams_lock:
        sid = _active_by_conversation.get(conversation_id)
        if sid and sid in _active_streams:
            _active_streams[sid].set()
    deleted = db.delete_conversation(conversation_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"deleted": True, "id": conversation_id}


@app.delete("/api/conversations")
def clear_all_conversations() -> dict[str, Any]:
    with _streams_lock:
        for ev in _active_streams.values():
            ev.set()
    count = db.clear_all_conversations()
    return {"cleared": True, "deleted_count": count}


# ----------------------------------------------------------------------
# Messages
# ----------------------------------------------------------------------
@app.patch("/api/messages/{message_id}/feedback")
def update_message_feedback(message_id: str, payload: FeedbackUpdate) -> dict[str, Any]:
    updated = db.update_message_feedback(message_id, payload.feedback)
    if not updated:
        raise HTTPException(status_code=404, detail="Message not found.")
    return updated


@app.delete("/api/messages/{message_id}")
def delete_message(message_id: str) -> dict[str, Any]:
    deleted = db.delete_message(message_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Message not found.")
    return {"deleted": True, "id": message_id}


# ----------------------------------------------------------------------
# Assistants
# ----------------------------------------------------------------------
@app.get("/api/assistants")
def list_assistants() -> list[dict[str, Any]]:
    return db.list_assistants()


@app.post("/api/assistants", status_code=201)
def create_assistant(payload: AssistantCreate) -> dict[str, Any]:
    return db.create_assistant(
        name=payload.name,
        description=payload.description,
        system_prompt=payload.system_prompt,
        icon=payload.icon,
    )


@app.patch("/api/assistants/{assistant_id}")
def update_assistant(assistant_id: str, payload: AssistantUpdate) -> dict[str, Any]:
    existing = db.get_assistant(assistant_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Assistant not found.")
    if existing["is_builtin"]:
        raise HTTPException(status_code=400, detail="Built-in assistants cannot be modified directly.")
    updated = db.update_assistant(
        assistant_id,
        name=payload.name,
        description=payload.description,
        system_prompt=payload.system_prompt,
        icon=payload.icon,
    )
    return updated


@app.delete("/api/assistants/{assistant_id}")
def delete_assistant(assistant_id: str) -> dict[str, Any]:
    existing = db.get_assistant(assistant_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Assistant not found.")
    if existing["is_builtin"]:
        raise HTTPException(status_code=400, detail="Built-in assistants cannot be deleted.")
    db.delete_assistant(assistant_id)
    return {"deleted": True, "id": assistant_id}


# ----------------------------------------------------------------------
# Settings
# ----------------------------------------------------------------------
@app.get("/api/settings")
def get_settings() -> dict[str, Any]:
    data = db.get_settings()
    data["available_models"] = AVAILABLE_MODELS
    data["api_key_configured"] = is_api_key_configured()
    return data


@app.patch("/api/settings")
def update_settings(payload: SettingsUpdate) -> dict[str, Any]:
    updates = payload.model_dump(exclude_none=True)
    if "default_assistant" in updates and not db.get_assistant(updates["default_assistant"]):
        raise HTTPException(status_code=400, detail="Selected assistant does not exist.")
    data = db.update_settings(updates)
    data["available_models"] = AVAILABLE_MODELS
    data["api_key_configured"] = is_api_key_configured()
    return data


# ----------------------------------------------------------------------
# Real-time SSE Chat Streaming
# ----------------------------------------------------------------------
@app.post("/api/chat/stop")
def stop_stream(payload: StopStreamRequest) -> dict[str, Any]:
    stopped = False
    with _streams_lock:
        if payload.stream_id and payload.stream_id in _active_streams:
            _active_streams[payload.stream_id].set()
            stopped = True
        elif payload.conversation_id:
            sid = _active_by_conversation.get(payload.conversation_id)
            if sid and sid in _active_streams:
                _active_streams[sid].set()
                stopped = True
    return {"stopped": stopped}


@app.post("/api/chat/stream")
async def chat_stream(request: Request, payload: ChatStreamRequest) -> StreamingResponse:
    import time

    # Prevent accidental duplicate submissions using client request_id
    if payload.request_id:
        now_ts = time.monotonic()
        with _streams_lock:
            # Prune entries older than 60s
            expired = [k for k, ts in _recent_request_ids.items() if now_ts - ts > 60]
            for k in expired:
                _recent_request_ids.pop(k, None)
            if payload.request_id in _recent_request_ids:
                raise HTTPException(status_code=409, detail="Duplicate request ignored.")
            _recent_request_ids[payload.request_id] = now_ts

    settings = db.get_settings()

    if not payload.regenerate and not (payload.message and payload.message.strip()):
        raise HTTPException(status_code=400, detail="Please enter a message before sending.")

    # Resolve or create conversation
    conversation = None
    if payload.conversation_id:
        conversation = db.get_conversation(payload.conversation_id)
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found.")
    else:
        if payload.regenerate:
            raise HTTPException(status_code=400, detail="Conversation ID is required to regenerate.")
        chosen_assistant = payload.assistant_id or settings.get("default_assistant", "general")
        chosen_model = payload.model or settings.get("default_model") or get_default_model()
        conversation = db.create_conversation(
            title=make_title(payload.message or "New Chat"),
            assistant_id=chosen_assistant,
            custom_system_prompt=payload.custom_system_prompt,
            model=chosen_model,
        )

    conversation_id = conversation["id"]

    # Update assistant/model/custom prompt if explicitly changed
    conv_updates: dict[str, Any] = {}
    if payload.assistant_id and payload.assistant_id != conversation["assistant_id"]:
        conv_updates["assistant_id"] = payload.assistant_id
    if payload.model and payload.model != conversation.get("model"):
        conv_updates["model"] = payload.model
    if payload.custom_system_prompt is not None and payload.custom_system_prompt != conversation.get("custom_system_prompt"):
        conv_updates["custom_system_prompt"] = payload.custom_system_prompt
    if conv_updates:
        conversation = db.update_conversation(conversation_id, **conv_updates) or conversation

    user_message = None
    if payload.regenerate:
        db.delete_trailing_model_messages(conversation_id)
        history = db.get_messages(conversation_id)
        if not history or history[-1]["role"] != "user":
            raise HTTPException(status_code=400, detail="No user message available to regenerate.")
        user_message = history[-1]
    else:
        existing_messages = db.get_messages(conversation_id)
        # Auto-title if this is the first message or still named "New Chat"
        if (not existing_messages) or conversation["title"] == "New Chat":
            updated_conv = db.update_conversation(
                conversation_id, title=make_title(payload.message or "New Chat")
            )
            if updated_conv:
                conversation = updated_conv
        user_message = db.add_message(
            conversation_id=conversation_id,
            role="user",
            content=payload.message or "",
        )
        history = existing_messages + [user_message]

    assistant = db.get_assistant(conversation["assistant_id"]) or db.get_assistant("general")
    assistant_prompt = assistant["system_prompt"] if assistant else ""
    chosen_model = payload.model or conversation.get("model") or settings.get("default_model") or get_default_model()

    system_instruction = build_system_instruction(
        assistant_prompt=assistant_prompt,
        global_custom_prompt=settings.get("custom_system_prompt", ""),
        conversation_custom_prompt=conversation.get("custom_system_prompt", ""),
        language=settings.get("language", "English"),
        response_style=settings.get("response_style", "balanced"),
    )

    stream_id = uuid.uuid4().hex
    assistant_message_id = uuid.uuid4().hex
    stop_event = _register_stream(stream_id, conversation_id)

    async def event_generator() -> AsyncGenerator[str, None]:
        accumulated: list[str] = []
        was_stopped = False
        had_error = False
        error_text = ""

        try:
            yield _sse_event(
                "meta",
                {
                    "stream_id": stream_id,
                    "conversation_id": conversation_id,
                    "conversation": conversation,
                    "user_message": user_message,
                    "assistant_message_id": assistant_message_id,
                    "model": chosen_model,
                    "model_name": get_model_display_name(chosen_model),
                },
            )

            async for chunk_text in stream_gemini_response(
                messages=history,
                system_instruction=system_instruction,
                model=chosen_model,
                temperature=float(settings.get("temperature", 0.7)),
                stop_event=stop_event,
            ):
                if stop_event.is_set() or await request.is_disconnected():
                    was_stopped = True
                    stop_event.set()
                    break
                accumulated.append(chunk_text)
                yield _sse_event("delta", {"text": chunk_text})

            if stop_event.is_set():
                was_stopped = True

        except ChatbotError as exc:
            had_error = True
            error_text = exc.message
            yield _sse_event(
                "error",
                {
                    "message": exc.message,
                    "code": exc.code,
                    "status_code": exc.status_code,
                    "model": exc.model or chosen_model,
                    "model_name": get_model_display_name(exc.model or chosen_model),
                    "suggested_models": exc.suggested_models,
                },
            )
        except Exception as exc:  # noqa: BLE001
            had_error = True
            logger.exception("Unexpected error during chat stream: %s", exc.__class__.__name__)
            error_text = "An unexpected server error occurred while streaming the response."
            yield _sse_event("error", {"message": error_text, "code": "server_error", "status_code": 500})
        finally:
            _unregister_stream(stream_id, conversation_id)

        full_text = "".join(accumulated)
        saved_message = None

        if full_text:
            saved_message = db.add_message(
                conversation_id=conversation_id,
                role="model",
                content=full_text,
                model=chosen_model,
                error=False,
                stopped=was_stopped,
                message_id=assistant_message_id,
            )
        elif had_error and error_text:
            saved_message = db.add_message(
                conversation_id=conversation_id,
                role="model",
                content=error_text,
                model=chosen_model,
                error=True,
                stopped=False,
                message_id=assistant_message_id,
            )
        elif was_stopped:
            saved_message = db.add_message(
                conversation_id=conversation_id,
                role="model",
                content="_Response stopped._",
                model=chosen_model,
                error=False,
                stopped=True,
                message_id=assistant_message_id,
            )

        updated_conv = db.get_conversation(conversation_id)
        if not had_error:
            yield _sse_event(
                "done",
                {
                    "stopped": was_stopped,
                    "assistant_message": saved_message,
                    "conversation": updated_conv,
                },
            )
        else:
            yield _sse_event(
                "done",
                {
                    "stopped": False,
                    "error": True,
                    "assistant_message": saved_message,
                    "conversation": updated_conv,
                },
            )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ----------------------------------------------------------------------
# Global exception handler (never leak stack traces or secrets)
# ----------------------------------------------------------------------
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error on %s: %s", request.url.path, exc.__class__.__name__)
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred."},
    )


# ----------------------------------------------------------------------
# Optional static serving when frontend/dist is built (single-server deploy)
# ----------------------------------------------------------------------
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = (FRONTEND_DIST / full_path).resolve()
        if str(candidate).startswith(str(FRONTEND_DIST.resolve())) and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
