export const GENERATION_FAILURE_MESSAGE = "500: Could not generate letter. Try again.";

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

const GEMINI_MODEL = "gemini-2.0-flash";

const extractText = (response: GeminiResponse): string | null => {
  const parts = response.candidates?.[0]?.content?.parts;

  if (!parts || parts.length === 0) {
    return null;
  }

  const text = parts
    .map((part) => part.text ?? "")
    .join("\n")
    .trim();

  return text.length > 0 ? text : null;
};

export async function generateLetterFromGemini(prompt: string): Promise<string> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error(GENERATION_FAILURE_MESSAGE);
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
        }),
      },
    );

    if (!response.ok) {
      throw new Error(GENERATION_FAILURE_MESSAGE);
    }

    const payload = (await response.json()) as GeminiResponse;
    const text = extractText(payload);

    if (!text) {
      throw new Error(GENERATION_FAILURE_MESSAGE);
    }

    return text;
  } catch {
    throw new Error(GENERATION_FAILURE_MESSAGE);
  }
}
