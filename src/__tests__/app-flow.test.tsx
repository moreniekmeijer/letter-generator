import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { USAGE_STORAGE_KEY } from "../services/storage";

const buildPromptMock = vi.hoisted(() => vi.fn(() => "mock-prompt"));
const generateLetterMock = vi.hoisted(() => vi.fn<() => Promise<string>>());

vi.mock("../services/promptBuilder", () => ({
  buildPrompt: buildPromptMock,
}));

vi.mock("../services/mistralClient", () => ({
  GENERATION_FAILURE_MESSAGE: "500: Could not generate letter. Try again.",
  generateLetterFromLlm: generateLetterMock,
}));

const fillWizard = (): void => {
  fireEvent.change(screen.getByLabelText("Letter type"), {
    target: { value: "cover letter" },
  });
  fireEvent.change(screen.getByLabelText("Recipient context"), {
    target: { value: "Hiring manager at Northwind" },
  });
  fireEvent.change(screen.getByLabelText("Purpose"), {
    target: { value: "Apply for frontend role" },
  });
  fireEvent.change(screen.getByLabelText("Key points (one per line)"), {
    target: { value: "5 years React\nDesign systems" },
  });
};

const localTodayKey = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

describe("app flow", () => {
  beforeEach(() => {
    window.localStorage.clear();
    buildPromptMock.mockClear();
    generateLetterMock.mockReset();
  });

  it("runs generate flow and stores draft", async () => {
    generateLetterMock.mockResolvedValue("Generated draft one");

    render(<App />);
    fillWizard();

    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Generate letter" }));

    expect(await screen.findAllByText("Generated draft one")).not.toHaveLength(0);
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(buildPromptMock).toHaveBeenCalledWith(expect.any(Object), undefined);

    const storedDrafts = window.localStorage.getItem("letterGeneratorDrafts");
    expect(storedDrafts).toContain("Generated draft one");
  });

  it("allows deleting a saved draft from the drafts panel", async () => {
    generateLetterMock.mockResolvedValue("Generated draft to delete");

    render(<App />);
    fillWizard();

    fireEvent.click(screen.getByRole("button", { name: "Generate letter" }));
    expect(await screen.findAllByText("Generated draft to delete")).not.toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(
      screen.getByText("No drafts yet. Generate a letter to save your first draft."),
    ).toBeInTheDocument();
  });

  it("shows try-again only after success and passes isRegenerate=true", async () => {
    generateLetterMock
      .mockResolvedValueOnce("First generated draft")
      .mockResolvedValueOnce("Second generated draft");

    render(<App />);
    fillWizard();

    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Generate letter" }));
    expect(await screen.findAllByText("First generated draft")).not.toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findAllByText("Second generated draft")).not.toHaveLength(0);
    expect(buildPromptMock).toHaveBeenNthCalledWith(2, expect.any(Object), {
      isRegenerate: true,
    });
  });

  it("shows the generic generation failure message on any generation failure", async () => {
    generateLetterMock.mockRejectedValue(new Error("timeout"));

    render(<App />);
    fillWizard();

    fireEvent.click(screen.getByRole("button", { name: "Generate letter" }));

    expect(
      await screen.findByText("500: Could not generate letter. Try again."),
    ).toBeInTheDocument();
  });

  it("enforces the 3/day limit for generate and try-again attempts", async () => {
    const today = localTodayKey();
    window.localStorage.setItem(
      USAGE_STORAGE_KEY,
      JSON.stringify({
        date: today,
        count: 3,
      }),
    );

    render(<App />);

    const generateButton = screen.getByRole("button", { name: "Generate letter" });
    expect(generateButton).toBeDisabled();
    expect(screen.getByText("Daily limit reached (3/3).")).toBeInTheDocument();
    expect(generateLetterMock).not.toHaveBeenCalled();
  });
});
