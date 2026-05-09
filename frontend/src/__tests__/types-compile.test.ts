import { describe, expectTypeOf, it } from "vitest";

import type { LetterInput, TonePreset } from "../types/letter";

describe("LetterInput type shape", () => {
  it("includes all required letter fields", () => {
    expectTypeOf<LetterInput>().toEqualTypeOf<{
      letterType: string;
      recipientContext: string;
      purpose: string;
      keyPoints: string[];
      tone: TonePreset;
      constraints: string;
    }>();
  });
});
