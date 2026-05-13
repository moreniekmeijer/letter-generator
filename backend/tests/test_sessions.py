import sys
import asyncio
import json
from pathlib import Path

import pytest
import httpx
from fastapi import HTTPException
from fastapi.testclient import TestClient

sys.path.append(str(Path(__file__).resolve().parents[1]))

import app.main as main
from app.agent import choose_fallback_question, normalize_intent
from app.main import app
from app.mistral_client import MistralClient
from app.models import AnswerRequest
from app.session_store import SessionStore


def test_health() -> None:
    client = TestClient(app)

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_session_answer_and_stream_flow(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_chat(prompt: str, temperature: float = 0.3) -> str:
        if "Decide if there is enough" in prompt:
            return "yes"
        if "Update this memory" in prompt:
            return "User needs a polite refund letter."
        if "Write a complete letter" in prompt:
            return "Dear Support, please refund my order."

        return "What outcome do you want?"

    monkeypatch.setattr(main, "store", SessionStore())
    monkeypatch.setattr(main, "active_questions", {})
    monkeypatch.setattr(main, "session_locks", {})
    monkeypatch.setattr(main.mistral_client, "chat", fake_chat)
    client = TestClient(app)

    created = client.post("/api/sessions", json={"goal": "Write a refund letter"})
    assert created.status_code == 200
    assert created.json()["sessionId"]
    assert created.json()["question"] == "Who should receive this letter?"
    assert created.json()["memorySummary"] == "User goal: Write a refund letter"
    session_id = created.json()["sessionId"]

    answered = client.post(
        f"/api/sessions/{session_id}/answers",
        json={"answer": "I want a polite refund request."},
    )

    assert answered.status_code == 200
    assert answered.json() == {
        "readyToGenerate": True,
        "question": None,
        "memorySummary": "User needs a polite refund letter.",
    }

    fetched = client.get(f"/api/sessions/{session_id}")
    assert fetched.status_code == 200
    assert fetched.json()["sessionId"] == session_id
    assert fetched.json()["readyToGenerate"] is True
    assert fetched.json()["turns"] == [
        {
            "question": "Who should receive this letter?",
            "answer": "I want a polite refund request.",
        },
    ]

    streamed = client.post(f"/api/sessions/{session_id}/letter/stream")

    assert streamed.status_code == 200
    assert streamed.headers["content-type"].startswith("text/event-stream")
    assert '"value": "Dear "' in streamed.text
    assert '"value": "Support, "' in streamed.text


def test_answer_uses_fallback_when_model_repeats_question(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fake_chat(prompt: str, temperature: float = 0.3) -> str:
        if "Decide if there is enough" in prompt:
            return "no"
        if "Update this memory" in prompt:
            return "User is writing to customer support."

        return "Who should receive this letter?"

    monkeypatch.setattr(main, "store", SessionStore())
    monkeypatch.setattr(main, "active_questions", {})
    monkeypatch.setattr(main, "session_locks", {})
    monkeypatch.setattr(main.mistral_client, "chat", fake_chat)
    client = TestClient(app)
    session_id = client.post(
        "/api/sessions",
        json={"goal": "Write a refund letter"},
    ).json()["sessionId"]

    answered = client.post(
        f"/api/sessions/{session_id}/answers",
        json={"answer": "Customer support"},
    )

    assert answered.status_code == 200
    assert answered.json()["readyToGenerate"] is False
    assert answered.json()["question"] == "What outcome do you want from the letter?"


def test_answer_failure_after_memory_update_does_not_record_duplicate_turns(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    completion_attempts = 0

    async def fake_chat(prompt: str, temperature: float = 0.3) -> str:
        nonlocal completion_attempts
        if "Update this memory" in prompt:
            return "User is writing to customer support."
        if "Decide if there is enough" in prompt:
            completion_attempts += 1
            if completion_attempts == 1:
                raise HTTPException(status_code=500, detail="Mistral generation failed")

            return "yes"

        return "What outcome do you want?"

    monkeypatch.setattr(main, "store", SessionStore())
    monkeypatch.setattr(main, "active_questions", {})
    monkeypatch.setattr(main, "session_locks", {})
    monkeypatch.setattr(main.mistral_client, "chat", fake_chat)
    client = TestClient(app)
    session_id = client.post(
        "/api/sessions",
        json={"goal": "Write a refund letter"},
    ).json()["sessionId"]

    first_answer = client.post(
        f"/api/sessions/{session_id}/answers",
        json={"answer": "Customer support"},
    )
    second_answer = client.post(
        f"/api/sessions/{session_id}/answers",
        json={"answer": "Customer support"},
    )
    fetched = client.get(f"/api/sessions/{session_id}")

    assert first_answer.status_code == 500
    assert second_answer.status_code == 200
    assert fetched.json()["turns"] == [
        {
            "question": "Who should receive this letter?",
            "answer": "Customer support",
        },
    ]


def test_concurrent_answers_do_not_reuse_stale_current_question(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def run_answers() -> None:
        await asyncio.gather(
            main.answer_session(session_id, AnswerRequest(answer="Customer support")),
            main.answer_session(session_id, AnswerRequest(answer="A refund")),
        )

    async def fake_chat(prompt: str, temperature: float = 0.3) -> str:
        await asyncio.sleep(0.01)
        if "Decide if there is enough" in prompt:
            return "no"
        if "Update this memory" in prompt:
            return "User needs a refund letter."

        return "What outcome do you want from the letter?"

    store = SessionStore()
    session = store.create("Write a refund letter")
    monkeypatch.setattr(main, "store", store)
    monkeypatch.setattr(main, "active_questions", {})
    monkeypatch.setattr(main, "session_locks", {})
    main.active_questions[session.session_id] = choose_fallback_question([])
    monkeypatch.setattr(main.mistral_client, "chat", fake_chat)
    session_id = session.session_id

    asyncio.run(run_answers())

    updated = main.store.get(session_id)
    assert [turn.question for turn in updated.turns] == [
        "Who should receive this letter?",
        "What outcome do you want from the letter?",
    ]


def test_retry_stream_uses_retry_prompt(monkeypatch: pytest.MonkeyPatch) -> None:
    prompts = []

    async def fake_chat(prompt: str, temperature: float = 0.3) -> str:
        prompts.append(prompt)

        return "Alternate letter text."

    monkeypatch.setattr(main, "store", SessionStore())
    monkeypatch.setattr(main, "active_questions", {})
    monkeypatch.setattr(main, "session_locks", {})
    monkeypatch.setattr(main.mistral_client, "chat", fake_chat)
    client = TestClient(app)
    session_id = client.post(
        "/api/sessions",
        json={"goal": "Write a refund letter"},
    ).json()["sessionId"]

    streamed = client.post(f"/api/sessions/{session_id}/letter/retry/stream")

    assert streamed.status_code == 200
    assert '"value": "Alternate "' in streamed.text
    assert '"value": "letter "' in streamed.text
    assert "Write an alternate version" in prompts[0]


def test_session_routes_return_404_for_unknown_session() -> None:
    client = TestClient(app)

    answer = client.post("/api/sessions/missing/answers", json={"answer": "Hello"})
    final_stream = client.post("/api/sessions/missing/letter/stream")
    retry_stream = client.post("/api/sessions/missing/letter/retry/stream")
    fetched = client.get("/api/sessions/missing")

    assert answer.status_code == 404
    assert final_stream.status_code == 404
    assert retry_stream.status_code == 404
    assert fetched.status_code == 404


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


def test_mistral_client_includes_safe_provider_error_details(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FakeResponse:
        status_code = 401
        text = '{"detail":"Unauthorized"}'

        def raise_for_status(self) -> None:
            request = httpx.Request("POST", "https://mistral.example/v1/chat/completions")
            response = httpx.Response(
                status_code=self.status_code,
                text=self.text,
                request=request,
            )
            raise httpx.HTTPStatusError(
                "Unauthorized",
                request=request,
                response=response,
            )

    class FakeAsyncClient:
        def __init__(self, timeout: float) -> None:
            pass

        async def __aenter__(self) -> "FakeAsyncClient":
            return self

        async def __aexit__(self, exc_type, exc, traceback) -> None:
            return None

        async def post(self, url: str, headers: dict, json: dict) -> FakeResponse:
            return FakeResponse()

    monkeypatch.setenv("MISTRAL_API_KEY", "test-key")
    monkeypatch.setattr("app.mistral_client.httpx.AsyncClient", FakeAsyncClient)
    client = MistralClient()

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(client.chat("Write a short letter"))

    assert exc_info.value.status_code == 500
    assert exc_info.value.detail == (
        'Mistral generation failed: 401 {"detail":"Unauthorized"}'
    )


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
