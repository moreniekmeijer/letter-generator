import type { LetterInput } from "../types/letter";

export const DRAFTS_STORAGE_KEY = "letterGeneratorDrafts";
export const USAGE_STORAGE_KEY = "letterGeneratorUsage";
export const MAX_DRAFTS = 3;

export type StoredDraft = {
  id: string;
  createdAt: string;
  input: LetterInput;
  content: string;
};

export type UsageState = {
  date: string;
  count: number;
};

const DEFAULT_USAGE: UsageState = {
  date: "",
  count: 0
};

export function addDraft(drafts: StoredDraft[], draft: StoredDraft): StoredDraft[] {
  return [draft, ...drafts].slice(0, MAX_DRAFTS);
}

export function loadDrafts(): StoredDraft[] {
  const rawValue = safeGetItem(DRAFTS_STORAGE_KEY);

  if (rawValue === null) {
    return [];
  }

  try {
    const parsed = JSON.parse(rawValue) as unknown;
    return isStoredDraftArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDrafts(drafts: StoredDraft[]): void {
  safeSetItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
}

export function loadUsage(): UsageState {
  const rawValue = safeGetItem(USAGE_STORAGE_KEY);

  if (rawValue === null) {
    return DEFAULT_USAGE;
  }

  try {
    const parsed = JSON.parse(rawValue) as unknown;
    return isUsageState(parsed) ? parsed : DEFAULT_USAGE;
  } catch {
    return DEFAULT_USAGE;
  }
}

export function saveUsage(usage: UsageState): void {
  safeSetItem(USAGE_STORAGE_KEY, JSON.stringify(usage));
}

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // no-op on unavailable storage
  }
}

function isStoredDraftArray(value: unknown): value is StoredDraft[] {
  return Array.isArray(value) && value.every(isStoredDraft);
}

function isStoredDraft(value: unknown): value is StoredDraft {
  if (value === null || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<StoredDraft>;

  return (
    typeof candidate.id === "string" &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.content === "string" &&
    isLetterInput(candidate.input)
  );
}

function isLetterInput(value: unknown): value is LetterInput {
  if (value === null || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<LetterInput>;

  return (
    typeof candidate.letterType === "string" &&
    typeof candidate.recipientContext === "string" &&
    typeof candidate.purpose === "string" &&
    Array.isArray(candidate.keyPoints) &&
    candidate.keyPoints.every((item) => typeof item === "string") &&
    (candidate.tone === "formal" ||
      candidate.tone === "friendly" ||
      candidate.tone === "persuasive" ||
      candidate.tone === "neutral") &&
    typeof candidate.constraints === "string"
  );
}

function isUsageState(value: unknown): value is UsageState {
  if (value === null || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<UsageState>;
  return typeof candidate.date === "string" && typeof candidate.count === "number";
}
