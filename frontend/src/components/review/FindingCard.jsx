import React, { useId, useMemo, useState } from "react";
import { CheckCircle2, PenLine, TriangleAlert } from "lucide-react";
import { Button } from "../ui/Button";
import { CodeSnippet } from "./CodeSnippet";
import { CommentText, Inline, parseComment } from "./CommentText";
import { SeverityBadge } from "./Severity";
import { isDone } from "../../utils/reviewDraft";

const DONE_TEXT = {
  inline: "Posted on this line",
  general: "Posted as a general comment",
  duplicate: "Already on this merge request",
};

export function FindingCard({ finding, text, selected, result, disabled, onToggle, onEdit }) {
  const [draft, setDraft] = useState(null); // Text being edited, or null
  const editorId = useId();
  const done = isDone(result);
  const { headline, parts } = useMemo(() => parseComment(text), [text]);

  const save = () => {
    onEdit(draft.trim());
    setDraft(null);
  };

  return (
    <li
      className={`card overflow-hidden transition-colors ${selected && !done ? "!border-accent ring-1 ring-accent" : ""}`}
    >
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
          <SeverityBadge severity={finding.severity} />
          {finding.category && (
            <span className="inline-block text-muted first-letter:uppercase">
              {finding.category.replace(/-/g, " ")}
            </span>
          )}
          {!finding.confirmed && (
            <span className="flex items-center gap-1.5 font-medium text-warn">
              <TriangleAlert size={14} aria-hidden="true" /> Line not confirmed
            </span>
          )}
        </div>

        {draft === null && headline && (
          <h3 className="max-w-prose break-words text-[15px] font-semibold leading-6">
            <Inline text={headline} />
          </h3>
        )}

        {finding.confirmed ? (
          <CodeSnippet rows={finding.snippet} />
        ) : (
          <div className="rounded-lg bg-warn-soft p-3.5 leading-6">
            <p className="max-w-prose">
              The AI quoted code that is not on that line of the diff, so check this one closely. If you post it, it
              goes on the merge request as a general comment.
            </p>
            {finding.code && (
              <p className="mt-2 overflow-x-auto whitespace-pre font-mono text-[13px]">{finding.code}</p>
            )}
          </div>
        )}

        {draft === null ? (
          parts.map((part, i) => (
            <div key={i}>
              {part.label && <p className="mb-1 text-[13px] font-medium text-muted">{part.label}</p>}
              <CommentText>{part.text}</CommentText>
            </div>
          ))
        ) : (
          <div>
            <label htmlFor={editorId} className="label">
              Edit comment (Markdown)
            </label>
            <textarea
              id={editorId}
              autoFocus
              rows={Math.min(16, Math.max(5, draft.split("\n").length + 1))}
              className="field font-mono text-[13px] leading-5"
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
          <p role="alert" className="rounded-lg bg-danger-soft px-3.5 py-2.5">
            Not posted. GitLab said: {result.error}
          </p>
        )}
      </div>

      {draft === null && (
        <div
          className={`flex min-h-[52px] flex-wrap items-center justify-between gap-2 border-t px-4 sm:px-5 ${selected && !done ? "border-accent/30 bg-accent-soft" : "border-line bg-sunken/50"}`}
        >
          {done ? (
            <p className="flex items-center gap-2 font-medium text-ok">
              <CheckCircle2 size={18} aria-hidden="true" /> {DONE_TEXT[result.result]}
            </p>
          ) : (
            <>
              <label className="-ml-1 flex cursor-pointer items-center gap-2.5 py-2 pl-1 pr-3 font-medium">
                <input type="checkbox" className="check" checked={selected} disabled={disabled} onChange={onToggle} />
                Post this comment
              </label>
              <Button size="sm" variant="quiet" icon={PenLine} disabled={disabled} onClick={() => setDraft(text)}>
                Edit
              </Button>
            </>
          )}
        </div>
      )}
    </li>
  );
}
