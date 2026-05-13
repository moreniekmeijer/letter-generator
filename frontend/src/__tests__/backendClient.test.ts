import { afterEach, describe, expect, it, vi } from "vitest";

import { parseSseEvents, streamLetter } from "../services/backendClient";

function streamResponse(body: string): Response {
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(body));
        controller.close();
      },
    }),
    { status: 200 },
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("parseSseEvents", () => {
  it("parses token events", () => {
    const events = parseSseEvents('data: {"type":"token","value":"Hello "}\n\n');

    expect(events).toEqual([{ type: "token", value: "Hello " }]);
  });
});

describe("streamLetter", () => {
  it("rejects when a stream closes before the done event", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      streamResponse('data: {"type":"token","value":"Partial draft"}\n\n'),
    );

    const onToken = vi.fn();

    await expect(streamLetter("session-1", false, onToken)).rejects.toThrow("STREAM_FAILED");
    expect(onToken).toHaveBeenCalledWith("Partial draft");
  });

  it("resolves when a stream ends with the done event", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      streamResponse(
        'data: {"type":"token","value":"Complete draft"}\n\ndata: {"type":"done"}\n\n',
      ),
    );

    const onToken = vi.fn();

    await expect(streamLetter("session-1", false, onToken)).resolves.toBeUndefined();
    expect(onToken).toHaveBeenCalledWith("Complete draft");
  });
});
