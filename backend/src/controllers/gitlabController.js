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
