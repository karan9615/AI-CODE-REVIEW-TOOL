import { reviewMR } from "./mrApi";
import { earlierReview, mergeDraft, newDraft } from "./review";
import { keys, read, write } from "./store";
import { startTask } from "./tasks";

export const reviewTask = (projectId, mrIid) => `review:${projectId}:${mrIid}`;

/**
 * Review an MR and store the findings. With `previous`, an earlier review, only
 * the commits after it. Resolves to the stored review, or null when it failed.
 */
export async function startReview(projectId, mr, model, previous = null) {
  let stored = null;
  await startTask(
    reviewTask(projectId, mr.iid),
    (signal) => reviewMR(projectId, mr.iid, model, signal, previous ? earlierReview(previous) : undefined),
    (review) => {
      stored = previous ? mergeDraft(previous, review, model) : newDraft(review, model);
      write(keys.review(projectId, mr.iid), stored);
      // Commits pushed since the MR was loaded are part of the review already
      const mrKey = keys.mr(projectId, mr.iid);
      if (review.headSha) write(mrKey, { ...(read(mrKey) || mr), sha: review.headSha });
    },
  );
  return stored;
}
