type ResultPanelProps = {
  letter: string;
  isBusy: boolean;
  limitReached: boolean;
  onCopy: () => void;
  onRetry: () => void;
};

export function ResultPanel({ letter, isBusy, limitReached, onCopy, onRetry }: ResultPanelProps) {
  return (
    <div className="result-panel">
      <pre className="letter-output">{letter}</pre>
      <div className="workspace-actions result-toolbar">
        <button type="button" onClick={onCopy}>
          Copy
        </button>
        <button type="button" onClick={onRetry} disabled={isBusy || limitReached}>
          {isBusy ? "Trying again..." : "Try again"}
        </button>
      </div>
    </div>
  );
}
