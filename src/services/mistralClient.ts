export const GENERATION_FAILURE_MESSAGE = "500: Could not generate letter. Try again.";

type MistralChatResponse = {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
};

const DEFAULT_MISTRAL_MODEL = "mistral-small-latest";
const DEFAULT_MISTRAL_BASE_URL = "https://api.mistral.ai";

const normalizeApiKey = (value: string | undefined): string => {
  if (!value) {
    return "";
  }

  let key = value.trim();

  if (
    (key.startsWith("\"") && key.endsWith("\"")) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }

  if (key.toLowerCase().startsWith("bearer ")) {
    key = key.slice(7).trim();
  }

  return key;
};

const extractText = (response: MistralChatResponse): string | null => {
  const rawContent = response.choices?.[0]?.message?.content;

  if (!rawContent) {
    return null;
  }

  if (typeof rawContent === "string") {
    const cleaned = rawContent.trim();
    return cleaned.length > 0 ? cleaned : null;
  }

  const text = rawContent
    .map((part) => part.text ?? "")
    .join("\n")
    .trim();

  return text.length > 0 ? text : null;
};

export async function generateLetterFromLlm(prompt: string): Promise<string> {
  const apiKey = normalizeApiKey(import.meta.env.VITE_MISTRAL_API_KEY);
  const model = import.meta.env.VITE_MISTRAL_MODEL?.trim() || DEFAULT_MISTRAL_MODEL;
  const baseUrl = (import.meta.env.VITE_MISTRAL_BASE_URL?.trim() || DEFAULT_MISTRAL_BASE_URL).replace(
    /\/+$/,
    "",
  );

  if (!apiKey) {
    throw new Error(GENERATION_FAILURE_MESSAGE);
  }

  try {
    const response = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Mistral generation failed: ${response.status} ${response.statusText} ${errorBody}`);
    }

    const payload = (await response.json()) as MistralChatResponse;
    const text = extractText(payload);

    if (!text) {
      throw new Error("Mistral generation failed: empty response text");
    }

    return text;
  } catch (error) {
    if (import.meta.env.DEV) {
      console.error("Mistral generation failed", error);
    }
    throw new Error(GENERATION_FAILURE_MESSAGE);
  }
}
