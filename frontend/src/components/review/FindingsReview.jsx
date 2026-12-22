import React, { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Alert } from "../common/Alert";
import { Button } from "../ui/Button";
import { FindingCard } from "./FindingCard";
import { isDone } from "../../utils/reviewDraft";
import { postComments } from "../../utils/mrApi";
import { plural } from "../../utils/text";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "critical", label: "Critical" },
  { id: "high", label: "High" },
  { id: "medium", label: "Medium" },
];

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
  const { review, selected, edits, results } = draft;
  const [filter, setFilter] = useState("all");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState(null);

  const open = review.findings.filter((f) => !isDone(results[f.id]));
  const chosen = open.filter((f) => selected.includes(f.id));
  const postedCount = review.findings.length - open.length;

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

  const post = async () => {
    setPosting(true);
    setError(null);
    try {
      const response = await postComments(
        project.id,
        mr.iid,
        chosen.map(({ id, filePath, lineId, code, category, comment }) => ({
          id,
          filePath,
          lineId,
          code,
          category,
          comment: edits[id] ?? comment,
        })),
      );
      const next = { ...results };
      for (const result of response.results) next[result.id] = result;
      onChange({ results: next, selected: selected.filter((id) => !isDone(next[id])) });
    } catch (err) {
      setError(err.message);
    } finally {
      setPosting(false);
    }
  };

  const openInGitLab = (
    <Button variant="secondary" size="sm" icon={ExternalLink} href={mr.web_url}>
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
      {review.failedChunks} of {review.totalChunks} parts of this diff could not be reviewed, so there may be more to find.
    </Alert>
  );

  if (review.findings.length === 0) {
    return (
      <div className="space-y-4">
        {partial}
        {review.status === "skipped" && (
          <Alert type="info">There is no text to review. The changes are binary files, renames, or files GitLab does not show a diff for.</Alert>
        )}
        {review.status === "clean" && (
          <Alert type="success" action={openInGitLab}>
            {review.earlierComments > 0
              ? `Nothing new. ${plural(review.earlierComments, "comment")} from earlier reviews ${review.earlierComments === 1 ? "is" : "are"} on this merge request.`
              : "The AI found no issues in this diff."}
          </Alert>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="space-y-4">
        {partial}
        <p className="max-w-prose text-lg">
          {postedCount === 0
            ? "Choose the comments worth posting. Nothing from this review is on GitLab yet."
            : open.length === 0
              ? "Every finding from this review is on the merge request."
              : `${postedCount} posted, ${open.length} left to decide.`}
        </p>
      </div>

      <div className="mb-6 mt-5 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show severity" className="flex flex-wrap gap-2">
          {FILTERS.map(({ id, label }) => {
            const count = id === "all" ? review.findings.length : review.findings.filter((f) => f.severity === id).length;
            if (count === 0) return null;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`min-h-[36px] rounded-md border px-3 text-sm font-semibold ${
                  filter === id ? "border-ink bg-ink text-page" : "border-control bg-panel hover:bg-sunken"
                }`}
              >
                {label} <span className="font-normal tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
        {shownOpen.length > 0 && (
          <Button variant="quiet" size="sm" className="ml-auto" onClick={toggleShown} disabled={posting}>
            {allShownSelected ? "Clear selection" : `Select all ${[filter !== "all" && filter, hasUnconfirmed && "with a confirmed line"].filter(Boolean).join(" ")}`.trim()}
          </Button>
        )}
      </div>

      <div className="space-y-8">
        {groups.map(([filePath, findings]) => (
          <section key={filePath} aria-label={filePath}>
            <h2 className="mb-2 break-all font-mono text-sm font-semibold">{filePath}</h2>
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
                  onEdit={(text) =>
                    onChange({
                      edits: { ...edits, [finding.id]: text },
                      selected: [...new Set([...selected, finding.id])],
                    })
                  }
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="sticky bottom-0 -mx-4 mt-8 border-t border-line bg-panel px-4 py-3 sm:-mx-6 sm:px-6">
        {error && (
          <div className="mb-3">
            <Alert>Posting failed. {error} You can try again: comments that already went through are not posted twice.</Alert>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <p aria-live="polite" className="mr-auto tabular-nums">
            {open.length === 0 ? "All done" : `${chosen.length} of ${open.length} selected`}
          </p>
          {postedCount > 0 && openInGitLab}
          {open.length > 0 && (
            <Button onClick={post} disabled={chosen.length === 0} isLoading={posting}>
              {chosen.length === 0 ? "Post comments" : `Post ${plural(chosen.length, "comment")} to !${mr.iid}`}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
