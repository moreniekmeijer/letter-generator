# Agentic Letter Generator V2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the app into `frontend/` and `backend/`, then build an agentic one-question-at-a-time interview with in-memory backend sessions and streamed final/try-again letter output.

**Architecture:** The current React/Vite app moves into `frontend/` and becomes a centered conversational workspace. A new Python FastAPI backend owns Mistral credentials, session memory, next-question orchestration, repetition avoidance, final prompt assembly, and SSE streaming. Frontend talks only to backend API endpoints and keeps the existing local daily generation limit for final generation and try-again.

**Tech Stack:** React, TypeScript, Vite, Vitest, React Testing Library, Python 3.9-compatible FastAPI, Pydantic, httpx, pytest

---

## File Structure

- `frontend/`: existing React/Vite app after migration.
- `frontend/src/App.tsx`: top-level agentic flow state.
- `frontend/src/components/AgenticWorkspace.tsx`: centered goal/question/output workspace.
- `frontend/src/components/GeneratePanel.tsx`: generation controls with copy/try-again visibility.
- `frontend/src/components/ResultPanel.tsx`: streamed letter output and copy action.
- `frontend/src/services/backendClient.ts`: typed API client and SSE parser for backend calls.
- `frontend/src/services/limitTracker.ts`: existing local generation limit.
- `frontend/src/__tests__/agentic-flow.test.tsx`: frontend V2 flow tests.
- `backend/app/main.py`: FastAPI app and routes.
- `backend/app/models.py`: Pydantic request/response/session models.
- `backend/app/session_store.py`: in-memory session lifecycle and memory state.
- `backend/app/agent.py`: prompt construction, question selection, completion decision, final/alternate letter instructions.
- `backend/app/mistral_client.py`: Mistral chat/stream client.
- `backend/tests/test_sessions.py`: backend API flow tests with mocked Mistral calls.
- `Makefile`: root commands for install/dev/test/build.
- `README.md`: split frontend/backend setup and V2 workflow.

### Task 1: Move Existing Frontend Into `frontend/`

**Files:**
- Move: `package.json` -> `frontend/package.json`
- Move: `package-lock.json` -> `frontend/package-lock.json`
- Move: `index.html` -> `frontend/index.html`
- Move: `vite.config.ts` -> `frontend/vite.config.ts`
- Move: `tsconfig.json` -> `frontend/tsconfig.json`
- Move: `src/` -> `frontend/src/`
- Modify: `README.md`
- Create: `Makefile`

- [ ] **Step 1: Move frontend files**

Run:

```bash
mkdir -p frontend
git mv package.json package-lock.json index.html vite.config.ts tsconfig.json frontend/
git mv src frontend/src
```

- [ ] **Step 2: Add root Makefile**

Create `Makefile`:

```makefile
SHELL := /bin/bash

.PHONY: help install install-frontend install-backend frontend-dev backend-dev dev test test-frontend test-backend build clean

help:
	@echo "make install           Install frontend and backend dependencies"
	@echo "make frontend-dev      Start Vite from frontend/"
	@echo "make backend-dev       Start FastAPI from backend/"
	@echo "make dev               Start backend and frontend together"
	@echo "make test              Run frontend and backend tests"
	@echo "make build             Build frontend"

install: install-frontend install-backend

install-frontend:
	cd frontend && npm install

install-backend:
	cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt

frontend-dev:
	cd frontend && npm run dev

backend-dev:
	cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8000

dev:
	( cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8000 ) & cd frontend && npm run dev

test: test-frontend test-backend

test-frontend:
	cd frontend && npm run test

test-backend:
	cd backend && source .venv/bin/activate && pytest

build:
	cd frontend && npm run build

clean:
	rm -rf backend/.venv frontend/dist frontend/coverage
```

- [ ] **Step 3: Update README paths**

Replace setup instructions with:

```md
# Letter Generator

V2 uses a split frontend/backend architecture.

## Structure

- `frontend/` - React + Vite app
- `backend/` - Python FastAPI app

## Development

```bash
make install
make dev
```

Frontend runs at `http://localhost:5173`.
Backend runs at `http://localhost:8000`.
```

- [ ] **Step 4: Verify frontend path still works**

Run: `cd frontend && npm run build`

Expected: build succeeds or reports only pre-existing test/build issues.

- [ ] **Step 5: Commit**

```bash
git add Makefile README.md frontend
git commit -m "chore: move React app into frontend folder"
```

### Task 2: Scaffold FastAPI Backend With Models

**Files:**
- Create: `backend/requirements.txt`
- Create: `backend/.env.example`
- Create: `backend/app/__init__.py`
- Create: `backend/app/models.py`
- Create: `backend/app/main.py`
- Create: `backend/tests/test_sessions.py`

- [ ] **Step 1: Add backend requirements**

Create `backend/requirements.txt`:

```text
fastapi>=0.115.0
uvicorn>=0.30.0
httpx>=0.27.0
python-dotenv>=1.0.1
pydantic>=2.8.0
pytest>=8.0.0
```

- [ ] **Step 2: Add backend env example**

Create `backend/.env.example`:

```text
MISTRAL_API_KEY=your_mistral_key_here
MISTRAL_MODEL=mistral-small-latest
MISTRAL_BASE_URL=https://api.mistral.ai
FRONTEND_ORIGIN=http://localhost:5173
```

- [ ] **Step 3: Add Pydantic models**

Create `backend/app/models.py`:

```python
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class CreateSessionRequest(BaseModel):
    goal: str = Field(min_length=3, max_length=500)


class SessionResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    session_id: str = Field(alias="sessionId")
    question: str
    memory_summary: str = Field(alias="memorySummary")


class AnswerRequest(BaseModel):
    answer: str = Field(min_length=1, max_length=2500)


class AnswerResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ready_to_generate: bool = Field(alias="readyToGenerate")
    question: Optional[str] = None
    memory_summary: str = Field(alias="memorySummary")


class ChatTurn(BaseModel):
    question: str
    answer: str


class SessionDebugResponse(BaseModel):
    session_id: str
    goal: str
    turns: List[ChatTurn]
    memory_summary: str
    asked_intents: List[str]
    ready_to_generate: bool
```

- [ ] **Step 4: Add minimal FastAPI app**

Create `backend/app/main.py`:

```python
import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
```

- [ ] **Step 5: Add health test**

Create `backend/tests/test_sessions.py`:

```python
from fastapi.testclient import TestClient

from app.main import app


def test_health() -> None:
    client = TestClient(app)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
```

- [ ] **Step 6: Run backend test**

Run: `cd backend && source .venv/bin/activate && pytest`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend
git commit -m "feat: scaffold FastAPI backend"
```

### Task 3: Implement In-Memory Session Store

**Files:**
- Create: `backend/app/session_store.py`
- Modify: `backend/tests/test_sessions.py`

- [ ] **Step 1: Write session store tests**

Append to `backend/tests/test_sessions.py`:

```python
from app.session_store import SessionStore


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
```

- [ ] **Step 2: Implement session store**

Create `backend/app/session_store.py`:

```python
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

    def create(self, goal: str) -> SessionState:
        session = SessionState(
            session_id=uuid4().hex,
            goal=goal,
            turns=[],
            memory_summary=f"User goal: {goal}",
            asked_intents=[],
        )
        self._sessions[session.session_id] = session
        return session

    def get(self, session_id: str) -> SessionState:
        return self._sessions[session_id]

    def has(self, session_id: str) -> bool:
        return session_id in self._sessions

    def record_answer(
        self,
        session_id: str,
        question: str,
        answer: str,
        intent: str,
        memory_summary: str,
    ) -> SessionState:
        session = self.get(session_id)
        session.turns.append(ChatTurn(question=question, answer=answer))
        if intent not in session.asked_intents:
            session.asked_intents.append(intent)
        session.memory_summary = memory_summary
        return session

    def mark_ready(self, session_id: str) -> SessionState:
        session = self.get(session_id)
        session.ready_to_generate = True
        return session
```

- [ ] **Step 3: Run test**

Run: `cd backend && source .venv/bin/activate && pytest tests/test_sessions.py`

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add backend/app/session_store.py backend/tests/test_sessions.py
git commit -m "feat: add in-memory session store"
```

### Task 4: Add Agent Prompting and Mistral Client

**Files:**
- Create: `backend/app/agent.py`
- Create: `backend/app/mistral_client.py`
- Modify: `backend/tests/test_sessions.py`

- [ ] **Step 1: Add agent unit tests**

Append to `backend/tests/test_sessions.py`:

```python
from app.agent import choose_fallback_question, normalize_intent


def test_agent_avoids_repeated_fallback_intents() -> None:
    first = choose_fallback_question(asked_intents=[])
    second = choose_fallback_question(asked_intents=[first.intent])
    assert first.intent != second.intent


def test_normalize_intent_is_stable() -> None:
    assert normalize_intent("Recipient details?") == "recipient-details"
```

- [ ] **Step 2: Implement agent helpers**

Create `backend/app/agent.py`:

```python
import re
from dataclasses import dataclass
from typing import List

from app.session_store import SessionState


@dataclass(frozen=True)
class AgentQuestion:
    question: str
    intent: str


FALLBACK_QUESTIONS = [
    AgentQuestion("Who should receive this letter?", "recipient"),
    AgentQuestion("What outcome do you want from the letter?", "desired-outcome"),
    AgentQuestion("What key facts must the letter include?", "key-facts"),
    AgentQuestion("What tone should the letter use?", "tone"),
    AgentQuestion("Are there any details the letter should avoid?", "constraints"),
]


def normalize_intent(value: str) -> str:
    normalized = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return normalized or "general"


def choose_fallback_question(asked_intents: List[str]) -> AgentQuestion:
    for question in FALLBACK_QUESTIONS:
        if question.intent not in asked_intents:
            return question
    return AgentQuestion("Is there anything else important before I write it?", "final-check")


def build_next_question_prompt(session: SessionState) -> str:
    return (
        "You are interviewing a user to write a strong letter. "
        "Ask exactly one short question. Do not repeat these intents: "
        f"{', '.join(session.asked_intents) or 'none'}.\\n\\n"
        f"Goal:\\n{session.goal}\\n\\nMemory:\\n{session.memory_summary}"
    )


def build_memory_prompt(session: SessionState, question: str, answer: str) -> str:
    return (
        "Update this memory summary using the new answer. Keep it concise and factual.\\n\\n"
        f"Current summary:\\n{session.memory_summary}\\n\\n"
        f"Question:\\n{question}\\n\\nAnswer:\\n{answer}"
    )


def build_completion_prompt(session: SessionState) -> str:
    return (
        "Decide if there is enough information to write a useful letter. "
        "Return only yes or no.\\n\\n"
        f"Goal:\\n{session.goal}\\n\\nMemory:\\n{session.memory_summary}\\n\\n"
        f"Answered questions: {len(session.turns)}"
    )


def build_letter_prompt(session: SessionState, is_retry: bool = False) -> str:
    retry_instruction = (
        "Write an alternate version with different wording and structure. "
        "Preserve the same facts and intent.\\n\\n"
        if is_retry
        else ""
    )
    return (
        "Write a complete letter. Return only the letter text. "
        "Use only the provided facts and reasonable style defaults.\\n\\n"
        f"{retry_instruction}Goal:\\n{session.goal}\\n\\nMemory:\\n{session.memory_summary}"
    )
```

- [ ] **Step 3: Implement Mistral client**

Create `backend/app/mistral_client.py`:

```python
import json
import os
from typing import AsyncIterator, List

import httpx
from fastapi import HTTPException


class MistralClient:
    def __init__(self) -> None:
        self.api_key = os.getenv("MISTRAL_API_KEY", "").strip()
        self.model = os.getenv("MISTRAL_MODEL", "mistral-small-latest").strip()
        self.base_url = os.getenv("MISTRAL_BASE_URL", "https://api.mistral.ai").rstrip("/")

    async def chat(self, prompt: str, temperature: float = 0.3) -> str:
        if not self.api_key:
            raise HTTPException(status_code=500, detail="Mistral API key is missing")

        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                f"{self.base_url}/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": self.model,
                    "temperature": temperature,
                    "messages": [{"role": "user", "content": prompt}],
                },
            )

        if response.status_code >= 400:
            raise HTTPException(status_code=500, detail="Mistral generation failed")

        payload = response.json()
        return str(payload["choices"][0]["message"]["content"]).strip()

    async def fake_stream(self, text: str) -> AsyncIterator[str]:
        for token in text.split(" "):
            yield f"data: {json.dumps({'type': 'token', 'value': token + ' '})}\\n\\n"
        yield f"data: {json.dumps({'type': 'done'})}\\n\\n"
```

- [ ] **Step 4: Run backend tests**

Run: `cd backend && source .venv/bin/activate && pytest`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/app/agent.py backend/app/mistral_client.py backend/tests/test_sessions.py
git commit -m "feat: add backend agent prompts and Mistral client"
```

### Task 5: Implement Backend Session and Streaming Routes

**Files:**
- Modify: `backend/app/main.py`
- Modify: `backend/tests/test_sessions.py`

- [ ] **Step 1: Add API flow tests with mocked agent calls**

Replace `backend/tests/test_sessions.py` API tests with:

```python
from fastapi.testclient import TestClient

from app.main import app, mistral_client, store


def test_session_answer_and_stream_flow(monkeypatch) -> None:
    async def fake_chat(prompt: str, temperature: float = 0.3) -> str:
        if "Decide if there is enough" in prompt:
            return "yes"
        if "Update this memory" in prompt:
            return "User needs a polite refund letter."
        if "Write a complete letter" in prompt:
            return "Dear Support, please refund my order."
        return "What outcome do you want?"

    monkeypatch.setattr(mistral_client, "chat", fake_chat)
    client = TestClient(app)

    created = client.post("/api/sessions", json={"goal": "Write a refund letter"})
    assert created.status_code == 200
    session_id = created.json()["sessionId"]

    answered = client.post(
        f"/api/sessions/{session_id}/answers",
        json={"answer": "I want a polite refund request."},
    )
    assert answered.status_code == 200
    assert answered.json()["readyToGenerate"] is True

    streamed = client.post(f"/api/sessions/{session_id}/letter/stream")
    assert streamed.status_code == 200
    assert "Dear Support" in streamed.text
```

- [ ] **Step 2: Implement routes**

Modify `backend/app/main.py` to expose:

```python
import json
import os

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from app.agent import (
    build_completion_prompt,
    build_letter_prompt,
    build_memory_prompt,
    build_next_question_prompt,
    choose_fallback_question,
    normalize_intent,
)
from app.mistral_client import MistralClient
from app.models import AnswerRequest, AnswerResponse, CreateSessionRequest, SessionDebugResponse, SessionResponse
from app.session_store import SessionStore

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


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/sessions", response_model=SessionResponse)
async def create_session(body: CreateSessionRequest) -> dict[str, str]:
    session = store.create(body.goal)
    first = choose_fallback_question([])
    session.asked_intents.append(first.intent)
    return {
        "session_id": session.session_id,
        "sessionId": session.session_id,
        "question": first.question,
        "memory_summary": session.memory_summary,
        "memorySummary": session.memory_summary,
    }


@app.post("/api/sessions/{session_id}/answers", response_model=AnswerResponse)
async def answer_session(session_id: str, body: AnswerRequest) -> dict[str, object]:
    if not store.has(session_id):
        raise HTTPException(status_code=404, detail="Session not found")

    session = store.get(session_id)
    last_question = session.turns[-1].question if session.turns else choose_fallback_question([]).question
    intent = normalize_intent(last_question)
    memory = await mistral_client.chat(build_memory_prompt(session, last_question, body.answer), temperature=0.1)
    session = store.record_answer(session_id, last_question, body.answer, intent, memory)
    completion = await mistral_client.chat(build_completion_prompt(session), temperature=0.0)

    if completion.lower().strip().startswith("yes") or len(session.turns) >= 5:
        store.mark_ready(session_id)
        return {
            "ready_to_generate": True,
            "readyToGenerate": True,
            "question": None,
            "memory_summary": session.memory_summary,
            "memorySummary": session.memory_summary,
        }

    question_text = await mistral_client.chat(build_next_question_prompt(session), temperature=0.4)
    intent = normalize_intent(question_text)
    if intent in session.asked_intents:
        fallback = choose_fallback_question(session.asked_intents)
        question_text = fallback.question
        intent = fallback.intent
    session.asked_intents.append(intent)

    return {
        "ready_to_generate": False,
        "readyToGenerate": False,
        "question": question_text.strip().split("\\n")[0],
        "memory_summary": session.memory_summary,
        "memorySummary": session.memory_summary,
    }


@app.post("/api/sessions/{session_id}/letter/stream")
async def stream_letter(session_id: str) -> StreamingResponse:
    return await _stream_letter(session_id, is_retry=False)


@app.post("/api/sessions/{session_id}/letter/retry/stream")
async def stream_retry_letter(session_id: str) -> StreamingResponse:
    return await _stream_letter(session_id, is_retry=True)


async def _stream_letter(session_id: str, is_retry: bool) -> StreamingResponse:
    if not store.has(session_id):
        raise HTTPException(status_code=404, detail="Session not found")
    session = store.get(session_id)
    text = await mistral_client.chat(build_letter_prompt(session, is_retry=is_retry), temperature=0.4)
    return StreamingResponse(mistral_client.fake_stream(text), media_type="text/event-stream")


@app.get("/api/sessions/{session_id}", response_model=SessionDebugResponse)
def get_session(session_id: str):
    if not store.has(session_id):
        raise HTTPException(status_code=404, detail="Session not found")
    return store.get(session_id)
```

- [ ] **Step 3: Run backend tests**

Run: `cd backend && source .venv/bin/activate && pytest`

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add backend/app/main.py backend/tests/test_sessions.py
git commit -m "feat: add agentic session and streaming routes"
```

### Task 6: Add Frontend Backend Client

**Files:**
- Create: `frontend/src/services/backendClient.ts`
- Create: `frontend/src/__tests__/backendClient.test.ts`

- [ ] **Step 1: Add client tests**

Create `frontend/src/__tests__/backendClient.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { parseSseEvents } from "../services/backendClient";

describe("parseSseEvents", () => {
  it("parses token events", () => {
    const events = parseSseEvents('data: {"type":"token","value":"Hello "}\\n\\n');
    expect(events).toEqual([{ type: "token", value: "Hello " }]);
  });
});
```

- [ ] **Step 2: Implement backend client**

Create `frontend/src/services/backendClient.ts`:

```ts
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

export type CreateSessionResponse = {
  sessionId: string;
  question: string;
  memorySummary: string;
};

export type AnswerResponse = {
  readyToGenerate: boolean;
  question: string | null;
  memorySummary: string;
};

export type StreamEvent = {
  type: "token" | "done";
  value?: string;
};

export function parseSseEvents(chunk: string): StreamEvent[] {
  return chunk
    .split("\\n\\n")
    .flatMap((event) => event.split("\\n"))
    .filter((line) => line.startsWith("data: "))
    .map((line) => JSON.parse(line.slice(6)) as StreamEvent);
}

export async function createSession(goal: string): Promise<CreateSessionResponse> {
  const response = await fetch(`${API_BASE_URL}/api/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ goal }),
  });
  if (!response.ok) throw new Error("SESSION_CREATE_FAILED");
  return (await response.json()) as CreateSessionResponse;
}

export async function submitAnswer(sessionId: string, answer: string): Promise<AnswerResponse> {
  const response = await fetch(`${API_BASE_URL}/api/sessions/${sessionId}/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answer }),
  });
  if (!response.ok) throw new Error("ANSWER_SUBMIT_FAILED");
  return (await response.json()) as AnswerResponse;
}

export async function streamLetter(
  sessionId: string,
  isRetry: boolean,
  onToken: (value: string) => void,
): Promise<void> {
  const endpoint = isRetry ? "letter/retry/stream" : "letter/stream";
  const response = await fetch(`${API_BASE_URL}/api/sessions/${sessionId}/${endpoint}`, {
    method: "POST",
  });
  if (!response.ok || !response.body) throw new Error("STREAM_FAILED");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\\n\\n");
    buffer = chunks.pop() ?? "";
    for (const event of parseSseEvents(chunks.join("\\n\\n"))) {
      if (event.type === "token" && event.value) onToken(event.value);
    }
  }
}
```

- [ ] **Step 3: Run frontend client test**

Run: `cd frontend && npm run test -- src/__tests__/backendClient.test.ts`

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/services/backendClient.ts frontend/src/__tests__/backendClient.test.ts
git commit -m "feat: add frontend backend API client"
```

### Task 7: Replace Static Wizard With Centered Agentic Workspace

**Files:**
- Create: `frontend/src/components/AgenticWorkspace.tsx`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/components/GeneratePanel.tsx`
- Modify: `frontend/src/components/ResultPanel.tsx`
- Modify: `frontend/src/styles.css`
- Create: `frontend/src/__tests__/agentic-flow.test.tsx`

- [ ] **Step 1: Add frontend flow test**

Create `frontend/src/__tests__/agentic-flow.test.tsx`:

```tsx
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App";

vi.mock("../services/backendClient", () => ({
  createSession: vi.fn(async () => ({
    sessionId: "session-1",
    question: "Who should receive this letter?",
    memorySummary: "User wants a letter.",
  })),
  submitAnswer: vi.fn(async () => ({
    readyToGenerate: true,
    question: null,
    memorySummary: "User wants a refund letter to support.",
  })),
  streamLetter: vi.fn(async (_sessionId: string, _isRetry: boolean, onToken: (value: string) => void) => {
    onToken("Dear Support, ");
    onToken("please help.");
  }),
}));

describe("agentic V2 flow", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("asks a dynamic question and streams the final letter", async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText("What do you want this letter to achieve?"), {
      target: { value: "I need a refund letter" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    expect(await screen.findByText("Who should receive this letter?")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Your answer"), {
      target: { value: "Support team" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("button", { name: "Generate" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    expect(await screen.findByText(/Dear Support/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Implement AgenticWorkspace**

Create `frontend/src/components/AgenticWorkspace.tsx`:

```tsx
type AgenticWorkspaceProps = {
  goal: string;
  question: string | null;
  answer: string;
  readyToGenerate: boolean;
  letter: string;
  isBusy: boolean;
  onGoalChange: (value: string) => void;
  onAnswerChange: (value: string) => void;
  onStart: () => void;
  onSubmitAnswer: () => void;
  onGenerate: () => void;
  onRetry: () => void;
  onCopy: () => void;
};

export function AgenticWorkspace({
  goal,
  question,
  answer,
  readyToGenerate,
  letter,
  isBusy,
  onGoalChange,
  onAnswerChange,
  onStart,
  onSubmitAnswer,
  onGenerate,
  onRetry,
  onCopy,
}: AgenticWorkspaceProps) {
  if (letter) {
    return (
      <section className="workspace">
        <pre className="letter-output">{letter}</pre>
        <div className="workspace-actions">
          <button type="button" onClick={onCopy}>Copy</button>
          <button type="button" onClick={onRetry} disabled={isBusy}>Try again</button>
        </div>
      </section>
    );
  }

  if (readyToGenerate) {
    return (
      <section className="workspace">
        <p className="agent-question">I have enough context to write the letter.</p>
        <button type="button" onClick={onGenerate} disabled={isBusy}>Generate</button>
      </section>
    );
  }

  if (question) {
    return (
      <section className="workspace">
        <p className="agent-question">{question}</p>
        <label htmlFor="answer">Your answer</label>
        <textarea id="answer" value={answer} onChange={(event) => onAnswerChange(event.target.value)} />
        <button type="button" onClick={onSubmitAnswer} disabled={isBusy || !answer.trim()}>Send</button>
      </section>
    );
  }

  return (
    <section className="workspace">
      <label htmlFor="goal">What do you want this letter to achieve?</label>
      <textarea id="goal" value={goal} onChange={(event) => onGoalChange(event.target.value)} />
      <button type="button" onClick={onStart} disabled={isBusy || !goal.trim()}>Start</button>
    </section>
  );
}
```

- [ ] **Step 3: Wire App to backend client and limits**

Modify `frontend/src/App.tsx` to:

```tsx
import { useMemo, useState } from "react";
import { AgenticWorkspace } from "./components/AgenticWorkspace";
import { ErrorNotice } from "./components/ErrorNotice";
import { createSession, streamLetter, submitAnswer } from "./services/backendClient";
import { DAILY_GENERATION_LIMIT, canGenerate, incrementUsage } from "./services/limitTracker";
import { loadUsage, saveUsage } from "./services/storage";
import "./styles.css";

const ERROR_MESSAGE = "500: Could not generate letter. Try again.";

const todayKey = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

function App() {
  const [goal, setGoal] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [question, setQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [readyToGenerate, setReadyToGenerate] = useState(false);
  const [letter, setLetter] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState(() => loadUsage());

  const today = todayKey();
  const limitReached = !canGenerate(usage, today);
  const remainingAttempts = useMemo(() => {
    if (usage.date !== today) return DAILY_GENERATION_LIMIT;
    return Math.max(0, DAILY_GENERATION_LIMIT - usage.count);
  }, [today, usage]);

  const consumeAttempt = (): boolean => {
    if (limitReached) return false;
    const next = incrementUsage(usage, todayKey());
    setUsage(next);
    saveUsage(next);
    return true;
  };

  const start = async () => {
    setIsBusy(true);
    setError(null);
    try {
      const created = await createSession(goal);
      setSessionId(created.sessionId);
      setQuestion(created.question);
    } catch {
      setError(ERROR_MESSAGE);
    } finally {
      setIsBusy(false);
    }
  };

  const send = async () => {
    if (!sessionId) return;
    setIsBusy(true);
    setError(null);
    try {
      const result = await submitAnswer(sessionId, answer);
      setAnswer("");
      setReadyToGenerate(result.readyToGenerate);
      setQuestion(result.question);
    } catch {
      setError(ERROR_MESSAGE);
    } finally {
      setIsBusy(false);
    }
  };

  const generate = async (isRetry: boolean) => {
    if (!sessionId || !consumeAttempt()) return;
    setIsBusy(true);
    setError(null);
    setLetter("");
    try {
      await streamLetter(sessionId, isRetry, (token) => setLetter((current) => current + token));
    } catch {
      setError(ERROR_MESSAGE);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <main className="app-shell">
      <AgenticWorkspace
        goal={goal}
        question={question}
        answer={answer}
        readyToGenerate={readyToGenerate && !limitReached}
        letter={letter}
        isBusy={isBusy}
        onGoalChange={setGoal}
        onAnswerChange={setAnswer}
        onStart={start}
        onSubmitAnswer={send}
        onGenerate={() => generate(false)}
        onRetry={() => generate(true)}
        onCopy={() => navigator.clipboard.writeText(letter)}
      />
      <p className="attempts-note">{limitReached ? "Daily limit reached (3/3)." : `${remainingAttempts} attempts remaining today.`}</p>
      {error ? <ErrorNotice message={error} /> : null}
    </main>
  );
}

export default App;
```

- [ ] **Step 4: Add centered workspace CSS**

Modify `frontend/src/styles.css` to include:

```css
.app-shell {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 32px;
}

.workspace {
  width: min(760px, 100%);
  display: grid;
  gap: 16px;
}

.agent-question {
  font-size: 1.35rem;
  line-height: 1.35;
}

.letter-output {
  white-space: pre-wrap;
  font-family: "Iowan Old Style", "Palatino Linotype", serif;
  line-height: 1.6;
}

.workspace-actions {
  display: flex;
  gap: 12px;
}
```

- [ ] **Step 5: Run frontend test**

Run: `cd frontend && npm run test -- src/__tests__/agentic-flow.test.tsx`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/App.tsx frontend/src/components/AgenticWorkspace.tsx frontend/src/components/GeneratePanel.tsx frontend/src/components/ResultPanel.tsx frontend/src/styles.css frontend/src/__tests__/agentic-flow.test.tsx
git commit -m "feat: add centered agentic frontend flow"
```

### Task 8: Remove Browser Mistral Client and Static Form Tests

**Files:**
- Delete: `frontend/src/services/mistralClient.ts`
- Delete: `frontend/src/services/promptBuilder.ts`
- Delete: `frontend/src/components/LetterWizard.tsx`
- Delete: `frontend/src/components/DraftsPanel.tsx`
- Delete: `frontend/src/__tests__/app-flow.test.tsx`
- Delete: `frontend/src/__tests__/promptBuilder.test.ts`
- Delete: `frontend/src/types/letter.ts`
- Modify: `frontend/src/services/storage.ts`

- [ ] **Step 1: Remove obsolete files**

Run:

```bash
git rm frontend/src/services/mistralClient.ts frontend/src/services/promptBuilder.ts frontend/src/components/LetterWizard.tsx frontend/src/components/DraftsPanel.tsx frontend/src/__tests__/promptBuilder.test.ts frontend/src/__tests__/app-flow.test.tsx frontend/src/types/letter.ts
```

- [ ] **Step 2: Simplify storage to usage only**

Modify `frontend/src/services/storage.ts` to keep only:

```ts
import type { UsageState } from "./limitTracker";

export const USAGE_STORAGE_KEY = "letterGeneratorUsage";

const DEFAULT_USAGE: UsageState = {
  date: "",
  count: 0,
};

export function loadUsage(): UsageState {
  try {
    const raw = window.localStorage.getItem(USAGE_STORAGE_KEY);
    if (!raw) return DEFAULT_USAGE;
    const parsed = JSON.parse(raw) as Partial<UsageState>;
    if (typeof parsed.date === "string" && typeof parsed.count === "number") {
      return { date: parsed.date, count: parsed.count };
    }
    return DEFAULT_USAGE;
  } catch {
    return DEFAULT_USAGE;
  }
}

export function saveUsage(usage: UsageState): void {
  try {
    window.localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // Storage is optional for V2.
  }
}
```

- [ ] **Step 3: Replace storage tests**

Modify `frontend/src/__tests__/storage.test.ts` to:

```ts
import { afterEach, describe, expect, it } from "vitest";
import { loadUsage, saveUsage } from "../services/storage";

describe("storage service", () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it("persists usage state", () => {
    saveUsage({ date: "2026-05-09", count: 2 });
    expect(loadUsage()).toEqual({ date: "2026-05-09", count: 2 });
  });

  it("falls back for malformed usage state", () => {
    window.localStorage.setItem("letterGeneratorUsage", "[]");
    expect(loadUsage()).toEqual({ date: "", count: 0 });
  });
});
```

- [ ] **Step 4: Run frontend tests**

Run: `cd frontend && npm run test`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src
git commit -m "chore: remove obsolete frontend-only generation code"
```

### Task 9: Final Docs and Verification

**Files:**
- Modify: `README.md`
- Modify: `backend/.env.example`

- [ ] **Step 1: Finalize README**

Ensure `README.md` includes:

```md
## Environment

Backend env lives in `backend/.env`.
Frontend does not store provider API keys.

## Commands

- `make install`
- `make dev`
- `make test`
- `make build`
```

- [ ] **Step 2: Run full verification**

Run:

```bash
make test
make build
```

Expected: all tests pass and frontend builds.

- [ ] **Step 3: Manual validation**

Run:

```bash
make dev
```

Validate:

- Start session.
- Answer one or more questions.
- Generate streamed letter.
- Try again streams alternate version.
- Copy works.

- [ ] **Step 4: Commit**

```bash
git add README.md backend/.env.example
git commit -m "docs: add V2 setup and validation notes"
```
