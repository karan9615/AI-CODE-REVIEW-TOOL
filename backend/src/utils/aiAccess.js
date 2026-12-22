import envConfig from "../../config/envConfig.js";
import { getProject } from "../gitlab/gitlabService.js";
import { AppError } from "./errors.js";

/** Whether AI_BLOCKED_PROJECTS names this project, by ID or by the path of it or a group above it. */
export function isBlocked({ id, path_with_namespace: path = "" }) {
  return envConfig.blockedProjects.some(
    (entry) => entry === String(id) || path.toLowerCase() === entry || path.toLowerCase().startsWith(`${entry}/`),
  );
}

/** Stops a request before any code of a blocked project is read. */
export async function assertAiAllowed(auth, projectId) {
  if (envConfig.blockedProjects.length === 0) return;
  // Paths can only be checked with the project itself. If that fails, nothing is sent
  const project = isBlocked({ id: projectId }) ? { id: projectId } : await getProject(auth, projectId);
  if (isBlocked(project)) {
    throw new AppError("The administrator of this app does not allow AI for this project.", 403);
  }
}
