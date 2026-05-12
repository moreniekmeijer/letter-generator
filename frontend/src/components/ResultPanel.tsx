export type CopyStatus = "idle" | "copied" | "failed";

type ResultPanelProps = {
  letter: string;
  isBusy: boolean;
  copyStatus: CopyStatus;
  limitReached: boolean;
  onCopy: () => Promise<void>;
  onRetry: () => void;
};

export function ResultPanel({
  letter,
  isBusy,
  copyStatus,
  limitReached,
  onCopy,
  onRetry,
}: ResultPanelProps) {
  const copyLabel =
    copyStatus === "copied" ? "Copied" : copyStatus === "failed" ? "Copy failed" : "Copy";

  return (
    <div className="result-panel">
      <pre className="letter-output">{letter}</pre>
      <div className="workspace-actions result-toolbar">
        <button type="button" onClick={() => void onCopy()} disabled={isBusy}>
          {copyLabel}
        </button>
        <button type="button" onClick={onRetry} disabled={isBusy || limitReached}>
          {isBusy ? "Trying again..." : "Try again"}
        </button>
      </div>
    </div>
  );
}
