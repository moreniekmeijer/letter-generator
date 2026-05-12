# Letter Generator

Agentic V2 letter generator with a React/Vite frontend and a Python FastAPI backend.

The frontend presents one centered conversation-style workspace. The backend owns the
Mistral API key, in-memory session state, agent questions, memory updates, final
letter prompting, and server-sent-event streaming.

## Structure

- `frontend/` - React + TypeScript + Vite app
- `backend/` - FastAPI app with in-memory sessions
- `Makefile` - shared install, dev, test, and build commands

## Environment

Backend env lives in `backend/.env`. Frontend does not store provider API keys.

Create `backend/.env` from the example:

```bash
cp backend/.env.example backend/.env
```

Then set:

```bash
MISTRAL_API_KEY=your_mistral_key_here
MISTRAL_MODEL=mistral-small-latest
MISTRAL_BASE_URL=https://api.mistral.ai
FRONTEND_ORIGIN=http://localhost:5173
```

The frontend calls `http://localhost:8000` by default. If needed, add
`VITE_API_BASE_URL=http://localhost:8000` to `frontend/.env`.

## Prerequisites

- Node.js with `npm`
- Python 3

## Commands

- `make install` - install frontend and backend dependencies
- `make dev` - start FastAPI on `http://localhost:8000` and Vite on `http://localhost:5173`
- `make test` - run frontend and backend tests
- `make build` - type-check and build the frontend

You can also run services separately:

- `make frontend-dev`
- `make backend-dev`
- `make test-frontend`
- `make test-backend`

## Development

```bash
make install
make dev
```

Open `http://localhost:5173` and use the app:

1. Enter what the letter should achieve.
2. Answer the agent's one-question-at-a-time prompts.
3. Generate the streamed letter.
4. Use `Try again` for an alternate streamed version.
5. Use `Copy` once generation has finished.

## Validation

Before shipping changes, run:

```bash
make test
make build
```

Implementation verification from this Codex environment:

- `make test` could not complete because `npm` is not available on PATH.
- `make build` could not complete because `npm` is not available on PATH.
- `uv run --with-requirements requirements.txt pytest` from `backend/` passed with 16 tests.

Manual validation:

```bash
make dev
```

Then verify that you can start a session, answer one or more questions, stream a
letter, try again for an alternate version, and copy the final text.
