import type { StoredDraft } from "../services/storage";

type DraftsPanelProps = {
  drafts: StoredDraft[];
  onSelectDraft: (draft: StoredDraft) => void;
  onDeleteDraft: (draftId: string) => void;
};

const formatDate = (isoString: string): string => {
  const parsed = new Date(isoString);

  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }

  return parsed.toLocaleString();
};

export function DraftsPanel({ drafts, onSelectDraft, onDeleteDraft }: DraftsPanelProps) {
  if (drafts.length === 0) {
    return <p className="drafts-empty">No drafts yet. Generate a letter to save your first draft.</p>;
  }

  return (
    <ul className="draft-list">
      {drafts.map((draft) => (
        <li key={draft.id} className="draft-item">
          <div>
            <p className="draft-meta">{formatDate(draft.createdAt)}</p>
            <p className="draft-preview">{draft.content.slice(0, 140)}</p>
          </div>
          <div className="draft-actions">
            <button type="button" onClick={() => onSelectDraft(draft)}>
              Load draft
            </button>
            <button type="button" onClick={() => onDeleteDraft(draft.id)}>
              Delete
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
