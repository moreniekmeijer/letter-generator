import { GeneratePanel } from "./GeneratePanel";
import { ResultPanel, type CopyStatus } from "./ResultPanel";

type AgenticWorkspaceProps = {
  goal: string;
  question: string | null;
  answer: string;
  readyToGenerate: boolean;
  letter: string;
  isBusy: boolean;
  copyStatus: CopyStatus;
  limitReached: boolean;
  remainingAttempts: number;
  onGoalChange: (value: string) => void;
  onAnswerChange: (value: string) => void;
  onStart: () => void;
  onSubmitAnswer: () => void;
  onGenerate: () => void;
  onRetry: () => void;
  onCopy: () => Promise<void>;
};

export function AgenticWorkspace({
  goal,
  question,
  answer,
  readyToGenerate,
  letter,
  isBusy,
  copyStatus,
  limitReached,
  remainingAttempts,
  onGoalChange,
  onAnswerChange,
  onStart,
  onSubmitAnswer,
  onGenerate,
  onRetry,
  onCopy,
}: AgenticWorkspaceProps) {
  if (letter) {
    return (
      <section className="workspace" aria-labelledby="workspace-title">
        <div className="workspace-intro">
          <p className="app-eyebrow">AI writing assistant</p>
          <h1 id="workspace-title">Your letter is taking shape</h1>
        </div>
        <ResultPanel
          letter={letter}
          isBusy={isBusy}
          copyStatus={copyStatus}
          limitReached={limitReached}
          onCopy={onCopy}
          onRetry={onRetry}
        />
        <AttemptsNote limitReached={limitReached} remainingAttempts={remainingAttempts} />
      </section>
    );
  }

  if (readyToGenerate) {
    return (
      <section className="workspace" aria-labelledby="workspace-title">
        <div className="workspace-intro">
          <p className="app-eyebrow">AI writing assistant</p>
          <h1 id="workspace-title">Ready to draft</h1>
        </div>
        <p className="agent-question">I have enough context to write the letter.</p>
        <GeneratePanel
          isGenerating={isBusy}
          limitReached={limitReached}
          remainingAttempts={remainingAttempts}
          onGenerate={onGenerate}
        />
      </section>
    );
  }

  if (question) {
    return (
      <section className="workspace" aria-labelledby="workspace-title">
        <div className="workspace-intro">
          <p className="app-eyebrow">AI writing assistant</p>
          <h1 id="workspace-title">A quick question</h1>
        </div>
        <p className="agent-question">{question}</p>
        <label htmlFor="answer">Your answer</label>
        <textarea
          id="answer"
          value={answer}
          rows={5}
          onChange={(event) => onAnswerChange(event.target.value)}
        />
        <div className="workspace-actions">
          <button type="button" onClick={onSubmitAnswer} disabled={isBusy || !answer.trim()}>
            {isBusy ? "Sending..." : "Send"}
          </button>
        </div>
        <AttemptsNote limitReached={limitReached} remainingAttempts={remainingAttempts} />
      </section>
    );
  }

  return (
    <section className="workspace" aria-labelledby="workspace-title">
      <div className="workspace-intro">
        <p className="app-eyebrow">AI writing assistant</p>
        <h1 id="workspace-title">What should this letter do?</h1>
        <p className="app-subtitle">
          Start with the outcome you want. The agent will ask for only the context it needs.
        </p>
      </div>
      <label htmlFor="goal">What do you want this letter to achieve?</label>
      <textarea
        id="goal"
        value={goal}
        rows={6}
        placeholder="Example: Ask customer support for a refund after a delayed delivery."
        onChange={(event) => onGoalChange(event.target.value)}
      />
      <div className="workspace-actions">
        <button type="button" onClick={onStart} disabled={isBusy || !goal.trim()}>
          {isBusy ? "Starting..." : "Start"}
        </button>
      </div>
      <AttemptsNote limitReached={limitReached} remainingAttempts={remainingAttempts} />
    </section>
  );
}

type AttemptsNoteProps = {
  limitReached: boolean;
  remainingAttempts: number;
};

function AttemptsNote({ limitReached, remainingAttempts }: AttemptsNoteProps) {
  const label = remainingAttempts === 1 ? "attempt" : "attempts";

  return (
    <p className="attempts-note" aria-live="polite">
      {limitReached ? "Daily limit reached (3/3)." : `${remainingAttempts} ${label} remaining today.`}
    </p>
  );
}
