# Letter Generator

A small React + TypeScript app that guides users through letter inputs, generates drafts with Mistral, and keeps the latest drafts in local storage.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Configure Mistral in a `.env` file at the project root:

```bash
VITE_MISTRAL_API_KEY=your_mistral_key_here
VITE_MISTRAL_MODEL=mistral-small-latest
# Optional base URL override (for Codestral, etc.)
# VITE_MISTRAL_BASE_URL=https://api.mistral.ai
```

3. Start the app:

```bash
npm run dev
```

## Behavior Notes

- The guided wizard captures letter type, recipient context, purpose, key points, tone, and optional constraints.
- `Generate letter` creates the first draft from the wizard input.
- `Try again` is hidden until the first successful generation, then reuses the same input and requests an alternative draft.
- Generation calls are limited to 3 attempts per day across both `Generate letter` and `Try again`.
- Generated output can be copied with the `Copy` button.
- Drafts are persisted in local storage and displayed in the Drafts panel. The storage service trims to the latest 3 drafts, and drafts can be removed from the list.
- Any generation failure (including missing API key or exhausted quota) surfaces the same user-facing message:
  `500: Could not generate letter. Try again.`

## Scripts

- `npm run dev` - Run local dev server
- `npm run test` - Run tests once with Vitest
- `npm run build` - Type-check and build
