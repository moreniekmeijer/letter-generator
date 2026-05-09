import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.append(str(Path(__file__).resolve().parents[1]))

from app.main import app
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
