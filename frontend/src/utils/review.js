import { keyOf } from "./feedback";

/**
 * A stored review is { review, selected, edits, editing, results, reviewedAt }.
 * `edits` are saved comment changes, `editing` is text still in an open editor.
 * Both hold a changed fix under fixKey(id). `noFix` lists findings whose
 * one-click fix the user left out. `update` counts what a review of new
 * commits changed, and is only there after one.
 */
export const fixKey = (id) => `${id}:fix`;

export const newDraft = (review, model) => ({
  review: { ...review, findings: review.findings.map((finding) => ({ ...finding, model })) },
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

/** Decided: on the MR, or dismissed by the user. */
export const isDone = (result) => Boolean(result) && result.result !== "failed";
export const isDismissed = (result) => result?.result === "dismissed";

/** Findings the user has not decided on yet. */
export const openCount = (draft) => (draft ? undecided(draft).length : 0);

const undecided = (draft) => draft.review.findings.filter((f) => !isDone(draft.results[f.id]));

/** Commits were pushed after this review. `headSha` is missing when parts of it failed. */
export const hasNewCommits = (draft, mr) => Boolean(draft?.review.headSha && mr.sha) && draft.review.headSha !== mr.sha;

/** What the API needs to review only the new commits. */
export const earlierReview = (draft) => ({
  since: draft.review.headSha,
  pending: undecided(draft)
    .filter((f) => f.confirmed)
    .map(({ id, filePath, lineId, code, fix }) => ({ id, filePath, lineId, code, fix })),
});

/**
 * Add a review of the new commits to an earlier one. Undecided findings stay,
 * with the user's edits, unless their line is gone. Decided ones leave.
 */
export function mergeDraft(previous, review, model) {
  const next = newDraft(review, model);
  const raisedAgain = new Set(next.review.findings.map(keyOf));
  const places = new Map(review.stillOpen.map((finding) => [finding.id, finding]));

  const before = undecided(previous);
  const kept = before
    .filter((f) => !f.confirmed || places.has(f.id))
    .map((f) => {
      const finding = { ...f, ...places.get(f.id) };
      return { ...finding, nearChange: Boolean(finding.nearChange) && !raisedAgain.has(keyOf(f)) };
    });
  const keptKeys = new Set(kept.map(keyOf));
  const added = next.review.findings.filter((f) => !keptKeys.has(keyOf(f)));

  const ids = new Set(kept.map((f) => f.id));
  const own = (values) => Object.fromEntries(Object.entries(values).filter(([id]) => ids.has(id.replace(/:fix$/, ""))));
  return {
    ...next,
    review: { ...next.review, findings: [...added, ...kept] },
    update: { added: added.length, kept: kept.length, gone: before.length - kept.length },
    selected: previous.selected.filter((id) => ids.has(id)),
    edits: own(previous.edits),
    editing: own(previous.editing),
    noFix: (previous.noFix || []).filter((id) => ids.has(id)),
  };
}
