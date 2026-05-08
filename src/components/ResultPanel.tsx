import { useState } from "react";

type ResultPanelProps = {
  letter: string | null;
};

export function ResultPanel({ letter }: ResultPanelProps) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied">("idle");

  const handleCopy = async (): Promise<void> => {
    if (!letter) {
      return;
    }

    if (!navigator.clipboard?.writeText) {
      return;
    }

    try {
      await navigator.clipboard.writeText(letter);
      setCopyStatus("copied");
      window.setTimeout(() => setCopyStatus("idle"), 1500);
    } catch {
      setCopyStatus("idle");
    }
  };

  if (!letter) {
    return (
      <div className="result-panel result-panel--empty">
        <p>Generated letter will appear here.</p>
      </div>
    );
  }

  return (
    <div className="result-panel">
      <div className="result-toolbar">
        <button type="button" onClick={handleCopy}>
          {copyStatus === "copied" ? "Copied" : "Copy"}
        </button>
      </div>
      <pre>{letter}</pre>
    </div>
  );
}
