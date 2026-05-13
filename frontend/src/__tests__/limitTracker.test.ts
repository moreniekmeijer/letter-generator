import { describe, expect, it } from "vitest";

import { canGenerate, incrementUsage } from "../services/limitTracker";

describe("limitTracker", () => {
  it("blocks same-day generation after three attempts", () => {
    const today = "2026-05-08";

    let state = incrementUsage(undefined, today);
    state = incrementUsage(state, today);
    state = incrementUsage(state, today);

    expect(canGenerate(state, today)).toBe(false);
  });

  it("resets usage when the day changes", () => {
    const firstDay = "2026-05-08";
    const nextDay = "2026-05-09";

    let state = incrementUsage(undefined, firstDay);
    state = incrementUsage(state, firstDay);
    state = incrementUsage(state, firstDay);

    expect(canGenerate(state, firstDay)).toBe(false);
    expect(canGenerate(state, nextDay)).toBe(true);

    const resetState = incrementUsage(state, nextDay);
    expect(resetState).toEqual({ date: nextDay, count: 1 });
  });

  it("uses the same increment logic for regenerate attempts", () => {
    const today = "2026-05-08";

    let state = incrementUsage(undefined, today); // generate
    state = incrementUsage(state, today); // regenerate
    state = incrementUsage(state, today); // regenerate

    expect(state).toEqual({ date: today, count: 3 });
    expect(canGenerate(state, today)).toBe(false);
  });
});
