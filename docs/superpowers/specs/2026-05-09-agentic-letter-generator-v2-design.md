# Agentic Letter Generator V2 Design Spec

Date: 2026-05-09
Status: Approved for implementation planning

## 1. Product Direction

V2 turns the letter generator from a static form into a focused agentic writing session.

The user starts with a high-level goal. The system then asks one useful question at a time, remembers answers, avoids repetition, decides when enough context exists, and streams the final letter in the same centered workspace.

The experience should feel like a helpful writing partner, not a dashboard or long form.

## 2. Architecture

The repository will be split into separate frontend and backend folders:

```text
letter-generator/
  frontend/
    package.json
    package-lock.json
    index.html
    vite.config.ts
    tsconfig.json
    src/
  backend/
    app/
    requirements.txt
    .env.example
  docs/
  README.md
  Makefile
```

The existing React/Vite app becomes `frontend/`. It will be adapted to use the backend instead of calling Mistral from the browser.

The new Python FastAPI backend owns:

- Mistral API key and model configuration
- in-memory interview sessions
- next-question generation
- conversation memory and summary
- repetition avoidance
- final letter prompt assembly
- streamed final letter output

The frontend owns:

- one centered conversational workspace
- current question display
- answer input
- final streamed letter rendering
- copy action
- try-again action
- local daily generation limit display/enforcement

## 3. Agent Behavior

The backend agent behaves like an interview partner.

Rules:

- Ask exactly one question at a time.
- Keep each question short, specific, and easy to answer.
- Use previous answers as memory.
- Avoid repeating questions or asking for information already provided.
- Ask follow-up questions only when they improve the final letter.
- Prefer helpful defaults instead of asking unnecessary questions.
- Stop when enough information exists to write a useful letter.
- Preserve user facts and do not invent details.
- Write the final letter using only collected context and reasonable style defaults.

In-memory session state stores:

- `session_id`
- original user goal
- ordered Q/A turns
- rolling memory summary
- normalized asked-question intents
- completion status

Sessions are intentionally in-memory for V2. Refreshing or restarting the backend may lose the conversation.

## 4. Backend API

`POST /api/sessions`

Creates a new in-memory interview session from an initial goal.

Returns:

- `sessionId`
- first agent question
- current memory summary

`POST /api/sessions/{sessionId}/answers`

Adds the user's answer, updates memory, checks whether enough information exists, and returns either the next question or `readyToGenerate: true`.

`POST /api/sessions/{sessionId}/letter/stream`

Streams the final letter as server-sent events.

`POST /api/sessions/{sessionId}/letter/retry/stream`

Streams an alternate final letter using the same session memory. The alternate version should preserve facts and intent while changing wording and structure.

`GET /api/sessions/{sessionId}`

Development/debug endpoint for inspecting session state.

Backend environment variables:

- `MISTRAL_API_KEY`
- `MISTRAL_MODEL`
- `MISTRAL_BASE_URL`
- `FRONTEND_ORIGIN`

## 5. Frontend Experience

The frontend is a single centered writing workspace.

At any moment, the main center area shows one of:

- initial goal prompt
- current agent question and answer box
- streamed final letter output

Previous Q/A does not need to stay visible by default. The backend remembers the session. The UI can optionally expose a small history/progress affordance later, but it is not required for V2.

Once the final letter starts streaming, the question UI gives way to the letter output.

When letter text exists:

- show `Copy`
- show `Try again`

`Try again` uses the same backend session memory, requests an alternate version, and streams the replacement letter into the same centered area.

## 6. Streaming and Limits

Streaming:

- Frontend calls the stream endpoint when the backend marks the session ready.
- Text appears token-by-token in the centered output area.
- Stream failure shows a generic user-facing error.
- Backend logs provider details; frontend does not expose raw provider errors.

Generation limits:

- Existing local daily generation limit remains for V2.
- Initial final-letter generation counts against the limit.
- `Try again` counts against the same limit.
- Backend may add server-side limits later, but V2 only requires local limit behavior.

## 7. Error Handling

Frontend errors:

- Missing/invalid backend key surfaces as a generic generation error.
- Lost session shows a recoverable start-again state.
- Stream failure keeps the session available for retry when possible.
- The UI should avoid exposing raw Mistral errors.

Backend errors:

- Missing Mistral config returns a controlled API error.
- Mistral failures are logged server-side.
- Invalid session IDs return `404`.
- Unexpected LLM response shape returns a controlled API error.

## 8. Testing and Validation

Backend tests:

- Start session.
- Submit answer.
- Receive next question or ready state.
- Verify memory summary updates.
- Verify repeated question intents are avoided.
- Stream final letter.
- Stream try-again letter from the same session.
- Mock Mistral calls so tests do not use API quota.

Frontend tests:

- Initial goal entry.
- Current question rendering.
- Answer submission.
- Ready-to-generate state.
- Streamed output rendering.
- `Copy` and `Try again` appear when text exists.
- `Try again` streams replacement output.
- Daily limit disables generation and try-again.

Manual validation:

- `make dev` starts backend and frontend.
- One full interview can complete.
- Final letter streams into the UI.
- Try again streams an alternate version.
- Copy action works.
- Refresh/restart behavior is acceptable for in-memory V2.

## 9. Out of Scope

- Persistent database sessions.
- User accounts.
- Cloud history.
- Server-side billing/account quotas.
- PDF/TXT export.
- Multi-provider backend support.
- Full visible conversation history by default.

