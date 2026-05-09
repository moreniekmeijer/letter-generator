from threading import RLock
from typing import Dict, List
from uuid import uuid4

from pydantic import BaseModel

from app.models import ChatTurn


class SessionState(BaseModel):
    session_id: str
    goal: str
    turns: List[ChatTurn]
    memory_summary: str
    asked_intents: List[str]
    ready_to_generate: bool = False


class SessionStore:
    def __init__(self) -> None:
        self._sessions: Dict[str, SessionState] = {}
        self._lock = RLock()

    def create(self, goal: str) -> SessionState:
        with self._lock:
            session = SessionState(
                session_id=uuid4().hex,
                goal=goal,
                turns=[],
                memory_summary=f"User goal: {goal}",
                asked_intents=[],
            )
            self._sessions[session.session_id] = session

            return self._copy_session(session)

    def get(self, session_id: str) -> SessionState:
        with self._lock:
            return self._copy_session(self._sessions[session_id])

    def has(self, session_id: str) -> bool:
        with self._lock:
            return session_id in self._sessions

    def record_answer(
        self,
        session_id: str,
        question: str,
        answer: str,
        intent: str,
        memory_summary: str,
    ) -> SessionState:
        with self._lock:
            session = self._sessions[session_id]
            session.turns.append(ChatTurn(question=question, answer=answer))
            if intent not in session.asked_intents:
                session.asked_intents.append(intent)
            session.memory_summary = memory_summary

            return self._copy_session(session)

    def mark_ready(self, session_id: str) -> SessionState:
        with self._lock:
            session = self._sessions[session_id]
            session.ready_to_generate = True

            return self._copy_session(session)

    def _copy_session(self, session: SessionState) -> SessionState:
        return session.model_copy(deep=True)
