import { AIService } from "../ai/AIService.js";
import { isValidModel } from "../config/aiConfig.js";

export const getAIModels = async (req, res) => {
  const models = await AIService.getAvailableModels(req.session?.aiConfig);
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
