export const DAILY_GENERATION_LIMIT = 3;

export type UsageState = {
  date: string;
  count: number;
};

export function canGenerate(state: UsageState | null | undefined, today: string): boolean {
  if (!state) {
    return true;
  }

  if (state.date !== today) {
    return true;
  }

  return state.count < DAILY_GENERATION_LIMIT;
}

export function incrementUsage(state: UsageState | null | undefined, today: string): UsageState {
  if (!state || state.date !== today) {
    return { date: today, count: 1 };
  }

  return { date: today, count: state.count + 1 };
}
