export const USAGE_STORAGE_KEY = "letterGeneratorUsage";

export type UsageState = {
  date: string;
  count: number;
};

const DEFAULT_USAGE: UsageState = {
  date: "",
  count: 0,
};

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
    // Storage can be unavailable in private browsing or locked-down environments.
  }
}

function isUsageState(value: unknown): value is UsageState {
  if (value === null || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<UsageState>;
  return typeof candidate.date === "string" && typeof candidate.count === "number";
}
