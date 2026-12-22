import { AIService } from "../ai/AIService.js";
import { isValidModel } from "../config/aiConfig.js";
import { readSession } from "../utils/session.js";

export const getAIModels = async (req, res) => {
  const models = await AIService.getAvailableModels(readSession(req)?.aiConfig);
  res.json(
    models
      // Never offer a model that the review endpoints would reject
      .filter((m) => isValidModel(m.key))
      .map((m) => ({
        key: m.key,
        label: m.recommended ? `${m.label} - Recommended` : m.label,
        recommended: Boolean(m.recommended),
      })),
  );
};
