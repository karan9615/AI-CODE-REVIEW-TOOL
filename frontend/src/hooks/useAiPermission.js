import { useCallback, useState } from "react";
import { useModels } from "../context/ModelsContext";
import { projectKey } from "../utils/server";

export const COMPANIES = { google: "Google", mistral: "Mistral AI", openai: "OpenAI" };

const BLOCKED = "blocked";

const read = (projectId) => {
  try {
    return localStorage.getItem(projectKey("ai_permission", projectId));
  } catch {
    return null;
  }
};

/**
 * Whether this user lets the project's code go to the chosen AI company. The
 * answer covers one company and one kind of key: another one is asked again.
 *
 * status: "ask" | "allowed" | "blocked" (by the user) | "forbidden" (by the
 * administrator, and enforced by the server)
 */
export function useAiPermission(project) {
  const { models, model } = useModels();
  const [answer, setAnswer] = useState(() => read(project.id));
  const { provider, ownKey } = models.find((m) => m.value === model) || {};
  const target = `${provider}:${ownKey ? "own" : "server"}`;

  const save = useCallback(
    (value) => {
      setAnswer(value);
      try {
        const key = projectKey("ai_permission", project.id);
        if (value) localStorage.setItem(key, value);
        else localStorage.removeItem(key);
      } catch {
        // Storage is blocked: the answer lasts until the page closes, and then it asks again
      }
    },
    [project.id],
  );

  let status = "ask";
  if (project.ai_blocked) status = "forbidden";
  else if (answer === BLOCKED) status = "blocked";
  else if (provider && answer === target) status = "allowed";

  return {
    status,
    allowed: status === "allowed",
    ready: Boolean(provider),
    company: COMPANIES[provider] || provider,
    // OpenAI's terms for free use have not been checked, so nothing is claimed about them
    trainsOnFreeKeys: provider === "google" || provider === "mistral",
    ownKey,
    allow: () => save(target),
    block: () => save(BLOCKED),
    reset: () => save(null),
  };
}
