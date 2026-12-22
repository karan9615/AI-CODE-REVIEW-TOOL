import axios from "axios";
import logger from "../../utils/logger.js";

/** What went wrong, and what the user can do about it. */
function explain(error, model) {
  const status = error.response?.status;
  const { type, message } = error.response?.data || {};
  if (status === 401) return "Mistral did not accept this API key. Sign out and sign in with a working one.";
  if (type === "tier_not_allowed") {
    return `Your Mistral plan does not include ${model}. Choose Ministral 14B, or upgrade the plan.`;
  }
  if (status === 403) return `Mistral refused to run ${model} with this API key${message ? `: ${message}` : ""}.`;
  if (status === 429) {
    return `Mistral's limit for ${model} is used up, or your plan does not include it. Wait a minute, or choose Ministral 14B.`;
  }
  return typeof message === "string" ? `Mistral said: ${message}` : `Mistral could not be reached: ${error.message}`;
}

/**
 * Mistral AI Provider Implementation
 */
class MistralProvider {
  constructor() {
    this.name = "Mistral";
    this.apiKey = process.env.MISTRAL_API_KEY;
    this.apiUrl = "https://api.mistral.ai/v1/chat/completions";
  }

  isAvailable() {
    return !!this.apiKey;
  }

  async generate(prompt, config = {}) {
    const apiKey = config.apiKey || this.apiKey;

    if (!apiKey) {
      throw new Error("Mistral API Key is missing");
    }

    try {
      const response = await axios.post(
        this.apiUrl,
        {
          model: config.model,
          messages: [{ role: "user", content: prompt }],
          temperature: config.temperature ?? 0.2,
          max_tokens: config.maxTokens ?? 8000,
          response_format: config.responseSchema ? { type: "json_object" } : undefined,
        },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
        }
      );

      const { content } = response.data.choices[0].message;
      // Reasoning models answer in parts: their thoughts, and then the text
      return Array.isArray(content) ? content.map((part) => (part.type === "text" ? part.text : "")).join("") : content;
    } catch (error) {
      logger.error(`Mistral API Error (${config.model}):`, error.response?.data || error.message);
      throw new Error(explain(error, config.model));
    }
  }

  /**
   * Mistral Embeddings (Optional)
   */
  async embed(text, config = {}) {
    const apiKey = config.apiKey || this.apiKey;
    try {
      const response = await axios.post(
        "https://api.mistral.ai/v1/embeddings",
        {
          model: config.model || "mistral-embed",
          input: [text],
        },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
        }
      );
      return response.data.data[0].embedding;
    } catch (error) {
      logger.error("Mistral Embedding Error:", error.response?.data || error.message);
      throw new Error(`Mistral embedding failed: ${error.message}`);
    }
  }
}

export const mistralProvider = new MistralProvider();
