import { anthropicProvider } from "./providers/AnthropicProvider.js";
import { openaiProvider } from "./providers/OpenAIProvider.js";
import { googleProvider } from "./providers/GoogleProvider.js";
import { huggingFaceProvider } from "./providers/HuggingFaceProvider.js";
import { mistralProvider } from "./providers/MistralProvider.js";
import envConfig from "../../config/envConfig.js";
import { isProvider, listModels } from "./modelCatalog.js";
import { getAvailableModels as getChosenModels, getModelConfig, listedKey } from "../config/aiConfig.js";
import { redactSecrets } from "../review/privacy.js";
import logger from "../utils/logger.js";

/**
 * Provider Registry
 * Maps provider names to their instances
 */
const PROVIDER_REGISTRY = {
  openai: openaiProvider,
  google: googleProvider,
  huggingface: huggingFaceProvider,
  mistral: mistralProvider,
  anthropic: anthropicProvider,
};

const SERVER_KEYS = {
  google: envConfig.geminiApiKey,
  mistral: process.env.MISTRAL_API_KEY,
  openai: envConfig.openApiKey,
  anthropic: process.env.ANTHROPIC_API_KEY,
};

/**
 * AI Service - Unified interface for all AI providers
 *
 * This service automatically routes requests to the correct provider
 * based on the model key. Adding new providers is as simple as:
 * 1. Creating a provider class in providers/
 * 2. Adding it to PROVIDER_REGISTRY
 * 3. Configuring it in aiConfig.js
 */
export class AIService {
  /**
   * Generate AI completion for any configured model
   * @param {string} modelKey - The model key (e.g., "gpt-4", "gemini-pro")
   * @param {string} prompt - The prompt to send
   * @param {Object} customConfig - Optional custom configuration to override defaults
   * @returns {Promise<string>} The generated response
   */
  static async generate(modelKey, prompt, customConfig = {}) {
    // Get model configuration
    const modelConfig = getModelConfig(modelKey);

    if (!modelConfig) {
      throw new Error(
        `Invalid model key: "${modelKey}". Please check available models in configuration.`,
      );
    }

    // Get the provider instance
    const provider = PROVIDER_REGISTRY[modelConfig.provider];

    if (!provider) {
      throw new Error(
        `Provider "${modelConfig.provider}" not found in registry. Please add it to PROVIDER_REGISTRY.`,
      );
    }

    // Check if provider is available (API key configured)
    // We allow proceeding if a custom apiKey is provided, even if the system-level key is missing
    if (!provider.isAvailable() && !customConfig.apiKey) {
      throw new Error(
        `Provider "${provider.name}" is not available. Please configure the required API key or provide a custom key.`,
      );
    }

    // Merge model config with custom config (custom config takes precedence)
    const finalConfig = {
      ...modelConfig.config,
      ...customConfig,
    };

    console.log(
      `🤖 Generating with ${provider.name} (${modelConfig.config.model})...`,
    );

    // Generate using the provider
    const rawResponse = await provider.generate(prompt, finalConfig);

    // If schema is provided, we guarantee an object response
    if (
      finalConfig.responseSchema ||
      finalConfig.responseMimeType === "application/json"
    ) {
      return this.parseStructuredOutput(rawResponse);
    }

    return rawResponse;
  }

  /**
   * Safe JSON parser for AI responses.
   * Handles markdown code blocks and common formatting issues.
   * @param {string} response - Raw AI response string
   * @returns {Object|Array} Parsed JSON
   */
  static parseStructuredOutput(response) {
    if (typeof response !== 'string') return response;

    try {
      // 1. Try direct parse
      return JSON.parse(response);
    } catch (e) {
      // 2. Try to extract JSON block using regex (handles markdown and extra text)
      const jsonRegex = /({[\s\S]*})|(\[[\s\S]*\])/;
      const match = response.match(jsonRegex);
      
      if (match) {
        try {
          const jsonStr = match[0];
          return JSON.parse(jsonStr);
        } catch (innerError) {
          // Fall through to cleaning logic
        }
      }

      // 3. Last ditch cleaning logic
      const clean = response
        .replace(/```json/g, "")
        .replace(/```/g, "")
        .trim();
      
      try {
        return JSON.parse(clean);
      } catch (error) {
        // Not the response itself: it quotes the code under review
        logger.error(`❌ Failed to parse AI JSON response (${response.length} characters)`);
        throw new Error("AI response was not valid JSON and could not be recovered.");
      }
    }
  }

  /**
   * Check if a specific model is available
   * @param {string} modelKey - The model key to check
   * @returns {boolean} True if model is available, false otherwise
   */
  static isModelAvailable(modelKey) {
    const modelConfig = getModelConfig(modelKey);
    if (!modelConfig) return false;

    const provider = PROVIDER_REGISTRY[modelConfig.provider];
    if (!provider) return false;

    return provider.isAvailable();
  }

  /**
   * The models this user can choose. With their own key: everything the AI
   * company lists for it. With the server's key: the models chosen in
   * aiConfig.js, because the owner of the server pays for them, without those
   * that the company no longer offers.
   *
   * @param {Object} own - { provider, apiKey } of the user, or null
   * @returns {Promise<Array>} [{key, label, provider, recommended}]
   */
  static async getAvailableModels(own = null) {
    const chosen = getChosenModels();

    if (own?.apiKey && isProvider(own.provider)) {
      const { models } = await listModels(own.provider, own.apiKey);
      const favourite = chosen.find((m) => m.provider === own.provider && m.recommended)?.config.model;
      return models
        .map(({ id, label }) => ({
          key: listedKey(own.provider, id),
          label,
          provider: own.provider,
          recommended: id === favourite,
        }))
        .sort((a, b) => Number(b.recommended) - Number(a.recommended));
    }

    const byProvider = await Promise.all(
      Object.entries(SERVER_KEYS).map(async ([provider, key]) => {
        const models = chosen.filter((m) => m.provider === provider);
        if (!key || models.length === 0) return [];
        try {
          const { ids } = await listModels(provider, key);
          const offered = models.filter((m) => ids.has(m.config.model));
          return offered.length > 0 ? offered : models;
        } catch (error) {
          logger.warn(`Cannot check the models of ${provider}: ${error.message}`);
          return models;
        }
      }),
    );
    return byProvider.flat();
  }

  /**
   * Generate embedding for text
   * @param {string} text - The text to embed
   * @param {string} providerKey - The provider key (e.g., "openai", "huggingface")
   * @param {Object} customConfig - Optional custom configuration
   * @returns {Promise<Array<number>>} The embedding vector
   */
  static async embed(text, providerKey = "huggingface", customConfig = {}) {
    const provider = PROVIDER_REGISTRY[providerKey];

    if (!provider) {
      throw new Error(`Provider "${providerKey}" not found in registry.`);
    }

    if (!provider.isAvailable() && !customConfig.apiKey) {
      throw new Error(`Provider "${provider.name}" is not available.`);
    }

    return await provider.embed(redactSecrets(text), customConfig);
  }
}

// Legacy export removed — use aiRouter.js runAI which correctly passes config (responseSchema, apiKey)
