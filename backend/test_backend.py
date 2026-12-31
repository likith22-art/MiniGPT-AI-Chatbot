"""Automated tests for MiniGPT backend API, database persistence, and SSE streaming."""

from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

# Use an isolated temporary SQLite database for tests
_tmp_dir = tempfile.TemporaryDirectory()
os.environ["DATABASE_PATH"] = str(Path(_tmp_dir.name) / "test_minigpt.db")
os.environ["GEMINI_API_KEY"] = "test-placeholder-key-for-mocked-stream"

from backend import main as app_module  # noqa: E402
from backend.database import Database  # noqa: E402

client = TestClient(app_module.app)


def _parse_sse(raw_text: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    for block in raw_text.strip().split("\n\n"):
        if not block.strip():
            continue
        event_name = "message"
        data_lines = []
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].strip())
        if data_lines:
            events.append((event_name, json.loads("\n".join(data_lines))))
    return events


@pytest.fixture(autouse=True)
def reset_db():
    test_db = Database(Path(_tmp_dir.name) / f"test_{os.getpid()}.db")
    test_db.clear_all_conversations()
    app_module.db = test_db
    yield


def test_health_endpoint():
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["app"] == "MiniGPT"
    assert "api_key_configured" in data
    assert "test-placeholder-key" not in res.text  # Never expose secrets


def test_builtin_assistants_seeded():
    res = client.get("/api/assistants")
    assert res.status_code == 200
    names = {a["name"] for a in res.json()}
    assert {
        "General AI Assistant",
        "Coding Assistant",
        "Study Assistant",
        "Creative Writing Assistant",
        "Professional Writing Assistant",
    }.issubset(names)


def test_custom_assistant_crud():
    created = client.post(
        "/api/assistants",
        json={
            "name": "SQL Tutor",
            "description": "Helps practice SQL queries.",
            "system_prompt": "You are an SQL tutor.",
            "icon": "Code2",
        },
    )
    assert created.status_code == 201
    aid = created.json()["id"]

    updated = client.patch(f"/api/assistants/{aid}", json={"name": "SQL Mentor"})
    assert updated.status_code == 200
    assert updated.json()["name"] == "SQL Mentor"

    # Built-in cannot be deleted
    assert client.delete("/api/assistants/general").status_code == 400

    # Custom can be deleted
    assert client.delete(f"/api/assistants/{aid}").status_code == 200


def test_conversation_lifecycle_and_search():
    c = client.post("/api/conversations", json={"title": "Python Tips", "assistant_id": "coding"})
    assert c.status_code == 201
    cid = c.json()["id"]

    # List & search
    assert len(client.get("/api/conversations").json()) == 1
    assert len(client.get("/api/conversations?q=python").json()) == 1
    assert len(client.get("/api/conversations?q=nonexistent").json()) == 0

    # Rename
    r = client.patch(f"/api/conversations/{cid}", json={"title": "Advanced Python"})
    assert r.status_code == 200
    assert r.json()["title"] == "Advanced Python"

    # Delete
    assert client.delete(f"/api/conversations/{cid}").status_code == 200
    assert client.get(f"/api/conversations/{cid}").status_code == 404


def test_streaming_memory_feedback_and_regenerate():
    async def fake_gemini_stream(messages, system_instruction, model=None, temperature=0.7, stop_event=None):
        assert len(messages) >= 1
        last_user = messages[-1]["content"]
        yield f"Hello! "
        yield f"You asked: {last_user}"

    with patch.object(app_module, "stream_gemini_response", side_effect=fake_gemini_stream):
        # Turn 1
        res1 = client.post(
            "/api/chat/stream",
            json={"message": "What is recursion?", "assistant_id": "coding", "request_id": "req-1"},
        )
        assert res1.status_code == 200
        events1 = _parse_sse(res1.text)
        types1 = [e[0] for e in events1]
        assert "meta" in types1 and "delta" in types1 and "done" in types1

        meta1 = next(e[1] for e in events1 if e[0] == "meta")
        done1 = next(e[1] for e in events1 if e[0] == "done")
        cid = meta1["conversation_id"]
        msg_id = done1["assistant_message"]["id"]
        assert done1["assistant_message"]["content"] == "Hello! You asked: What is recursion?"

        # Duplicate request_id guard
        dup = client.post(
            "/api/chat/stream",
            json={"conversation_id": cid, "message": "What is recursion?", "request_id": "req-1"},
        )
        assert dup.status_code == 409

        # Feedback like -> dislike -> clear
        fb = client.patch(f"/api/messages/{msg_id}/feedback", json={"feedback": "like"})
        assert fb.status_code == 200 and fb.json()["feedback"] == "like"

        # Turn 2 (verify persistent memory carries Turn 1 + Turn 2)
        res2 = client.post(
            "/api/chat/stream",
            json={"conversation_id": cid, "message": "Give a Python example", "request_id": "req-2"},
        )
        assert res2.status_code == 200

        conv = client.get(f"/api/conversations/{cid}").json()
        assert len(conv["messages"]) == 4

        # Regenerate last response (keeps message count at 4, replaces last model message)
        res3 = client.post(
            "/api/chat/stream",
            json={"conversation_id": cid, "regenerate": True, "request_id": "req-3"},
        )
        assert res3.status_code == 200
        conv_after = client.get(f"/api/conversations/{cid}").json()
        assert len(conv_after["messages"]) == 4


def test_missing_api_key_returns_clear_error_event():
    with patch.dict(os.environ, {"GEMINI_API_KEY": "your_gemini_api_key_here"}):
        res = client.post("/api/chat/stream", json={"message": "Hello", "request_id": "req-nokey"})
        assert res.status_code == 200
        events = _parse_sse(res.text)
        err_events = [e[1] for e in events if e[0] == "error"]
        assert len(err_events) == 1
        assert err_events[0]["code"] == "missing_api_key"
        assert "backend/.env" in err_events[0]["message"]


def test_settings_update_and_clear_all():
    u = client.patch(
        "/api/settings",
        json={"language": "Hindi", "response_style": "concise", "temperature": 0.4, "user_name": "Alex"},
    )
    assert u.status_code == 200
    assert u.json()["language"] == "Hindi"
    assert u.json()["response_style"] == "concise"
    assert u.json()["temperature"] == 0.4
    assert u.json()["user_name"] == "Alex"

    client.post("/api/conversations", json={"title": "Chat A"})
    client.post("/api/conversations", json={"title": "Chat B"})
    cleared = client.delete("/api/conversations")
    assert cleared.status_code == 200
    assert cleared.json()["deleted_count"] == 2
    assert len(client.get("/api/conversations").json()) == 0


def test_default_model_and_error_mapping_no_self_recommendation():
    from backend.chatbot import (
        AVAILABLE_MODELS,
        _classify_retry_max,
        get_default_model,
        map_gemini_error,
    )

    with patch.dict(os.environ, {}, clear=False):
        os.environ.pop("GEMINI_MODEL", None)
        assert get_default_model() == "gemini-3.8-flash"

    assert AVAILABLE_MODELS[0]["id"] == "gemini-3.8-flash"
    assert AVAILABLE_MODELS[0]["name"] == "Gemini 3.8 Flash"
    model_ids = [m["id"] for m in AVAILABLE_MODELS]
    assert "gemini-3.1-flash-lite" in model_ids
    assert "gemini-3.5-flash-lite" in model_ids
    assert "gemini-flash-lite-latest" in model_ids

    class FakeAPIError(Exception):
        def __init__(self, msg, code):
            super().__init__(msg)
            self.code = code

    err_404 = map_gemini_error(FakeAPIError("Model not found", 404), model_name="gemini-3.8-flash")
    assert err_404.code == "model_not_found"
    assert err_404.model == "gemini-3.8-flash"
    assert "switching to `gemini-3.8-flash`" not in err_404.message
    assert all(s["id"] != "gemini-3.8-flash" for s in err_404.suggested_models)
    assert err_404.suggested_models[0]["id"] == "gemini-3.1-flash-lite"

    err_503 = map_gemini_error(
        FakeAPIError("This model is currently experiencing high demand. UNAVAILABLE", 503),
        model_name="gemini-3.8-flash",
    )
    assert err_503.code == "model_busy"
    assert "high demand" in err_503.message
    assert "switch to `gemini-3.8-flash`" not in err_503.message
    assert all(s["id"] != "gemini-3.8-flash" for s in err_503.suggested_models)

    err_quota = map_gemini_error(
        FakeAPIError("You exceeded your current quota, please check your plan and billing details.", 429),
        model_name="gemini-pro-latest",
    )
    assert err_quota.code == "quota_exceeded"
    assert err_quota.model == "gemini-pro-latest"

    # Retry policy checks: temporary retries, permanent errors fail immediately (0 retries)
    assert _classify_retry_max(FakeAPIError("high demand UNAVAILABLE", 503)) == 2
    assert _classify_retry_max(FakeAPIError("rate limit exceeded", 429)) == 1
    assert _classify_retry_max(FakeAPIError("You exceeded your current quota, billing details", 429)) == 0
    assert _classify_retry_max(FakeAPIError("API key invalid", 400)) == 0
    assert _classify_retry_max(FakeAPIError("Permission denied", 403)) == 0
    assert _classify_retry_max(FakeAPIError("Model not found", 404)) == 0
    assert _classify_retry_max(TimeoutError("The read operation timed out")) == 0


def test_selected_model_passed_to_stream_handler():
    captured = {}

    async def capture_stream(messages, system_instruction, model=None, temperature=0.7, stop_event=None):
        captured["model"] = model
        yield "ok"

    with patch.object(app_module, "stream_gemini_response", side_effect=capture_stream):
        res = client.post(
            "/api/chat/stream",
            json={"message": "Ping", "model": "gemini-3.1-flash-lite", "request_id": "req-model-pass"},
        )
        assert res.status_code == 200
        assert captured["model"] == "gemini-3.1-flash-lite"
        events = _parse_sse(res.text)
        meta = next(e[1] for e in events if e[0] == "meta")
        assert meta["model"] == "gemini-3.1-flash-lite"
        assert meta["model_name"] == "Gemini 3.1 Flash-Lite"


def test_error_event_includes_model_and_fallback_suggestions():
    from backend.chatbot import ChatbotError

    async def failing_stream(messages, system_instruction, model=None, temperature=0.7, stop_event=None):
        raise ChatbotError(
            "Busy",
            code="model_busy",
            status_code=503,
            model=model,
            suggested_models=[{"id": "gemini-3.1-flash-lite", "name": "Gemini 3.1 Flash-Lite"}],
        )
        yield  # pragma: no cover

    with patch.object(app_module, "stream_gemini_response", side_effect=failing_stream):
        res = client.post(
            "/api/chat/stream",
            json={"message": "Hello", "model": "gemini-3.8-flash", "request_id": "req-err-meta"},
        )
        assert res.status_code == 200
        events = _parse_sse(res.text)
        err = next(e[1] for e in events if e[0] == "error")
        assert err["model"] == "gemini-3.8-flash"
        assert err["model_name"] == "Gemini 3.8 Flash"
        assert err["suggested_models"][0]["id"] == "gemini-3.1-flash-lite"
