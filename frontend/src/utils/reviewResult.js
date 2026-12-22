const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/**
 * Turn the backend's review result into an alert type and a sentence.
 * Only status "clean" may say that nothing was found.
 */
export function describeReview(comments = {}) {
  const { status, posted = 0, failed = 0, duplicates = 0, failedChunks, totalChunks, reason } = comments;

  if (status === "clean") return { type: "success", text: "No issues found." };
  if (status === "skipped") {
    return { type: "warning", text: reason || "The review was skipped." };
  }
  if (status === "failed") {
    return { type: "error", text: "The AI review failed. This merge request has not been reviewed." };
  }

  const parts = [];
  if (posted > 0) parts.push(`${plural(posted, "comment")} posted.`);
  if (failed > 0) parts.push(`${plural(failed, "comment")} could not be posted.`);
  if (duplicates > 0) parts.push(`${plural(duplicates, "finding")} already on this merge request.`);
  if (status === "partial") {
    parts.push(`${failedChunks} of ${totalChunks} parts could not be reviewed. Run the review again.`);
  }

  return {
    type: failed > 0 || status === "partial" ? "warning" : "success",
    text: parts.join(" ") || "Review finished.",
  };
}
