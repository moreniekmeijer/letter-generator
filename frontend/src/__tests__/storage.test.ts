import { afterEach, describe, expect, it, vi } from "vitest";

import { USAGE_STORAGE_KEY, loadUsage, saveUsage } from "../services/storage";

describe("storage service", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("loadUsage returns the default when localStorage is missing", () => {
    expect(loadUsage()).toEqual({ date: "", count: 0 });
  });

  it("loadUsage returns the default when localStorage is malformed", () => {
    window.localStorage.setItem(USAGE_STORAGE_KEY, "{ not-json");
    expect(loadUsage()).toEqual({ date: "", count: 0 });

    window.localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify({ date: "2026-05-08" }));
    expect(loadUsage()).toEqual({ date: "", count: 0 });
  });

  it("loadUsage returns the default when localStorage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });

    expect(loadUsage()).toEqual({ date: "", count: 0 });
  });

  it("saveUsage writes JSON to localStorage", () => {
    saveUsage({ date: "2026-05-08", count: 2 });

    expect(window.localStorage.getItem(USAGE_STORAGE_KEY)).toBe(
      JSON.stringify({ date: "2026-05-08", count: 2 }),
    );
  });

  it("saveUsage does not throw when localStorage set fails", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });

    expect(() => saveUsage({ date: "2026-05-08", count: 2 })).not.toThrow();
  });
});
