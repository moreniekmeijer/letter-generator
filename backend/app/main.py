import asyncio
import os
from typing import Dict

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from app.agent import (
    AgentQuestion,
    FALLBACK_QUESTIONS,
    build_completion_prompt,
    build_letter_prompt,
    build_memory_prompt,
    build_next_question_prompt,
    choose_fallback_question,
    normalize_intent,
)
from app.mistral_client import MistralClient
from app.models import (
    AnswerRequest,
    AnswerResponse,
    ChatTurn,
    CreateSessionRequest,
    SessionDebugResponse,
    SessionResponse,
)
from app.session_store import SessionState, SessionStore

load_dotenv()

FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")

app = FastAPI(title="Agentic Letter Generator API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

store = SessionStore()
mistral_client = MistralClient()
active_questions: Dict[str, AgentQuestion] = {}
session_locks: Dict[str, asyncio.Lock] = {}


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.post("/api/sessions", response_model=SessionResponse)
async def create_session(body: CreateSessionRequest) -> SessionResponse:
    session = store.create(body.goal)
    first_question = choose_fallback_question([])
    active_questions[session.session_id] = first_question
    _get_session_lock(session.session_id)

    return SessionResponse(
        session_id=session.session_id,
        question=first_question.question,
        memory_summary=session.memory_summary,
    )


@app.post("/api/sessions/{session_id}/answers", response_model=AnswerResponse)
async def answer_session(session_id: str, body: AnswerRequest) -> AnswerResponse:
    _ensure_session_exists(session_id)
    async with _get_session_lock(session_id):
        session = _get_existing_session(session_id)
        current_question = active_questions.get(session_id)
        if current_question is None:
            current_question = choose_fallback_question(session.asked_intents)

        memory = await mistral_client.chat(
            build_memory_prompt(session, current_question.question, body.answer),
            temperature=0.1,
        )
        answered_session = session.model_copy(
            update={
                "turns": [
                    *session.turns,
                    ChatTurn(question=current_question.question, answer=body.answer),
                ],
                "asked_intents": _append_unique(session.asked_intents, current_question.intent),
                "memory_summary": memory,
            },
            deep=True,
        )

        completion = await mistral_client.chat(
            build_completion_prompt(answered_session),
            temperature=0.0,
        )
        if completion.lower().strip().startswith("yes") or len(answered_session.turns) >= 5:
            session = _record_answer(session_id, current_question, body.answer, memory)
            session = store.mark_ready(session_id)

            return AnswerResponse(
                ready_to_generate=True,
                question=None,
                memory_summary=session.memory_summary,
            )

        question_text = await mistral_client.chat(
            build_next_question_prompt(answered_session),
            temperature=0.4,
        )
        next_question = _choose_non_repeated_question(
            question_text=question_text,
            session=answered_session,
            previous_question=current_question.question,
        )
        session = _record_answer(session_id, current_question, body.answer, memory)
        active_questions[session_id] = next_question

        return AnswerResponse(
            ready_to_generate=False,
            question=next_question.question,
            memory_summary=session.memory_summary,
        )


@app.post("/api/sessions/{session_id}/letter/stream")
async def stream_letter(session_id: str) -> StreamingResponse:
    return await _stream_letter(session_id, is_retry=False)


@app.post("/api/sessions/{session_id}/letter/retry/stream")
async def stream_retry_letter(session_id: str) -> StreamingResponse:
    return await _stream_letter(session_id, is_retry=True)


@app.get("/api/sessions/{session_id}", response_model=SessionDebugResponse)
def get_session(session_id: str) -> SessionState:
    return _get_existing_session(session_id)


async def _stream_letter(session_id: str, is_retry: bool) -> StreamingResponse:
    _ensure_session_exists(session_id)
    async with _get_session_lock(session_id):
        session = _get_existing_session(session_id)
        text = await mistral_client.chat(
            build_letter_prompt(session, is_retry=is_retry),
            temperature=0.4,
        )

    return StreamingResponse(
        mistral_client.fake_stream(text),
        media_type="text/event-stream",
    )


def _get_existing_session(session_id: str) -> SessionState:
    _ensure_session_exists(session_id)

    return store.get(session_id)


def _ensure_session_exists(session_id: str) -> None:
    if not store.has(session_id):
        raise HTTPException(status_code=404, detail="Session not found")


def _get_session_lock(session_id: str) -> asyncio.Lock:
    lock = session_locks.get(session_id)
    if lock is None:
        lock = asyncio.Lock()
        session_locks[session_id] = lock

    return lock


def _record_answer(
    session_id: str,
    current_question: AgentQuestion,
    answer: str,
    memory_summary: str,
) -> SessionState:
    return store.record_answer(
        session_id=session_id,
        question=current_question.question,
        answer=answer,
        intent=current_question.intent,
        memory_summary=memory_summary,
    )


def _append_unique(values: list[str], value: str) -> list[str]:
    if value in values:
        return values.copy()

    return [*values, value]


def _choose_non_repeated_question(
    question_text: str,
    session: SessionState,
    previous_question: str,
) -> AgentQuestion:
    question = question_text.strip().split("\n")[0].strip()
    if not question:
        return choose_fallback_question(session.asked_intents)

    intent = _intent_for_question(question)
    repeated_text = normalize_intent(question) == normalize_intent(previous_question)
    if intent in session.asked_intents or repeated_text:
        return choose_fallback_question(session.asked_intents)

    return AgentQuestion(question=question, intent=intent)


def _intent_for_question(question: str) -> str:
    normalized_question = normalize_intent(question)
    for fallback in FALLBACK_QUESTIONS:
        if normalize_intent(fallback.question) == normalized_question:
            return fallback.intent

    return normalized_question
