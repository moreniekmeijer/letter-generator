# Letter Generator Design Spec

Date: 2026-05-08
Status: Approved for planning

## 1. Product Scope

V1 is a frontend-only guided letter generator for individuals.

Users can create many letter types by selecting a type and answering guided prompts. Users can select a tone, generate text, view the generated letter, copy it, and request a regenerated variant using the same wizard input. No sign-in is required.

The app stores temporary local data in `localStorage` for draft reuse and daily generation tracking.

## 2. Architecture and Data Flow

- Platform: desktop-only React application.
- Input flow: guided multi-step wizard captures structured inputs:
  - letter type
  - recipient context
  - purpose
  - key points
  - tone
  - optional constraints
- Prompt architecture:
  - one base `letter-writer` system prompt for universal writing rules
  - one letter-type prompt template selected by `letterType`
  - one user payload built from wizard inputs
  - optional regenerate instruction when user clicks `Try again` to request an alternative draft with same constraints
- Generation flow:
  - frontend assembles prompt from system + type template + wizard payload
  - frontend calls Gemini API
  - response is normalized into plain letter text
  - output is shown in result view
- Regeneration flow:
  - after successful generation, user can click `Try again`
  - app reuses same wizard inputs and requests an alternate version
  - regeneration consumes one daily generation attempt
- Usage limiting:
  - max 3 generated letters per local day
  - counter persisted in `localStorage`
  - automatic reset when local date changes
  - generate and regenerate actions disabled when limit is reached
- Draft persistence:
  - store up to 3 recent drafts in `localStorage`
  - user can reload or delete local drafts
- Error behavior:
  - if generation fails for any backend/API reason, show a simple generic error:
    - `500: Could not generate letter. Try again.`

## 3. Component Design

- `AppShell`
  - desktop layout and top-level state wiring
  - step progress and global status surface
- `LetterWizard`
  - multi-step guided form
  - per-step validation and input collection
- `GeneratePanel`
  - primary `Generate` trigger
  - loading state
  - daily limit status and disabled state
- `ResultPanel`
  - generated letter rendering
  - copy-to-clipboard action
  - `Try again` action for alternate draft generation
- `DraftsPanel`
  - up to 3 local drafts
  - load and delete actions
- `LimitBadge`
  - `used/3` indicator
  - day-reset clarity
- `ErrorNotice`
  - concise error rendering
  - retry affordance

## 4. Error Handling

- If request/network/API fails, show generic 500-style message and preserve current form input.
- If response payload is malformed/unexpected, fail safely with the same generic error message.
- If `localStorage` is unavailable, app remains usable without persistence features.
- If daily limit is reached, disable generate/regenerate actions until local date reset.

## 5. Non-Functional Requirements

- Performance:
  - first screen should be usable in under 2 seconds on a typical desktop connection
- Accessibility:
  - keyboard-usable wizard flow
  - explicit labels for all inputs
  - visible focus states
- Reliability:
  - no UI crashes from malformed generation responses
  - user input should not be lost on generation/regeneration failures
- Privacy:
  - local-only persistence for drafts and usage metadata
  - no account-level user data storage in V1

## 6. Out of Scope (V1)

- Mobile-responsive behavior
- Authentication and accounts
- Cloud sync/history
- File export (`.txt`/`.pdf`)
- Advanced error diagnostics shown to users

## 7. Success Criteria

- User can complete guided steps and generate a letter in one flow.
- User can select different letter types and tones.
- User can copy generated output.
- User can click `Try again` to generate an alternate version with the same inputs.
- User sees clear daily usage (`0/3` to `3/3`) and limit enforcement works for both generate and regenerate actions.
- App remains functional with graceful error behavior.

