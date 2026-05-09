import type { LetterInput } from "../types/letter";

const SYSTEM_PROMPT = [
  "You are a skilled letter-writer.",
  "Write one complete letter using only the user-provided details.",
  "Do not invent facts or add placeholders for missing data.",
  "Keep the tone aligned with the requested style.",
  "Return only the final letter text.",
].join("\n");

const DEFAULT_LETTER_TYPE_TEMPLATE =
  "Write a clear, well-structured general-purpose letter for the stated purpose.";

const LETTER_TYPE_TEMPLATES: Record<string, string> = {
  "cover letter":
    "Write a professional cover letter that highlights fit for the role and relevant strengths.",
  complaint:
    "Write a firm but respectful complaint letter that describes the issue and requests resolution.",
  "thank you":
    "Write a concise thank-you letter that clearly expresses appreciation and impact.",
};

const REGENERATE_INSTRUCTION =
  "Regenerate instruction: produce an alternative draft with different wording and structure while preserving the same intent and facts.";

const normalizeLetterType = (letterType: string): string =>
  letterType.trim().toLowerCase();

const getLetterTypeTemplate = (letterType: string): string =>
  LETTER_TYPE_TEMPLATES[normalizeLetterType(letterType)] ??
  DEFAULT_LETTER_TYPE_TEMPLATE;

const formatKeyPoints = (keyPoints: string[]): string => {
  if (keyPoints.length === 0) {
    return "- None provided";
  }

  return keyPoints.map((point) => `- ${point}`).join("\n");
};

export const buildPrompt = (
  input: LetterInput,
  options?: { isRegenerate?: boolean },
): string => {
  const letterTypeTemplate = getLetterTypeTemplate(input.letterType);

  const sections = [
    `System prompt:\n${SYSTEM_PROMPT}`,
    `Letter type template:\n${letterTypeTemplate}`,
    "User payload:",
    `Letter type: ${input.letterType}`,
    `Recipient context: ${input.recipientContext}`,
    `Purpose: ${input.purpose}`,
    `Tone: ${input.tone}`,
    `Constraints: ${input.constraints}`,
    `Key points:\n${formatKeyPoints(input.keyPoints)}`,
  ];

  if (options?.isRegenerate) {
    sections.push(REGENERATE_INSTRUCTION);
  }

  return sections.join("\n\n");
};
