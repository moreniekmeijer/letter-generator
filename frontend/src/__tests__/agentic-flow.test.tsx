import "@testing-library/jest-dom/vitest";

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App";

const createSessionMock = vi.hoisted(() =>
  vi.fn(async () => ({
    sessionId: "session-1",
    question: "Who should receive this letter?",
    memorySummary: "User wants a letter.",
  })),
);
const submitAnswerMock = vi.hoisted(() =>
  vi.fn(async () => ({
    readyToGenerate: true,
    question: null,
    memorySummary: "User wants a refund letter to support.",
  })),
);
const streamLetterMock = vi.hoisted(() =>
  vi.fn(async (_sessionId: string, _isRetry: boolean, onToken: (value: string) => void) => {
    onToken("Dear Support, ");
    onToken("please help.");
  }),
);
const writeTextMock = vi.hoisted(() => vi.fn<(_: string) => Promise<void>>());

vi.mock("../services/backendClient", () => ({
  createSession: createSessionMock,
  submitAnswer: submitAnswerMock,
  streamLetter: streamLetterMock,
}));

describe("agentic V2 flow", () => {
  beforeEach(() => {
    window.localStorage.clear();
    createSessionMock.mockClear();
    submitAnswerMock.mockClear();
    streamLetterMock.mockClear();
    writeTextMock.mockReset();
    writeTextMock.mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: writeTextMock,
      },
    });
  });

  it("asks a dynamic question and streams the final letter", async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText("What do you want this letter to achieve?"), {
      target: { value: "I need a refund letter" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    expect(await screen.findByText("Who should receive this letter?")).toBeInTheDocument();
    expect(createSessionMock).toHaveBeenCalledWith("I need a refund letter");

    fireEvent.change(screen.getByLabelText("Your answer"), {
      target: { value: "Support team" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("button", { name: "Generate" })).toBeInTheDocument();
    expect(submitAnswerMock).toHaveBeenCalledWith("session-1", "Support team");

    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    expect(await screen.findByText(/Dear Support/)).toBeInTheDocument();
    expect(streamLetterMock).toHaveBeenCalledWith("session-1", false, expect.any(Function));
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("retries by replacing the output and consuming another local attempt", async () => {
    streamLetterMock
      .mockImplementationOnce(async (_sessionId, _isRetry, onToken) => {
        onToken("First draft");
      })
      .mockImplementationOnce(async (_sessionId, _isRetry, onToken) => {
        onToken("Second draft");
      });

    render(<App />);
    fireEvent.change(screen.getByLabelText("What do you want this letter to achieve?"), {
      target: { value: "I need a refund letter" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await screen.findByText("Who should receive this letter?");

    fireEvent.change(screen.getByLabelText("Your answer"), {
      target: { value: "Support team" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.click(await screen.findByRole("button", { name: "Generate" }));

    expect(await screen.findByText("First draft")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Second draft")).toBeInTheDocument();
    expect(screen.queryByText("First draft")).not.toBeInTheDocument();
    expect(streamLetterMock).toHaveBeenLastCalledWith("session-1", true, expect.any(Function));
    expect(screen.getByText("1 attempt remaining today.")).toBeInTheDocument();
  });

  it("keeps the previous letter visible when retry streaming fails", async () => {
    streamLetterMock
      .mockImplementationOnce(async (_sessionId, _isRetry, onToken) => {
        onToken("First draft");
      })
      .mockImplementationOnce(async (_sessionId, _isRetry, onToken) => {
        onToken("Partial retry draft");
        throw new Error("stream failed");
      });

    render(<App />);
    fireEvent.change(screen.getByLabelText("What do you want this letter to achieve?"), {
      target: { value: "I need a refund letter" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await screen.findByText("Who should receive this letter?");

    fireEvent.change(screen.getByLabelText("Your answer"), {
      target: { value: "Support team" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.click(await screen.findByRole("button", { name: "Generate" }));

    expect(await screen.findByText("First draft")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByText("500: Could not generate letter. Try again."),
    ).toBeInTheDocument();
    expect(screen.getByText("First draft")).toBeInTheDocument();
    expect(screen.queryByText("Partial retry draft")).not.toBeInTheDocument();
    expect(streamLetterMock).toHaveBeenLastCalledWith("session-1", true, expect.any(Function));
  });

  it("clears partial output when initial generation streaming fails", async () => {
    streamLetterMock.mockImplementationOnce(async (_sessionId, _isRetry, onToken) => {
      onToken("Partial initial draft");
      throw new Error("stream failed");
    });

    render(<App />);
    fireEvent.change(screen.getByLabelText("What do you want this letter to achieve?"), {
      target: { value: "I need a refund letter" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await screen.findByText("Who should receive this letter?");

    fireEvent.change(screen.getByLabelText("Your answer"), {
      target: { value: "Support team" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.click(await screen.findByRole("button", { name: "Generate" }));

    expect(
      await screen.findByText("500: Could not generate letter. Try again."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Partial initial draft")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy" })).not.toBeInTheDocument();
  });

  it("disables copy while streamed output is still generating", async () => {
    let finishStream: (() => void) | null = null;
    streamLetterMock.mockImplementationOnce(
      async (_sessionId, _isRetry, onToken) =>
        new Promise<void>((resolve) => {
          finishStream = resolve;
          onToken("Partial streaming draft");
        }),
    );

    render(<App />);
    fireEvent.change(screen.getByLabelText("What do you want this letter to achieve?"), {
      target: { value: "I need a refund letter" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await screen.findByText("Who should receive this letter?");

    fireEvent.change(screen.getByLabelText("Your answer"), {
      target: { value: "Support team" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.click(await screen.findByRole("button", { name: "Generate" }));

    expect(await screen.findByText("Partial streaming draft")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Trying again..." })).toBeDisabled();

    expect(finishStream).not.toBeNull();
    await act(async () => {
      finishStream?.();
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Copy" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });

  it("shows clipboard copy success and failure states", async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText("What do you want this letter to achieve?"), {
      target: { value: "I need a refund letter" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await screen.findByText("Who should receive this letter?");

    fireEvent.change(screen.getByLabelText("Your answer"), {
      target: { value: "Support team" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.click(await screen.findByRole("button", { name: "Generate" }));
    expect(await screen.findByText(/Dear Support/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(writeTextMock).toHaveBeenCalledWith("Dear Support, please help.");

    writeTextMock.mockRejectedValueOnce(new Error("clipboard denied"));
    fireEvent.click(screen.getByRole("button", { name: "Copied" }));

    expect(await screen.findByRole("button", { name: "Copy failed" })).toBeInTheDocument();
  });
});
