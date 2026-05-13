const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

export type CreateSessionResponse = {
  sessionId: string;
  question: string;
  memorySummary: string;
};

export type AnswerResponse = {
  readyToGenerate: boolean;
  question: string | null;
  memorySummary: string;
};

export type StreamEvent = {
  type: "token" | "done";
  value?: string;
};

export function parseSseEvents(chunk: string): StreamEvent[] {
  return chunk
    .split("\n\n")
    .flatMap((event) => event.split("\n"))
    .filter((line) => line.startsWith("data: "))
    .map((line) => JSON.parse(line.slice(6)) as StreamEvent);
}

export async function createSession(goal: string): Promise<CreateSessionResponse> {
  const response = await fetch(`${API_BASE_URL}/api/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ goal }),
  });

  if (!response.ok) {
    throw new Error("SESSION_CREATE_FAILED");
  }

  return (await response.json()) as CreateSessionResponse;
}

export async function submitAnswer(
  sessionId: string,
  answer: string,
): Promise<AnswerResponse> {
  const response = await fetch(`${API_BASE_URL}/api/sessions/${sessionId}/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answer }),
  });

  if (!response.ok) {
    throw new Error("ANSWER_SUBMIT_FAILED");
  }

  return (await response.json()) as AnswerResponse;
}

export async function streamLetter(
  sessionId: string,
  isRetry: boolean,
  onToken: (value: string) => void,
): Promise<void> {
  const endpoint = isRetry ? "letter/retry/stream" : "letter/stream";
  const response = await fetch(`${API_BASE_URL}/api/sessions/${sessionId}/${endpoint}`, {
    method: "POST",
  });

  if (!response.ok || !response.body) {
    throw new Error("STREAM_FAILED");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let receivedDone = false;

  const handleEvents = (events: StreamEvent[]) => {
    for (const event of events) {
      if (event.type === "done") {
        receivedDone = true;
      }

      if (event.type === "token" && event.value) {
        onToken(event.value);
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";

    handleEvents(parseSseEvents(chunks.join("\n\n")));
  }

  buffer += decoder.decode();

  if (buffer.trim()) {
    handleEvents(parseSseEvents(buffer));
  }

  if (!receivedDone) {
    throw new Error("STREAM_FAILED");
  }
}
