type GeneratePanelProps = {
  isGenerating: boolean;
  limitReached: boolean;
  remainingAttempts: number;
  onGenerate: () => void;
};

export function GeneratePanel({
  isGenerating,
  limitReached,
  remainingAttempts,
  onGenerate,
}: GeneratePanelProps) {
  const isDisabled = isGenerating || limitReached;
  const label = remainingAttempts === 1 ? "attempt" : "attempts";

  return (
    <div className="generate-panel">
      <div className="workspace-actions">
        <button type="button" onClick={onGenerate} disabled={isDisabled}>
          {isGenerating ? "Generating..." : "Generate"}
        </button>
      </div>

      <p className="attempts-note" aria-live="polite">
        {limitReached ? "Daily limit reached (3/3)." : `${remainingAttempts} ${label} remaining today.`}
      </p>
    </div>
  );
}
