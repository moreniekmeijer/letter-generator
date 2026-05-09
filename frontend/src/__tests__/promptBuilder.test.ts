import { describe, expect, it } from "vitest";

import { buildPrompt } from "../services/promptBuilder";
import type { LetterInput } from "../types/letter";

const baseInput: LetterInput = {
  letterType: "cover letter",
  recipientContext: "Hiring manager at Northwind Labs",
  purpose: "Apply for the frontend engineer role",
  keyPoints: ["5 years of React experience", "Built design systems"],
  tone: "formal",
  constraints: "Keep it under 250 words",
};

describe("buildPrompt", () => {
  it("includes the base system prompt", () => {
    const prompt = buildPrompt(baseInput);

    expect(prompt).toContain("System prompt:");
    expect(prompt).toContain("You are a skilled letter-writer.");
  });

  it("applies the letter-type template with safe default fallback", () => {
    const knownTypePrompt = buildPrompt(baseInput);
    const unknownTypePrompt = buildPrompt({
      ...baseInput,
      letterType: "custom type that does not exist",
    });

    expect(knownTypePrompt).toContain(
      "Write a professional cover letter that highlights fit for the role and relevant strengths.",
    );
    expect(unknownTypePrompt).toContain(
      "Write a clear, well-structured general-purpose letter for the stated purpose.",
    );
  });

  it("injects wizard payload values into the prompt", () => {
    const prompt = buildPrompt(baseInput);

    expect(prompt).toContain("Letter type: cover letter");
    expect(prompt).toContain(
      "Recipient context: Hiring manager at Northwind Labs",
    );
    expect(prompt).toContain("Purpose: Apply for the frontend engineer role");
    expect(prompt).toContain("Tone: formal");
    expect(prompt).toContain("Constraints: Keep it under 250 words");
    expect(prompt).toContain("- 5 years of React experience");
    expect(prompt).toContain("- Built design systems");
  });

  it("adds regenerate instruction only when isRegenerate is true", () => {
    const standardPrompt = buildPrompt(baseInput);
    const regeneratePrompt = buildPrompt(baseInput, { isRegenerate: true });

    expect(standardPrompt).not.toContain("Regenerate instruction:");
    expect(regeneratePrompt).toContain("Regenerate instruction:");
    expect(regeneratePrompt).toContain(
      "produce an alternative draft with different wording and structure",
    );
  });
});
