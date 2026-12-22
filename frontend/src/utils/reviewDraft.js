/**
 * A finished AI review that has not been fully posted. Kept in sessionStorage
 * so that leaving the screen or reloading does not throw away a paid AI run.
 */
const key = (projectId, mrIid) => `review_draft_${projectId}_${mrIid}`;

export function loadDraft(projectId, mrIid) {
  try {
    return JSON.parse(sessionStorage.getItem(key(projectId, mrIid)));
  } catch {
    return null;
  }
}

export function saveDraft(projectId, mrIid, draft) {
  try {
    sessionStorage.setItem(key(projectId, mrIid), JSON.stringify(draft));
  } catch {
    // Storage full or blocked: the review still works until the page closes
  }
}

/** Findings that are neither posted nor already on the MR. */
export const openCount = (draft) =>
  draft ? draft.review.findings.filter((f) => !isDone(draft.results[f.id])).length : 0;

export const isDone = (result) => Boolean(result) && result.result !== "failed";
