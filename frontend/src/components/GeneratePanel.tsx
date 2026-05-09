type GeneratePanelProps = {
  canTryAgain: boolean;
  isGenerating: boolean;
  limitReached: boolean;
  remainingAttempts: number;
  onGenerate: () => void;
  onTryAgain: () => void;
};

export function GeneratePanel({
  canTryAgain,
  isGenerating,
  limitReached,
  remainingAttempts,
  onGenerate,
  onTryAgain,
}: GeneratePanelProps) {
  const isDisabled = isGenerating || limitReached;

  return (
    <div className="generate-panel">
      <div className="button-row">
        <button type="button" onClick={onGenerate} disabled={isDisabled}>
          {isGenerating ? "Generating..." : "Generate letter"}
        </button>
        {canTryAgain ? (
          <button type="button" onClick={onTryAgain} disabled={isDisabled}>
            Try again
          </button>
        ) : null}
      </div>

      <p className="attempts-note" aria-live="polite">
        {limitReached
          ? "Daily limit reached (3/3)."
          : `Attempts remaining today: ${remainingAttempts}`}
      </p>
    </div>
  );
}
