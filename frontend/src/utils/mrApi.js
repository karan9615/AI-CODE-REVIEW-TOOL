import { api } from "./api";
import { rejectedForReview } from "./feedback";
import { GITLAB_COM, currentServer } from "./server";

/** Project instructions are kept per server. gitlab.com has no prefix, so older ones still work. */
export const contextKey = (projectId) => {
  const server = currentServer();
  return `ai_context_${server === GITLAB_COM ? "" : `${server}_`}${projectId}`;
};

export const readProjectContext = (projectId) => {
  try {
    return localStorage.getItem(contextKey(projectId)) || "";
  } catch {
    return "";
  }
};

// AI proposals. These never write to GitLab.
/** `earlier` is { since, pending } to review only what changed after an earlier review. */
export const reviewMR = (projectId, mrIid, model, signal, earlier) =>
  api(
    "/review-mr",
    {
      projectId,
      mrIid,
      model,
      projectContext: readProjectContext(projectId),
      rejected: rejectedForReview(projectId),
      ...earlier,
    },
    "POST",
    { signal },
  );

/** `source` is { mrIid } or { source_branch, target_branch }. */
export const generateContent = (projectId, source, model, signal) =>
  api("/generate-content", { projectId, model, projectContext: readProjectContext(projectId), ...source }, "POST", {
    signal,
  });

// Writes. These send exactly what the user approved.
export const postComments = (projectId, mrIid, comments) => api("/post-comments", { projectId, mrIid, comments });

export const updateContent = (projectId, mrIid, { title, description }) =>
  api("/update-content", { projectId, mrIid, title, description });

export const createMR = (projectId, mr) => api("/mr", { projectId, mr });
