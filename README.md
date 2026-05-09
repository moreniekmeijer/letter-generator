# Letter Generator

V2 is moving toward a split frontend/backend architecture for an agentic letter-generation workflow.

## Structure

- `frontend/` - React + Vite app moved in Task 1
- `backend/` - Python FastAPI app added in the next implementation task

## Development

In this Task 1 intermediate state, the frontend is available now and backend commands gracefully skip until `backend/requirements.txt` exists.

Install available dependencies and start the frontend from the repository root:

```bash
make install
make frontend-dev
```

Frontend runs at `http://localhost:5173`.
After the backend is scaffolded in the next task, `make dev` will start both the backend at `http://localhost:8000` and the frontend.

## Commands

- `make install` - Install frontend dependencies and skip backend dependencies until Task 2 adds `backend/requirements.txt`
- `make install-backend` - Install backend dependencies once the backend exists; otherwise print a skip message
- `make frontend-dev` - Start the React/Vite frontend from `frontend/`
- `make backend-dev` - Start the FastAPI backend once scaffolded; otherwise fail with a clear message
- `make dev` - Start both services once backend exists, or start the frontend only in the Task 1 intermediate state
- `make test` - Run frontend tests and skip backend tests until Task 2 adds the backend
- `make build` - Build the frontend

## Frontend Environment

Until the backend owns Mistral credentials, the migrated frontend still reads Vite environment variables from `frontend/.env`:

```bash
VITE_MISTRAL_API_KEY=your_mistral_key_here
VITE_MISTRAL_MODEL=mistral-small-latest
# Optional base URL override
# VITE_MISTRAL_BASE_URL=https://api.mistral.ai
```
