import { AIService } from "../ai/AIService.js";
import { handle } from "../utils/handle.js";
import { readSession } from "../utils/session.js";

export const getAIModels = handle("Fetching AI models", async (req) => {
  const own = readSession(req)?.aiConfig;
  const models = await AIService.getAvailableModels(own);
  return models.map((m) => ({
    key: m.key,
    label: m.recommended ? `${m.label} - Recommended` : m.label,
    recommended: Boolean(m.recommended),
    // Who receives the code, and whose key pays for it
    provider: m.provider,
    ownKey: Boolean(own?.apiKey) && own.provider === m.provider,
  }));
});
