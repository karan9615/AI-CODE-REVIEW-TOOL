import React, { useMemo } from "react";
import { ExternalLink, FileCode2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Alert } from "../common/Alert";
import { Button } from "../ui/Button";
import { FindingCard } from "./FindingCard";
import { SEVERITIES } from "./Severity";
import { chosenFix, fixKey, isDismissed, isDone } from "../../utils/review";
import { useToast } from "../../context/ToastContext";
import { recordVerdict, undoVerdict } from "../../utils/feedback";
import { startTask, useTask } from "../../utils/tasks";
import { postComments } from "../../utils/mrApi";
import { paths } from "../../utils/paths";
import { plural } from "../../utils/text";

/** Keep the diff's file order, and put the findings of one file together. */
function groupByFile(findings) {
  const groups = new Map();
  for (const finding of findings) {
    if (!groups.has(finding.filePath)) groups.set(finding.filePath, []);
    groups.get(finding.filePath).push(finding);
  }
  return [...groups];
}

export function FindingsReview({ project, mr, draft, onChange, onRerun }) {
  const { review, selected, edits, editing, results, noFix = [] } = draft;
  const [params, setParams] = useSearchParams();
  const severity = params.get("severity");
  const filter = review.findings.some((f) => f.severity === severity) ? severity : "all";
  const setFilter = (id) =>
    setParams(id === "all" ? {} : { severity: id }, { replace: true, preventScrollReset: true });

  const toast = useToast();

  const postKey = `post:${project.id}:${mr.iid}`;
  const postTask = useTask(postKey);
  const posting = postTask.status === "running";
  const error = postTask.error;

  const open = review.findings.filter((f) => !isDone(results[f.id]));
  const chosen = open.filter((f) => selected.includes(f.id));
  const dismissedCount = review.findings.filter((f) => isDismissed(results[f.id])).length;
  const postedCount = review.findings.length - open.length - dismissedCount;

  const shown = review.findings.filter((f) => filter === "all" || f.severity === filter);
  // Bulk selection leaves out findings whose line is not confirmed: those need a look first
  const shownOpen = shown.filter((f) => f.confirmed && !isDone(results[f.id]));
  const hasUnconfirmed = shown.some((f) => !f.confirmed && !isDone(results[f.id]));
  const allShownSelected = shownOpen.length > 0 && shownOpen.every((f) => selected.includes(f.id));
  const groups = useMemo(() => groupByFile(shown), [review, filter]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id) =>
    onChange({ selected: selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id] });

  const toggleShown = () => {
    const ids = shownOpen.map((f) => f.id);
    onChange({
      selected: allShownSelected ? selected.filter((id) => !ids.includes(id)) : [...new Set([...selected, ...ids])],
    });
  };

  const dismiss = (finding, verdict) => {
    onChange({
      results: { ...results, [finding.id]: { id: finding.id, result: "dismissed", verdict } },
      selected: selected.filter((id) => id !== finding.id),
    });
    if (!recordVerdict(project.id, mr.iid, [finding], verdict)) {
      toast.error("This browser is blocking storage, so the finding can come back in the next review.");
    }
  };

  const restore = (finding) => {
    const { [finding.id]: _undone, ...others } = results;
    onChange({ results: others });
    undoVerdict(project.id, mr.iid, finding);
  };

  const post = () => {
    const comments = chosen.map((finding) => ({
      id: finding.id,
      filePath: finding.filePath,
      lineId: finding.lineId,
      code: finding.code,
      category: finding.category,
      comment: edits[finding.id] ?? finding.comment,
      fix: chosenFix(finding, draft),
    }));
    startTask(
      postKey,
      () => postComments(project.id, mr.iid, comments),
      (response) => {
        const next = { ...results };
        for (const result of response.results) next[result.id] = result;
        onChange({ results: next, selected: selected.filter((id) => !isDone(next[id])) });
        const posted = chosen.filter((f) => ["inline", "general"].includes(next[f.id]?.result));
        recordVerdict(project.id, mr.iid, posted, "posted");
      },
    );
  };

  const closeEditor = (id) => {
    const { [id]: _text, [fixKey(id)]: _fix, ...others } = editing;
    return others;
  };

  const setEditing = (id, text, fix) =>
    onChange({
      editing:
        text === null ? closeEditor(id) : { ...editing, [id]: text, ...(fix !== undefined && { [fixKey(id)]: fix }) },
    });

  const saveEdit = (id, text, fix) =>
    onChange({
      edits: { ...edits, [id]: text, ...(fix !== undefined && { [fixKey(id)]: fix }) },
      editing: closeEditor(id),
      selected: [...new Set([...selected, id])],
    });

  const toggleFix = (id) =>
    onChange({ noFix: noFix.includes(id) ? noFix.filter((other) => other !== id) : [...noFix, id] });

  const openInGitLab = (className) => (
    <Button variant="secondary" icon={ExternalLink} href={mr.web_url} className={className}>
      Open in GitLab
    </Button>
  );

  const partial = review.status === "partial" && (
    <Alert
      type="warning"
      action={
        <Button variant="secondary" size="sm" onClick={onRerun}>
          Review again
        </Button>
      }
    >
      {review.failedChunks} of {review.totalChunks} parts of this diff could not be reviewed, so there may be more to
      find.
    </Alert>
  );

  const hidden = review.rejected > 0 && (
    <p className="text-muted">
      {plural(review.rejected, "finding")} not shown, because you rejected {review.rejected === 1 ? "it" : "them"}{" "}
      earlier.{" "}
      <Link to={paths.accuracy(project.id)} className="font-medium text-accent-text underline underline-offset-2">
        See what you rejected
      </Link>
    </p>
  );

  const withheld = review.withheld?.length > 0 && (
    <Alert type="info">
      Not sent to the AI, so check {review.withheld.length === 1 ? "this file" : "these files"} yourself:{" "}
      <span className="break-all font-mono text-[13px]">{review.withheld.join(", ")}</span>
    </Alert>
  );

  if (review.findings.length === 0) {
    return (
      <div className="space-y-4">
        {partial}
        {withheld}
        {review.status === "skipped" && !withheld && (
          <Alert type="info">
            There is no text to review. The changes are binary files, renames, or files GitLab does not show a diff for.
          </Alert>
        )}
        {review.status === "unchanged" && (
          <Alert type="info" action={openInGitLab()}>
            The new commits did not change this diff, so there was nothing new to review.
          </Alert>
        )}
        {review.status === "clean" && (
          <Alert type="success" action={openInGitLab()}>
            {review.earlierComments > 0
              ? `Nothing new. ${plural(review.earlierComments, "comment")} from earlier reviews ${review.earlierComments === 1 ? "is" : "are"} on this merge request.`
              : `The AI found ${review.rejected > 0 ? "nothing new" : "no issues"} in ${review.scope === "changes" ? "the new commits" : "this diff"}.`}
          </Alert>
        )}
        {hidden}
      </div>
    );
  }

  const count = (severity) => review.findings.filter((f) => f.severity === severity).length;
  const filters = [
    { id: "all", label: "All findings", count: review.findings.length },
    ...SEVERITIES.map((s) => ({ ...s, count: count(s.id) })).filter((s) => s.count > 0),
  ];
  const selectLabel = allShownSelected
    ? "Clear selection"
    : ["Select all", filter !== "all" && filter, hasUnconfirmed && "with a confirmed line"].filter(Boolean).join(" ");

  let status = "Nothing from this review is on GitLab yet.";
  if (dismissedCount > 0) {
    status = `${postedCount} posted, ${dismissedCount} dismissed, ${open.length} left to decide.`;
  } else if (open.length === 0) {
    status = "Every finding from this review is on the merge request.";
  } else if (postedCount > 0) {
    status = `${postedCount} posted, ${open.length} left to decide.`;
  }

  const postError = error && (
    <Alert>Posting failed. {error} You can try again: comments that already went through are not posted twice.</Alert>
  );

  // Shown in the side panel on wide screens and in a bottom bar on narrow ones
  const postButton = (className) =>
    open.length > 0 && (
      <Button className={className} onClick={post} disabled={chosen.length === 0} isLoading={posting}>
        {chosen.length === 0 ? "Post comments" : `Post ${plural(chosen.length, "comment")} to !${mr.iid}`}
      </Button>
    );
  const selectedText = open.length === 0 ? "All done" : `${chosen.length} of ${open.length} selected`;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_272px] lg:items-start lg:gap-8">
      <aside aria-label="Review summary" className="mb-6 lg:sticky lg:top-8 lg:order-2 lg:mb-0">
        <div className="card">
          <div className="p-4">
            <h2 className="font-semibold">Choose what to post</h2>
            <p className="mt-1 text-[13px] leading-5 text-muted">{status}</p>
          </div>

          <div
            role="group"
            aria-label="Show severity"
            className="flex flex-wrap gap-1 border-t border-line p-2 lg:flex-col"
          >
            {filters.map(({ id, label, dot, count: total }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors ${
                  filter === id ? "bg-accent-soft font-medium text-accent-text" : "hover:bg-sunken"
                }`}
              >
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot || "bg-accent"}`} />
                {label}
                <span className="tabular-nums lg:ml-auto">{total}</span>
              </button>
            ))}
          </div>

          <div className="hidden space-y-3 border-t border-line p-4 lg:block">
            <p aria-live="polite" className="font-medium tabular-nums">
              {selectedText}
            </p>
            {postError}
            {postButton("w-full")}
            {openInGitLab("w-full")}
          </div>
        </div>
      </aside>

      <div className="min-w-0 lg:order-1">
        {(partial || withheld) && (
          <div className="mb-5 space-y-3">
            {partial}
            {withheld}
          </div>
        )}

        {(shownOpen.length > 0 || hasUnconfirmed) && (
          <div className="mb-4 flex min-h-[32px] items-center justify-between gap-3">
            <p className="text-muted">
              {plural(shown.length, "finding")} in {plural(groups.length, "file")}
            </p>
            {shownOpen.length > 0 && (
              <Button
                variant="quiet"
                size="sm"
                className="-mr-2 !text-accent-text"
                onClick={toggleShown}
                disabled={posting}
              >
                {selectLabel}
              </Button>
            )}
          </div>
        )}

        <div className="space-y-8">
          {groups.map(([filePath, findings]) => (
            <section key={filePath} aria-label={filePath}>
              <h2 className="mb-3 flex items-center gap-2 font-mono text-[13px] font-medium">
                <FileCode2 size={16} aria-hidden="true" className="shrink-0 text-muted" />
                <span className="break-all">{filePath}</span>
              </h2>
              <ul className="space-y-4">
                {findings.map((finding) => (
                  <FindingCard
                    key={finding.id}
                    finding={finding}
                    text={edits[finding.id] ?? finding.comment}
                    selected={selected.includes(finding.id)}
                    result={results[finding.id]}
                    disabled={posting}
                    onToggle={() => toggle(finding.id)}
                    onDismiss={(verdict) => dismiss(finding, verdict)}
                    onRestore={() => restore(finding)}
                    draft={editing[finding.id] ?? null}
                    setDraft={(text, fix) => setEditing(finding.id, text, fix)}
                    fixCode={edits[fixKey(finding.id)] ?? finding.fix?.replacement}
                    fixDraft={editing[fixKey(finding.id)] ?? edits[fixKey(finding.id)] ?? finding.fix?.replacement}
                    setFixDraft={(fix) => setEditing(finding.id, editing[finding.id], fix)}
                    fixIncluded={!noFix.includes(finding.id)}
                    onToggleFix={() => toggleFix(finding.id)}
                    onEdit={(text, fix) => saveEdit(finding.id, text, fix)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>

        {hidden && <div className="mt-6">{hidden}</div>}

        <div className="sticky bottom-0 z-20 -mx-4 mt-8 space-y-3 border-t border-line bg-panel px-4 py-3 shadow-float sm:-mx-8 sm:px-8 lg:hidden">
          {postError}
          <div className="flex items-center gap-3">
            <p className="mr-auto font-medium tabular-nums">{selectedText}</p>
            {open.length > 0 ? postButton() : openInGitLab()}
          </div>
        </div>
      </div>
    </div>
  );
}
