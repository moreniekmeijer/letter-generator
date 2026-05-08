import type { ChangeEvent } from "react";

import type { LetterInput, TonePreset } from "../types/letter";

type LetterWizardProps = {
  input: LetterInput;
  onChange: (next: LetterInput) => void;
  disabled?: boolean;
};

const splitKeyPoints = (value: string): string[] =>
  value
    .split("\n")
    .map((point) => point.trim())
    .filter((point) => point.length > 0);

export function LetterWizard({ input, onChange, disabled = false }: LetterWizardProps) {
  const updateField = <K extends keyof LetterInput>(field: K, value: LetterInput[K]): void => {
    onChange({
      ...input,
      [field]: value,
    });
  };

  const onKeyPointChange = (event: ChangeEvent<HTMLTextAreaElement>): void => {
    updateField("keyPoints", splitKeyPoints(event.target.value));
  };

  return (
    <fieldset className="wizard" disabled={disabled}>
      <label htmlFor="letter-type">Letter type</label>
      <input
        id="letter-type"
        name="letterType"
        value={input.letterType}
        onChange={(event) => updateField("letterType", event.target.value)}
        placeholder="Example: cover letter, complaint, thank you"
      />

      <label htmlFor="recipient-context">Recipient context</label>
      <textarea
        id="recipient-context"
        name="recipientContext"
        value={input.recipientContext}
        onChange={(event) => updateField("recipientContext", event.target.value)}
        placeholder="Who will receive this letter and what do they already know?"
        rows={3}
      />

      <label htmlFor="purpose">Purpose</label>
      <textarea
        id="purpose"
        name="purpose"
        value={input.purpose}
        onChange={(event) => updateField("purpose", event.target.value)}
        placeholder="What should the letter accomplish?"
        rows={3}
      />

      <label htmlFor="key-points">Key points (one per line)</label>
      <textarea
        id="key-points"
        name="keyPoints"
        value={input.keyPoints.join("\n")}
        onChange={onKeyPointChange}
        placeholder="List facts that must be included"
        rows={4}
      />

      <label htmlFor="tone">Tone</label>
      <select
        id="tone"
        name="tone"
        value={input.tone}
        onChange={(event) => updateField("tone", event.target.value as TonePreset)}
      >
        <option value="formal">Formal</option>
        <option value="friendly">Friendly</option>
        <option value="persuasive">Persuasive</option>
        <option value="neutral">Neutral</option>
      </select>

      <label htmlFor="constraints">Constraints</label>
      <textarea
        id="constraints"
        name="constraints"
        value={input.constraints}
        onChange={(event) => updateField("constraints", event.target.value)}
        placeholder="Optional: length, structure, points to avoid"
        rows={3}
      />
    </fieldset>
  );
}
