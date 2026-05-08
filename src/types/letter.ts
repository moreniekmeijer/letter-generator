export type TonePreset = "formal" | "friendly" | "persuasive" | "neutral";

export type LetterInput = {
  letterType: string;
  recipientContext: string;
  purpose: string;
  keyPoints: string[];
  tone: TonePreset;
  constraints: string;
};
