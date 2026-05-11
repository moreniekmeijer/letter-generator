import sys
import asyncio
import json
from pathlib import Path

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

sys.path.append(str(Path(__file__).resolve().parents[1]))

from app.agent import choose_fallback_question, normalize_intent
from app.main import app
from app.mistral_client import MistralClient
from app.session_store import SessionStore


def test_health() -> None:
    client = TestClient(app)

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_session_store_tracks_memory_and_intents() -> None:
    store = SessionStore()
    session = store.create(goal="Write a refund complaint")

    store.record_answer(
        session_id=session.session_id,
        question="Who is the recipient?",
        answer="Customer support at Example Co.",
        intent="recipient",
        memory_summary="User needs a refund complaint to Example Co. support.",
    )

    updated = store.get(session.session_id)
    assert updated.goal == "Write a refund complaint"
    assert updated.turns[0].answer == "Customer support at Example Co."
    assert updated.asked_intents == ["recipient"]
    assert "refund complaint" in updated.memory_summary


def test_session_store_deduplicates_asked_intents() -> None:
    store = SessionStore()
    session = store.create(goal="Write a resignation letter")

    store.record_answer(
        session_id=session.session_id,
        question="Who is the recipient?",
        answer="My manager",
        intent="recipient",
        memory_summary="User is writing a resignation letter to their manager.",
    )
    store.record_answer(
        session_id=session.session_id,
        question="Can you confirm the recipient?",
        answer="The department head",
        intent="recipient",
        memory_summary="User is writing a resignation letter to the department head.",
    )

    updated = store.get(session.session_id)
    assert [turn.answer for turn in updated.turns] == ["My manager", "The department head"]
    assert updated.asked_intents == ["recipient"]
    assert updated.memory_summary.endswith("department head.")


def test_session_store_marks_session_ready() -> None:
    store = SessionStore()
    session = store.create(goal="Write a thank-you letter")

    assert store.has(session.session_id)
    assert session.ready_to_generate is False

    updated = store.mark_ready(session.session_id)

    assert updated.ready_to_generate is True
    assert store.get(session.session_id).ready_to_generate is True


def test_session_store_returns_defensive_copies() -> None:
    store = SessionStore()
    session = store.create(goal="Write an appeal letter")
    recorded = store.record_answer(
        session_id=session.session_id,
        question="Who is the recipient?",
        answer="Admissions committee",
        intent="recipient",
        memory_summary="User is writing an appeal letter to admissions.",
    )

    fetched = store.get(session.session_id)
    fetched.goal = "Mutated goal"
    fetched.turns[0].answer = "Mutated answer"
    fetched.asked_intents.append("tone")
    fetched.memory_summary = "Mutated summary"
    fetched.ready_to_generate = True
    recorded.turns.clear()

    stored = store.get(session.session_id)
    assert stored.goal == "Write an appeal letter"
    assert stored.turns[0].answer == "Admissions committee"
    assert stored.asked_intents == ["recipient"]
    assert stored.memory_summary == "User is writing an appeal letter to admissions."
    assert stored.ready_to_generate is False


def test_agent_avoids_repeated_fallback_intents() -> None:
    first = choose_fallback_question(asked_intents=[])
    second = choose_fallback_question(asked_intents=[first.intent])

    assert first.intent != second.intent


def test_normalize_intent_is_stable() -> None:
    assert normalize_intent("Recipient details?") == "recipient-details"


def test_mistral_client_requires_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("MISTRAL_API_KEY", raising=False)
    client = MistralClient()

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(client.chat("Write a short letter"))

    assert exc_info.value.status_code == 500
    assert "API key" in exc_info.value.detail


def test_mistral_client_posts_chat_request_and_extracts_content(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_request = {}

    class FakeResponse:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict:
            return {"choices": [{"message": {"content": " Letter body \n"}}]}

    class FakeAsyncClient:
        def __init__(self, timeout: float) -> None:
            captured_request["timeout"] = timeout

        async def __aenter__(self) -> "FakeAsyncClient":
            return self

        async def __aexit__(self, exc_type, exc, traceback) -> None:
            return None

        async def post(self, url: str, headers: dict, json: dict) -> FakeResponse:
            captured_request["url"] = url
            captured_request["headers"] = headers
            captured_request["json"] = json
            return FakeResponse()

    monkeypatch.setenv("MISTRAL_API_KEY", "test-key")
    monkeypatch.setenv("MISTRAL_MODEL", "test-model")
    monkeypatch.setenv("MISTRAL_BASE_URL", "https://mistral.example")
    monkeypatch.setattr("app.mistral_client.httpx.AsyncClient", FakeAsyncClient)

    client = MistralClient()
    result = asyncio.run(client.chat("Write a short letter", temperature=0.2))

    assert result == "Letter body"
    assert captured_request["timeout"] == 60.0
    assert captured_request["url"] == "https://mistral.example/v1/chat/completions"
    assert captured_request["headers"]["Authorization"] == "Bearer test-key"
    assert captured_request["json"] == {
        "model": "test-model",
        "temperature": 0.2,
        "messages": [{"role": "user", "content": "Write a short letter"}],
    }


def test_mistral_client_wraps_provider_failures(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FakeAsyncClient:
        def __init__(self, timeout: float) -> None:
            pass

        async def __aenter__(self) -> "FakeAsyncClient":
            return self

        async def __aexit__(self, exc_type, exc, traceback) -> None:
            return None

        async def post(self, url: str, headers: dict, json: dict) -> None:
            raise ValueError("bad provider payload")

    monkeypatch.setenv("MISTRAL_API_KEY", "test-key")
    monkeypatch.setattr("app.mistral_client.httpx.AsyncClient", FakeAsyncClient)
    client = MistralClient()

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(client.chat("Write a short letter"))

    assert exc_info.value.status_code == 500
    assert exc_info.value.detail == "Mistral generation failed"


def test_mistral_client_fake_stream_emits_sse_events() -> None:
    async def collect_events() -> list[str]:
        client = MistralClient()
        return [event async for event in client.fake_stream("hello world")]

    events = asyncio.run(collect_events())

    assert json.loads(events[0].removeprefix("data: ")) == {
        "type": "token",
        "value": "hello ",
    }
    assert json.loads(events[-1].removeprefix("data: ")) == {"type": "done"}
