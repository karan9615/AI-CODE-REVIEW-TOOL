import React, { useEffect, useId, useMemo, useRef } from "react";
import { CheckCircle2, PenLine, TriangleAlert } from "lucide-react";
import { Button } from "../ui/Button";
import { CodeSnippet } from "./CodeSnippet";
import { CommentText, Inline, parseComment } from "./CommentText";
import { SeverityBadge } from "./Severity";
import { SuggestedFix } from "./SuggestedFix";
import { isDismissed, isDone } from "../../utils/review";

const DONE_TEXT = {
  inline: "Posted on this line",
  general: "Posted as a general comment",
  duplicate: "Already on this merge request",
};

const DISMISSED_TEXT = {
  wrong: "Marked as wrong",
  minor: "Marked as not important",
};

const lineRange = ({ original, startLine }) => {
  const count = original.split("\n").length;
  return count === 1 ? `line ${startLine}` : `lines ${startLine} to ${startLine + count - 1}`;
};

/**
 * `draft` is the text in the open editor, or null when it is closed. `fixCode`
 * is the code of the one-click fix, and `fixDraft` the same in the open editor.
 */
export function FindingCard({
  finding,
  text,
  draft,
  setDraft,
  fixCode,
  fixDraft,
  setFixDraft,
  fixIncluded,
  onToggleFix,
  selected,
  result,
  disabled,
  onToggle,
  onDismiss,
  onRestore,
  onEdit,
}) {
  const editorId = useId();
  const done = isDone(result);
  const dismissed = isDismissed(result);
  const { headline, parts } = useMemo(() => parseComment(text), [text]);

  // The buttons change when a finding is dismissed or restored, so keep keyboard focus here
  const footer = useRef(null);
  const wasDismissed = useRef(dismissed);
  useEffect(() => {
    if (wasDismissed.current !== dismissed) footer.current?.querySelector("button")?.focus();
    wasDismissed.current = dismissed;
  }, [dismissed]);

  if (dismissed) {
    return (
      <li className="card flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
        <div className="min-w-0 flex-1 basis-64">
          <p className="break-words leading-6 text-muted">
            <Inline text={headline || finding.code || finding.filePath} />
          </p>
          <p className="mt-0.5 text-[13px] font-medium">{DISMISSED_TEXT[result.verdict]}</p>
        </div>
        <div ref={footer}>
          <Button size="sm" variant="secondary" onClick={onRestore}>
            Undo
          </Button>
        </div>
      </li>
    );
  }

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
          {finding.nearChange && !done && (
            <span className="flex items-center gap-1.5 font-medium text-warn">
              <TriangleAlert size={14} aria-hidden="true" /> May be fixed: code near it has changed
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
            {finding.fix && (
              <div className="mt-4">
                <label htmlFor={`${editorId}-fix`} className="label">
                  Edit the code of the one-click fix
                </label>
                <textarea
                  id={`${editorId}-fix`}
                  aria-describedby={`${editorId}-fix-hint`}
                  rows={Math.min(16, Math.max(3, fixDraft.split("\n").length + 1))}
                  spellCheck={false}
                  wrap="off"
                  className="field font-mono text-[13px] leading-5"
                  value={fixDraft}
                  onChange={(e) => setFixDraft(e.target.value)}
                />
                <p id={`${editorId}-fix-hint`} className="hint">
                  Replaces {lineRange(finding.fix)} exactly as written, including the spaces at the start of each line.
                </p>
              </div>
            )}
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => onEdit(draft.trim(), fixDraft)} disabled={!draft.trim()}>
                Save edit
              </Button>
              <Button size="sm" variant="quiet" onClick={() => setDraft(null)}>
                Discard edit
              </Button>
            </div>
          </div>
        )}

        {draft === null && finding.fix && (!done || result.fix) && (
          <SuggestedFix
            fix={finding.fix}
            replacement={fixCode}
            included={fixIncluded}
            disabled={disabled}
            onToggle={done ? null : onToggleFix}
          />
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
              <CheckCircle2 size={18} aria-hidden="true" className="shrink-0" /> {DONE_TEXT[result.result]}
              {result.fix === "suggestion" && ", with a one-click fix"}
              {result.fix === "text" && ". GitLab cannot apply the fix here, so its code is in the comment"}
            </p>
          ) : (
            <>
              <label className="-ml-1 flex cursor-pointer items-center gap-2.5 py-2 pl-1 pr-3 font-medium">
                <input type="checkbox" className="check" checked={selected} disabled={disabled} onChange={onToggle} />
                Post this comment
              </label>
              <div ref={footer} className="-mx-2 flex flex-wrap">
                <Button size="sm" variant="quiet" disabled={disabled} onClick={() => onDismiss("wrong")}>
                  Wrong
                </Button>
                <Button size="sm" variant="quiet" disabled={disabled} onClick={() => onDismiss("minor")}>
                  Not important
                </Button>
                <Button
                  size="sm"
                  variant="quiet"
                  icon={PenLine}
                  disabled={disabled}
                  onClick={() => setDraft(text, fixCode)}
                >
                  Edit
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </li>
  );
}
