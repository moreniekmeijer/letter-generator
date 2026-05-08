import { useMemo, useState } from "react";

import { AppShell } from "./components/AppShell";
import { DraftsPanel } from "./components/DraftsPanel";
import { ErrorNotice } from "./components/ErrorNotice";
import { GeneratePanel } from "./components/GeneratePanel";
import { LetterWizard } from "./components/LetterWizard";
import { ResultPanel } from "./components/ResultPanel";
import {
  DAILY_GENERATION_LIMIT,
  canGenerate,
  incrementUsage,
  type UsageState as LimitUsageState,
} from "./services/limitTracker";
import { GENERATION_FAILURE_MESSAGE, generateLetterFromGemini } from "./services/geminiClient";
import { buildPrompt } from "./services/promptBuilder";
import {
  addDraft,
  loadDrafts,
  loadUsage,
  saveDrafts,
  saveUsage,
  type StoredDraft,
  type UsageState as StoredUsageState,
} from "./services/storage";
import type { LetterInput } from "./types/letter";
import "./styles.css";

const INITIAL_INPUT: LetterInput = {
  letterType: "",
  recipientContext: "",
  purpose: "",
  keyPoints: [],
  tone: "neutral",
  constraints: "",
};

const todayKey = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const toLimitUsage = (usage: StoredUsageState): LimitUsageState => ({
  date: usage.date,
  count: usage.count,
});

const createDraftId = (): string => {
  const randomId = globalThis.crypto?.randomUUID?.();
  return randomId ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

function App() {
  const [input, setInput] = useState<LetterInput>(INITIAL_INPUT);
  const [generatedLetter, setGeneratedLetter] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [hasSuccessfulResult, setHasSuccessfulResult] = useState(false);
  const [drafts, setDrafts] = useState<StoredDraft[]>(() => loadDrafts());
  const [usage, setUsage] = useState<StoredUsageState>(() => loadUsage());

  const today = todayKey();
  const remainingAttempts = useMemo(() => {
    if (usage.date !== today) {
      return DAILY_GENERATION_LIMIT;
    }

    return Math.max(0, DAILY_GENERATION_LIMIT - usage.count);
  }, [today, usage.count, usage.date]);
  const limitReached = !canGenerate(toLimitUsage(usage), today);

  const handleLoadDraft = (draft: StoredDraft): void => {
    setInput(draft.input);
    setGeneratedLetter(draft.content);
    setHasSuccessfulResult(true);
    setErrorMessage(null);
  };

  const handleDeleteDraft = (draftId: string): void => {
    const nextDrafts = drafts.filter((draft) => draft.id !== draftId);
    setDrafts(nextDrafts);
    saveDrafts(nextDrafts);
  };

  const runGeneration = async (isRegenerate: boolean): Promise<void> => {
    const currentDay = todayKey();

    if (!canGenerate(toLimitUsage(usage), currentDay) || isGenerating) {
      return;
    }

    const nextUsage = incrementUsage(toLimitUsage(usage), currentDay);
    setUsage(nextUsage);
    saveUsage(nextUsage);

    setIsGenerating(true);
    setErrorMessage(null);

    try {
      const prompt = buildPrompt(input, isRegenerate ? { isRegenerate: true } : undefined);
      const content = await generateLetterFromGemini(prompt);

      const nextDraft = {
        id: createDraftId(),
        createdAt: new Date().toISOString(),
        input,
        content,
      } satisfies StoredDraft;

      const nextDrafts = addDraft(drafts, nextDraft);
      setDrafts(nextDrafts);
      saveDrafts(nextDrafts);

      setGeneratedLetter(content);
      setHasSuccessfulResult(true);
    } catch {
      setErrorMessage(GENERATION_FAILURE_MESSAGE);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <AppShell>
      <section className="app-section">
        <h2>Letter Inputs</h2>
        <LetterWizard input={input} onChange={setInput} disabled={isGenerating} />
      </section>

      <section className="app-section">
        <h2>Generate</h2>
        <GeneratePanel
          canTryAgain={hasSuccessfulResult}
          isGenerating={isGenerating}
          limitReached={limitReached}
          remainingAttempts={remainingAttempts}
          onGenerate={() => runGeneration(false)}
          onTryAgain={() => runGeneration(true)}
        />
        {errorMessage ? <ErrorNotice message={errorMessage} /> : null}
      </section>

      <section className="app-section app-section--wide">
        <h2>Result</h2>
        <ResultPanel letter={generatedLetter} />
      </section>

      <section className="app-section app-section--wide">
        <h2>Drafts</h2>
        <DraftsPanel
          drafts={drafts}
          onSelectDraft={handleLoadDraft}
          onDeleteDraft={handleDeleteDraft}
        />
      </section>
    </AppShell>
  );
}

export default App;
