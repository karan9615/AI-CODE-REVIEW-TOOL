/**
 * A stored review is { review, selected, edits, editing, results, reviewedAt }.
 * `edits` are saved comment changes, `editing` is text still in an open editor.
 * Both hold a changed fix under fixKey(id). `noFix` lists findings whose
 * one-click fix the user left out.
 */
export const fixKey = (id) => `${id}:fix`;

export const newDraft = (review) => ({
  review,
  selected: [],
  edits: {},
  editing: {},
  results: {},
  noFix: [],
  reviewedAt: new Date().toISOString(),
});

/** The fix to post with a finding, or null. */
export function chosenFix(finding, { edits, noFix = [] }) {
  if (!finding.fix || noFix.includes(finding.id)) return null;
  const { original } = finding.fix;
  const replacement = edits[fixKey(finding.id)] ?? finding.fix.replacement;
  return replacement === original ? null : { original, replacement };
}

export const isDone = (result) => Boolean(result) && result.result !== "failed";

/** Findings that are neither posted nor already on the MR. */
export const openCount = (draft) =>
  draft ? draft.review.findings.filter((f) => !isDone(draft.results[f.id])).length : 0;
