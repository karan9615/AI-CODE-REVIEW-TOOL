import React, { useId, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { Button } from "../ui/Button";
import { CodeSnippet } from "./CodeSnippet";
import { CommentText } from "./CommentText";
import { isDone } from "../../utils/reviewDraft";

const SEVERITY = {
  critical: { label: "Critical", className: "bg-danger text-panel" },
  high: { label: "High", className: "border border-danger text-danger" },
  medium: { label: "Medium", className: "border border-control text-muted" },
};

const DONE_TEXT = {
  inline: "Posted on this line",
  general: "Posted as a general comment",
  duplicate: "Already on this merge request",
};

export function FindingCard({ finding, text, selected, result, disabled, onToggle, onEdit }) {
  const [draft, setDraft] = useState(null); // Text being edited, or null
  const editorId = useId();
  const done = isDone(result);
  const severity = SEVERITY[finding.severity];

  const save = () => {
    onEdit(draft.trim());
    setDraft(null);
  };

  return (
    <li
      className={`overflow-hidden rounded-lg border bg-panel ${
        selected && !done ? "border-accent-text ring-1 ring-accent-text" : "border-line"
      }`}
    >
      {finding.confirmed ? (
        <CodeSnippet rows={finding.snippet} />
      ) : (
        <div className="border-b border-line p-4 text-sm">
          <p className="font-semibold text-warn">Line not confirmed</p>
          <p className="mt-1 max-w-prose text-muted">
            The AI quoted code that is not on that line of the diff, so check this one closely. If you post it, it goes on the merge request as a general comment.
          </p>
          {finding.code && (
            <p className="mt-2 overflow-x-auto whitespace-pre font-mono">{finding.code}</p>
          )}
        </div>
      )}

      <div className={`p-4 ${finding.confirmed ? "border-t border-line" : ""}`}>
        <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
          <span className={`rounded px-2 py-0.5 font-semibold ${severity.className}`}>{severity.label}</span>
          {finding.category && <span className="inline-block text-muted first-letter:uppercase">{finding.category.replace(/-/g, " ")}</span>}
        </div>

        {draft === null ? (
          <CommentText>{text}</CommentText>
        ) : (
          <div>
            <label htmlFor={editorId} className="label">
              Edit comment (Markdown)
            </label>
            <textarea
              id={editorId}
              autoFocus
              rows={Math.min(16, Math.max(5, draft.split("\n").length + 1))}
              className="field font-mono text-sm"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={save} disabled={!draft.trim()}>
                Save edit
              </Button>
              <Button size="sm" variant="quiet" onClick={() => setDraft(null)}>
                Discard edit
              </Button>
            </div>
          </div>
        )}

        {result?.result === "failed" && (
          <p role="alert" className="mt-3 text-danger">
            Not posted. GitLab said: {result.error}
          </p>
        )}

        {draft === null && (
          <div className="mt-4 flex min-h-[36px] flex-wrap items-center justify-between gap-2">
            {done ? (
              <p className="flex items-center gap-2 font-semibold text-ok">
                <Check size={18} aria-hidden="true" /> {DONE_TEXT[result.result]}
              </p>
            ) : (
              <>
                <label className="-m-2 flex cursor-pointer items-center gap-2.5 p-2 font-semibold">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-accent"
                    checked={selected}
                    disabled={disabled}
                    onChange={onToggle}
                  />
                  Post this comment
                </label>
                <Button size="sm" variant="quiet" icon={Pencil} disabled={disabled} onClick={() => setDraft(text)}>
                  Edit
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
