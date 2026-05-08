import type { ReactNode } from "react";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  return (
    <main className="app-shell" data-testid="app-shell">
      <header className="app-header">
        <p className="app-eyebrow">AI writing assistant</p>
        <h1>Letter Generator</h1>
        <p className="app-subtitle">
          Describe your message once, then generate polished drafts with one click.
        </p>
      </header>

      <div className="app-grid">{children}</div>
    </main>
  );
}
