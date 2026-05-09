import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DRAFTS_STORAGE_KEY,
  USAGE_STORAGE_KEY,
  addDraft,
  loadDrafts,
  loadUsage,
  saveDrafts,
  saveUsage,
  type StoredDraft
} from "../services/storage";

const buildDraft = (id: string): StoredDraft => ({
  id,
  createdAt: "2026-05-08T10:00:00.000Z",
  content: `Draft ${id}`,
  input: {
    letterType: "cover-letter",
    recipientContext: "Hiring manager",
    purpose: "Apply for role",
    keyPoints: ["Point A", "Point B"],
    tone: "formal",
    constraints: "Keep it short"
  }
});

describe("storage service", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("addDraft prepends latest draft and trims to 3 items", () => {
    const drafts = [buildDraft("1"), buildDraft("2"), buildDraft("3")];
    const result = addDraft(drafts, buildDraft("4"));

    expect(result).toHaveLength(3);
    expect(result.map((draft) => draft.id)).toEqual(["4", "1", "2"]);
  });

  it("loadDrafts returns fallback when payload is malformed", () => {
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, "{ not-json");

    expect(loadDrafts()).toEqual([]);
  });

  it("loadDrafts returns fallback when localStorage get fails", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });

    expect(loadDrafts()).toEqual([]);
  });

  it("saveDrafts does not throw when localStorage set fails", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });

    expect(() => saveDrafts([buildDraft("1")])).not.toThrow();
  });

  it("loadUsage returns fallback when localStorage is malformed or unavailable", () => {
    window.localStorage.setItem(USAGE_STORAGE_KEY, "[]");
    expect(loadUsage()).toEqual({ date: "", count: 0 });

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });
    expect(loadUsage()).toEqual({ date: "", count: 0 });
  });

  it("saveUsage does not throw when localStorage set fails", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });

    expect(() => saveUsage({ date: "2026-05-08", count: 2 })).not.toThrow();
  });
});
