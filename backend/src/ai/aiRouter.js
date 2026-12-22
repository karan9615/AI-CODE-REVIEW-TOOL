import { AIService } from "./AIService.js";
import { redactSecrets } from "../review/privacy.js";

/**
 * Run AI generation with specified model
 * @param {string} modelKey - The model key (e.g., "gpt-4", "gemini-pro")
 * @param {string} prompt - The prompt to send
 * @returns {Promise<string>} The generated response
 */
export async function runAI(modelKey, prompt, config = {}) {
  if (!prompt || typeof prompt !== "string") {
    throw new Error("Invalid AI prompt");
  }

  // Every prompt passes here, so no part of it can skip this
  return await AIService.generate(modelKey, redactSecrets(prompt), config);
}
