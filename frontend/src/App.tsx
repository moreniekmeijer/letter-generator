import { useMemo, useState } from "react";

import { AgenticWorkspace } from "./components/AgenticWorkspace";
import { ErrorNotice } from "./components/ErrorNotice";
import type { CopyStatus } from "./components/ResultPanel";
import { createSession, streamLetter, submitAnswer } from "./services/backendClient";
import { DAILY_GENERATION_LIMIT, canGenerate, incrementUsage } from "./services/limitTracker";
import { loadUsage, saveUsage } from "./services/storage";
import "./styles.css";

const ERROR_MESSAGE = "500: Could not generate letter. Try again.";

const todayKey = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

function App() {
  const [goal, setGoal] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [question, setQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [readyToGenerate, setReadyToGenerate] = useState(false);
  const [letter, setLetter] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [usage, setUsage] = useState(() => loadUsage());

  const today = todayKey();
  const limitReached = !canGenerate(usage, today);
  const remainingAttempts = useMemo(() => {
    if (usage.date !== today) {
      return DAILY_GENERATION_LIMIT;
    }

    return Math.max(0, DAILY_GENERATION_LIMIT - usage.count);
  }, [today, usage.count, usage.date]);

  const consumeAttempt = (): boolean => {
    const currentDay = todayKey();

    if (!canGenerate(usage, currentDay)) {
      return false;
    }

    const nextUsage = incrementUsage(usage, currentDay);
    setUsage(nextUsage);
    saveUsage(nextUsage);

    return true;
  };

  const handleStart = async (): Promise<void> => {
    if (!goal.trim() || isBusy) {
      return;
    }

    setIsBusy(true);
    setErrorMessage(null);
    setCopyStatus("idle");
    setLetter("");
    setReadyToGenerate(false);

    try {
      const created = await createSession(goal);
      setSessionId(created.sessionId);
      setQuestion(created.question);
      setAnswer("");
    } catch {
      setErrorMessage(ERROR_MESSAGE);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmitAnswer = async (): Promise<void> => {
    if (!sessionId || !answer.trim() || isBusy) {
      return;
    }

    setIsBusy(true);
    setErrorMessage(null);
    setCopyStatus("idle");

    try {
      const result = await submitAnswer(sessionId, answer);
      setAnswer("");
      setQuestion(result.question);
      setReadyToGenerate(result.readyToGenerate);
    } catch {
      setErrorMessage(ERROR_MESSAGE);
    } finally {
      setIsBusy(false);
    }
  };

  const handleGenerate = async (isRetry: boolean): Promise<void> => {
    if (!sessionId || isBusy || !consumeAttempt()) {
      return;
    }

    const previousLetter = letter;

    setIsBusy(true);
    setErrorMessage(null);
    setCopyStatus("idle");
    setLetter("");

    try {
      await streamLetter(sessionId, isRetry, (token) => {
        setLetter((currentLetter) => currentLetter + token);
      });
    } catch {
      if (isRetry) {
        setLetter(previousLetter);
      } else {
        setLetter("");
      }

      setErrorMessage(ERROR_MESSAGE);
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopy = async (): Promise<void> => {
    if (!letter || !navigator.clipboard?.writeText) {
      setCopyStatus("failed");
      return;
    }

    try {
      await navigator.clipboard.writeText(letter);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  };

  return (
    <main className="app-shell">
      <AgenticWorkspace
        goal={goal}
        question={question}
        answer={answer}
        readyToGenerate={readyToGenerate}
        letter={letter}
        isBusy={isBusy}
        copyStatus={copyStatus}
        limitReached={limitReached}
        remainingAttempts={remainingAttempts}
        onGoalChange={setGoal}
        onAnswerChange={setAnswer}
        onStart={handleStart}
        onSubmitAnswer={handleSubmitAnswer}
        onGenerate={() => void handleGenerate(false)}
        onRetry={() => void handleGenerate(true)}
        onCopy={handleCopy}
      />
      {errorMessage ? <ErrorNotice message={errorMessage} /> : null}
    </main>
  );
}

export default App;
