import { useState } from "react";
import { useModels } from "../context/ModelsContext";
import { NEVER, permissionStatus, readAnswer, saveAnswer, targetOf } from "../utils/permission";

const COMPANIES = { google: "Google", mistral: "Mistral AI", openai: "OpenAI", anthropic: "Anthropic" };

/** Whether this user lets the project's code go to the chosen AI company, and ways to change that. */
export function useAiPermission(project) {
  const { chosen } = useModels();
  const [answer, setAnswer] = useState(() => readAnswer(project.id));
  const status = permissionStatus(project, chosen, answer);
  const provider = chosen?.provider;

  const save = (value) => {
    setAnswer(value);
    saveAnswer(project.id, value);
  };

  return {
    status,
    allowed: status === "allowed",
    ready: Boolean(provider),
    company: COMPANIES[provider] || provider,
    // OpenAI's terms for free use have not been checked, so nothing is claimed about them
    trainsOnFreeKeys: provider === "google" || provider === "mistral",
    ownKey: chosen?.ownKey,
    allow: () => save(targetOf(chosen)),
    block: () => save(NEVER),
    reset: () => save(null),
  };
}
