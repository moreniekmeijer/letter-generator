# Letter Generator V1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a desktop-focused React frontend app that guides users through letter creation, generates letters via Gemini API, supports regenerating alternative drafts from the same input, enforces a 3-per-day local limit, and supports copying plus local draft reuse.

**Architecture:** A single-page React app with focused UI components (`AppShell`, `LetterWizard`, `GeneratePanel`, `ResultPanel`, `DraftsPanel`) and service modules (`promptBuilder`, `geminiClient`, `storage`, `limitTracker`). State is managed in React with local persistence via `localStorage`, and generation/regeneration errors are surfaced as a generic 500-style message.

**Tech Stack:** React, TypeScript, Vite, Vitest, React Testing Library

---

## File Structure

- `package.json`: scripts and dependencies for React/Vite + test tooling
- `index.html`: app mount point
- `src/main.tsx`: React bootstrap
- `src/App.tsx`: top-level composition and workflow state
- `src/types/letter.ts`: shared domain types
- `src/components/AppShell.tsx`: desktop shell and layout
- `src/components/LetterWizard.tsx`: multi-step guided input flow
- `src/components/GeneratePanel.tsx`: generate controls and limit state display
- `src/components/ResultPanel.tsx`: generated output + copy + try-again action
- `src/components/DraftsPanel.tsx`: recent draft list and restore/delete actions
- `src/components/ErrorNotice.tsx`: generic error rendering
- `src/services/promptBuilder.ts`: system prompt + letter-type templates + user payload assembly
- `src/services/geminiClient.ts`: Gemini API request/response handling
- `src/services/storage.ts`: localStorage reads/writes for drafts and usage data
- `src/services/limitTracker.ts`: per-day usage counter logic
- `src/styles.css`: desktop-focused styling and focus states
- `src/__tests__/promptBuilder.test.ts`: unit tests for prompt composition
- `src/__tests__/limitTracker.test.ts`: unit tests for daily cap/reset behavior
- `src/__tests__/storage.test.ts`: unit tests for persistence behavior
- `src/__tests__/app-flow.test.tsx`: integration-style UI flow tests

## Key Behavioral Rules

- Both `Generate` and `Try again` consume one generation attempt from the daily `3/day` limit.
- `Try again` is available only after a successful generated result exists.
- `Try again` reuses the same wizard input and adds a regenerate instruction to request an alternative draft.
- API failures for generate/regenerate always render: `500: Could not generate letter. Try again.`

### Task 1: Scaffold React + TypeScript Project

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `src/main.tsx`
- Create: `src/App.tsx`

- [ ] **Step 1: Create project manifest and scripts**
Run:
```bash
npm create vite@latest . -- --template react-ts
npm install
npm install -D vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

- [ ] **Step 2: Add test script and Vitest config**
Update `package.json` scripts to include:
```json
{
  "test": "vitest run",
  "test:watch": "vitest"
}
```

- [ ] **Step 3: Verify app boots**
Run: `npm run build`
Expected: build succeeds without TypeScript errors

- [ ] **Step 4: Commit**
```bash
git add package.json tsconfig*.json vite.config.ts index.html src/main.tsx src/App.tsx
git commit -m "chore: scaffold React TypeScript app"
```

### Task 2: Define Domain Types and Local State Model

**Files:**
- Create: `src/types/letter.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1: Write failing test for domain shape**
Create `src/__tests__/types-compile.test.ts` asserting `LetterInput` includes `letterType`, `recipientContext`, `purpose`, `keyPoints`, `tone`, `constraints`.

- [ ] **Step 2: Implement domain types**
Add:
```ts
export type TonePreset = "formal" | "friendly" | "persuasive" | "neutral";

export type LetterInput = {
  letterType: string;
  recipientContext: string;
  purpose: string;
  keyPoints: string[];
  tone: TonePreset;
  constraints: string;
};
```

- [ ] **Step 3: Run tests**
Run: `npm run test -- src/__tests__/types-compile.test.ts`
Expected: PASS

- [ ] **Step 4: Commit**
```bash
git add src/types/letter.ts src/__tests__/types-compile.test.ts src/App.tsx
git commit -m "feat: add letter domain types"
```

### Task 3: Prompt Architecture (System + Type Template + Payload)

**Files:**
- Create: `src/services/promptBuilder.ts`
- Create: `src/__tests__/promptBuilder.test.ts`

- [ ] **Step 1: Write failing prompt composition tests**
Cover:
- includes base `letter-writer` system prompt
- applies letter-type template text
- injects wizard inputs
- adds regenerate instruction when `isRegenerate=true`

- [ ] **Step 2: Implement prompt builder**
Expose:
- `buildPrompt(input: LetterInput, options?: { isRegenerate?: boolean }): string`
- internal `SYSTEM_PROMPT`
- `LETTER_TYPE_TEMPLATES: Record<string, string>` with a safe default template

- [ ] **Step 3: Run unit tests**
Run: `npm run test -- src/__tests__/promptBuilder.test.ts`
Expected: PASS

- [ ] **Step 4: Commit**
```bash
git add src/services/promptBuilder.ts src/__tests__/promptBuilder.test.ts
git commit -m "feat: add prompt builder with system and type templates"
```

### Task 4: Implement Daily Limit Tracker (3/Day)

**Files:**
- Create: `src/services/limitTracker.ts`
- Create: `src/__tests__/limitTracker.test.ts`

- [ ] **Step 1: Write failing tests for increment/reset/limit behavior**
Cover same-day block at `3`, day reset, and shared use for generate/regenerate paths.

- [ ] **Step 2: Implement limit tracker service**
Expose:
- `canGenerate(state, today)`
- `incrementUsage(state, today)`

- [ ] **Step 3: Run unit tests**
Run: `npm run test -- src/__tests__/limitTracker.test.ts`
Expected: PASS

- [ ] **Step 4: Commit**
```bash
git add src/services/limitTracker.ts src/__tests__/limitTracker.test.ts
git commit -m "feat: add daily generation limit service"
```

### Task 5: Implement Local Storage Service (Drafts + Usage)

**Files:**
- Create: `src/services/storage.ts`
- Create: `src/__tests__/storage.test.ts`

- [ ] **Step 1: Write failing tests for save/load and max-3 drafts**
Cover:
- add draft prepends and trims to 3
- safe read fallback on malformed/localStorage errors

- [ ] **Step 2: Implement storage helpers**
Expose:
- `addDraft`
- `loadDrafts` / `saveDrafts`
- `loadUsage` / `saveUsage`
- safe fallback behavior when storage unavailable

- [ ] **Step 3: Run unit tests**
Run: `npm run test -- src/__tests__/storage.test.ts`
Expected: PASS

- [ ] **Step 4: Commit**
```bash
git add src/services/storage.ts src/__tests__/storage.test.ts
git commit -m "feat: add local storage services for drafts and usage"
```

### Task 6: Build Guided Wizard + Generate/Result UI (with Try Again)

**Files:**
- Create: `src/components/AppShell.tsx`
- Create: `src/components/LetterWizard.tsx`
- Create: `src/components/GeneratePanel.tsx`
- Create: `src/components/ResultPanel.tsx`
- Create: `src/components/ErrorNotice.tsx`
- Modify: `src/App.tsx`
- Create: `src/__tests__/app-flow.test.tsx`

- [ ] **Step 1: Write failing interaction tests**
Cover:
- wizard input -> generate -> result visible
- `Try again` visible only after first success
- `Try again` triggers second generation request and updates result

- [ ] **Step 2: Implement components and state wiring in App**
Ensure:
- shared handler for generate/regenerate that checks limit first
- `Try again` passes `{ isRegenerate: true }` to prompt builder
- success path increments usage and persists latest draft
- failure path sets generic 500 message

- [ ] **Step 3: Run UI flow tests**
Run: `npm run test -- src/__tests__/app-flow.test.tsx`
Expected: PASS

- [ ] **Step 4: Commit**
```bash
git add src/App.tsx src/components src/__tests__/app-flow.test.tsx
git commit -m "feat: add guided wizard with regenerate action"
```

### Task 7: Integrate Gemini API Client + Generic Errors

**Files:**
- Create: `src/services/geminiClient.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1: Write failing tests for API failure generic message**
Cover both initial generate and regenerate failure paths.

- [ ] **Step 2: Implement Gemini client wrapper**
Expose:
- `generateLetter(prompt: string): Promise<string>`
- robust parsing of Gemini response text
- throw on non-OK or malformed responses

- [ ] **Step 3: Run targeted tests**
Run: `npm run test -- src/__tests__/app-flow.test.tsx`
Expected: PASS with failure case coverage

- [ ] **Step 4: Commit**
```bash
git add src/services/geminiClient.ts src/App.tsx src/__tests__/app-flow.test.tsx
git commit -m "feat: integrate Gemini generation with generic error handling"
```

### Task 8: Styling and Desktop UX Baseline

**Files:**
- Create: `src/styles.css`
- Modify: `src/components/*.tsx`

- [ ] **Step 1: Add desktop-first layout and focus states**
Include:
- readable desktop layout width/padding
- visible focus styles on all interactive elements
- clear spacing for wizard/result sections

- [ ] **Step 2: Add limit badge and disabled states**
Include:
- `used/3` badge
- disabled styles for both generate and `Try again` when at limit/loading

- [ ] **Step 3: Run build and tests**
Run: `npm run build && npm run test`
Expected: both succeed

- [ ] **Step 4: Commit**
```bash
git add src/styles.css src/components
git commit -m "feat: add desktop UI styling and accessibility focus states"
```

### Task 9: Final Verification and README Notes

**Files:**
- Create: `README.md`

- [ ] **Step 1: Add run/test/setup instructions**
Document:
- setup commands
- frontend-only architecture
- daily cap behavior (`3/day` for generate + regenerate)
- local drafts max 3
- generic error behavior

- [ ] **Step 2: Run final verification**
Run: `npm run build && npm run test`
Expected: all green

- [ ] **Step 3: Commit**
```bash
git add README.md
git commit -m "docs: add usage and verification notes"
```
