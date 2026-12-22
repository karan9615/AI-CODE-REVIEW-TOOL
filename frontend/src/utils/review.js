/**
 * A stored review is { review, selected, edits, editing, results, reviewedAt }.
 * `edits` are saved comment changes, `editing` is text still in an open editor.
 */
export const newDraft = (review) => ({
  review,
  selected: [],
  edits: {},
  editing: {},
  results: {},
  reviewedAt: new Date().toISOString(),
});

export const isDone = (result) => Boolean(result) && result.result !== "failed";

/** Findings that are neither posted nor already on the MR. */
export const openCount = (draft) =>
  draft ? draft.review.findings.filter((f) => !isDone(draft.results[f.id])).length : 0;
