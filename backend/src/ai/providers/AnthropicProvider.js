import axios from "axios";
import logger from "../../utils/logger.js";

/** What went wrong, and what the user can do about it. */
function explain(error) {
  const status = error.response?.status;
  const message = error.response?.data?.error?.message;
  if (status === 401) return "Anthropic did not accept this API key. Sign out and sign in with a working one.";
  if (status === 429) return "Your Anthropic limit is used up. Wait a minute, or raise it in the Claude Console.";
  if (status === 529) return "Claude is overloaded right now. Try again in a minute.";
  return message ? `Anthropic said: ${message}` : `Anthropic could not be reached: ${error.message}`;
}

const UNFINISHED = {
  refusal: "Claude declined to answer this request.",
  max_tokens: "Claude ran out of space before it finished. Try again, or choose another model.",
};

/** Anthropic Claude, through the Messages API */
class AnthropicProvider {
  constructor() {
    this.name = "Anthropic";
    this.apiKey = process.env.ANTHROPIC_API_KEY;
  }

  isAvailable() {
    return Boolean(this.apiKey);
  }

  async generate(prompt, { apiKey = null, model, maxTokens = 20_000, responseSchema } = {}) {
    let answer;
    try {
      const { data } = await axios.post(
        "https://api.anthropic.com/v1/messages",
        {
          model,
          max_tokens: maxTokens, // Claude's thinking counts too
          messages: [{ role: "user", content: prompt }],
          // No temperature: the API refuses it
          ...(responseSchema && { output_config: { format: { type: "json_schema", schema: responseSchema } } }),
        },
        {
          headers: { Authorization: `Bearer ${apiKey || this.apiKey}`, "anthropic-version": "2026-10-21" },
          timeout: 5 * 60_000,
        },
      );
      answer = data;
    } catch (error) {
      logger.error(`Anthropic API error (${model}):`, error.response?.data || error.message);
      throw new Error(explain(error));
    }

    // Anything else can be cut off or not match the schema
    if (answer.stop_reason !== "end_turn") {
      throw new Error(UNFINISHED[answer.stop_reason] || "Claude did not finish its answer. Try again.");
    }
    return answer.content.map((block) => (block.type === "text" ? block.text : "")).join("");
  }
}

export const anthropicProvider = new AnthropicProvider();
