import { projectKey } from "./server";

export const NEVER = "blocked"; // The answer when the user turned AI off

const keyOf = (projectId) => projectKey("ai_permission", projectId);

export function readAnswer(projectId) {
  try {
    return localStorage.getItem(keyOf(projectId));
  } catch {
    return null;
  }
}

export function saveAnswer(projectId, answer) {
  try {
    if (answer) localStorage.setItem(keyOf(projectId), answer);
    else localStorage.removeItem(keyOf(projectId));
  } catch {
    // Storage is blocked: the answer lasts until the page closes, and then it asks again
  }
}

/** What permission is given for: one AI company, and one kind of key. */
export const targetOf = ({ provider, ownKey }) => `${provider}:${ownKey ? "own" : "server"}`;

/**
 * "ask" | "allowed" | "blocked" (by the user) | "forbidden" (by the
 * administrator, and enforced by the server). `chosen` is the selected model.
 */
export function permissionStatus(project, chosen, answer = readAnswer(project.id)) {
  if (project.ai_blocked) return "forbidden";
  if (answer === NEVER) return "blocked";
  return chosen?.provider && answer === targetOf(chosen) ? "allowed" : "ask";
}
