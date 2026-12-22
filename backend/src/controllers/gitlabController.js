import * as gl from "../gitlab/gitlabService.js";
import { isBlocked } from "../utils/aiAccess.js";
import { handle } from "../utils/handle.js";

export const getProjects = handle("Fetching projects", (req) => {
  const { page, per_page, search } = req.query;
  return gl.getProjects(req.gitlab, { page, perPage: per_page, search });
});

export const getProject = handle("Fetching project", async (req) => {
  const project = await gl.getProject(req.gitlab, req.params.projectId);
  return { ...project, ai_blocked: isBlocked(project) };
});

export const getBranches = handle("Fetching branches", (req) => {
  const { page, search } = req.query;
  return gl.getBranches(req.gitlab, req.body.projectId, { page, search });
});

export const getProjectMembers = handle("Fetching project members", (req) =>
  gl.getProjectMembers(req.gitlab, req.params.projectId, req.query.search),
);

export const getMergeRequests = handle("Fetching merge requests", (req) => {
  const { projectId, page, search } = req.body;
  return gl.findMergeRequests(req.gitlab, projectId, { page, search });
});

export const getMergeRequest = handle("Fetching merge request", (req) =>
  gl.getMRDetails(req.gitlab, req.params.projectId, req.params.mrIid),
);

/** Open MRs waiting for this user's review, each with the project it is in. */
export const getReviewRequests = handle("Fetching review requests", async (req) => {
  // Sessions from before user IDs were stored, and scripts, do not have one
  const userId = req.userId || (await gl.getCurrentUser(req.gitlab)).id;
  const mrs = await gl.getReviewRequests(req.gitlab, userId);

  return mrs.map((mr) => {
    const path = mr.references.full.replace(/!\d+$/, "");
    const project = { id: mr.project_id, name: path.split("/").pop(), path_with_namespace: path };
    return {
      id: mr.id,
      iid: mr.iid,
      title: mr.title,
      sha: mr.sha,
      draft: Boolean(mr.draft ?? mr.work_in_progress),
      state: mr.state,
      web_url: mr.web_url,
      updated_at: mr.updated_at,
      source_branch: mr.source_branch,
      target_branch: mr.target_branch,
      user_notes_count: mr.user_notes_count,
      author: mr.author && { name: mr.author.name, avatar_url: mr.author.avatar_url },
      project: { ...project, ai_blocked: isBlocked(project) },
    };
  });
});
