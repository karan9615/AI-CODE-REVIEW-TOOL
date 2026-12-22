import { AIService } from "../ai/AIService.js";
import { isValidModel } from "../config/aiConfig.js";
import { readSession } from "../utils/session.js";

export const getAIModels = async (req, res) => {
  const own = readSession(req)?.aiConfig;
  const models = await AIService.getAvailableModels(own);
  res.json(
    models
      // Never offer a model that the review endpoints would reject
      .filter((m) => isValidModel(m.key))
      .map((m) => ({
        key: m.key,
        label: m.recommended ? `${m.label} - Recommended` : m.label,
        recommended: Boolean(m.recommended),
        // Who receives the code, and whose key pays for it
        provider: m.provider,
        ownKey: Boolean(own?.apiKey) && own.provider === m.provider,
      })),
  );
};
