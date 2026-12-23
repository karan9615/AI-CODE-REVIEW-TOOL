/**
 * AI Provider Configuration
 *
 * This file defines all available AI providers and their models.
 * To add a new provider or model:
 * 1. Add the provider configuration here
 * 2. Create an adapter in src/ai/providers/
 * 3. The system will automatically pick it up
 */

export const AI_PROVIDERS = {
  openai: {
    name: "OpenAI",
    enabled: true,
    models: [
      // {
      //   key: "gpt-4",
      //   label: "GPT-4 (gpt-4) - Most Capable",
      //   provider: "openai",
      //   config: {
      //     model: "gpt-4",
      //     temperature: 0.2,
      //     maxTokens: 4000,
      //   },
      //   recommended: false,
      // },
      // {
      //   key: "gpt-4-turbo",
      //   label: "GPT-4 Turbo (gpt-4-turbo-preview) - Faster & Cheaper",
      //   provider: "openai",
      //   config: {
      //     model: "gpt-4-turbo-preview",
      //     temperature: 0.2,
      //     maxTokens: 4000,
      //   },
      //   recommended: false,
      // },
      // {
      //   key: "gpt-3.5-turbo",
      //   label: "GPT-3.5 Turbo (gpt-3.5-turbo) - Fast & Economical",
      //   provider: "openai",
      //   config: {
      //     model: "gpt-3.5-turbo",
      //     temperature: 0.2,
      //     maxTokens: 4000,
      //   },
      //   recommended: false,
      // },
    ],
  },
  google: {
    name: "Google",
    enabled: true,
    models: [
      {
        key: "gemini-2.5-pro",
        label: "Gemini 2.5 Pro (gemini-2.5-pro) - Adv Free Tier",
        provider: "google",
        config: {
          model: "gemini-2.5-pro",
          temperature: 0.2,
        },
        recommended: false,
      },
      {
        key: "gemini-2.5-flash",
        label: "Gemini 2.5 Flash (gemini-2.5-flash) - Free Tier Fast",
        provider: "google",
        config: {
          model: "gemini-2.5-flash",
          temperature: 0.2,
        },
        recommended: false,
      },
      {
        key: "gemini-2.5-flash-lite",
        label:
          "Gemini 2.5 Flash Lite (gemini-2.5-flash-lite) - Free Tier Lightweight",
        provider: "google",
        config: {
          model: "gemini-2.5-flash-lite",
          temperature: 0.2,
        },
        recommended: false,
      },
      {
        key: "gemini-3.8-flash",
        label: "Gemini 3.8 Flash (gemini-3.8-flash) - Balanced",
        provider: "google",
        config: {
          model: "gemini-3.8-flash",
          temperature: 0.2,
        },
        recommended: false,
      },
      {
        key: "gemini-3.5-flash-lite",
        label: "Gemini 3.5 Flash Lite (gemini-3.5-flash-lite) - Fast",
        provider: "google",
        config: {
          model: "gemini-3.5-flash-lite",
          temperature: 0.2,
        },
        recommended: false,
      },
      {
        key: "gemini-3.1-flash-lite",
        label: "Gemini 3.1 Flash Lite (gemini-3.1-flash-lite) - Lightweight",
        provider: "google",
        config: {
          model: "gemini-3.1-flash-lite",
          temperature: 0.2,
        },
        recommended: true,
      },
    ],
  },
  mistral: {
    name: "Mistral",
    enabled: true,
    models: [
      // First, because a free Mistral key can use it. Large and Small need a paid plan
      {
        key: "ministral-14b",
        label: "Ministral 14B (ministral-14b-latest) - Works on free plans",
        provider: "mistral",
        config: {
          model: "ministral-14b-latest",
          temperature: 0.2,
        },
        recommended: true,
      },
      {
        key: "mistral-large",
        label: "Mistral Large (mistral-large-latest) - Paid plans",
        provider: "mistral",
        config: {
          model: "mistral-large-latest",
          temperature: 0.2,
        },
        recommended: false,
      },
      {
        key: "mistral-small",
        label: "Mistral Small (mistral-small-latest) - Paid plans",
        provider: "mistral",
        config: {
          model: "mistral-small-latest",
          temperature: 0.2,
        },
        recommended: false,
      },
    ],
  },
  anthropic: {
    name: "Anthropic",
    enabled: true,
    models: [
      {
        key: "claude-sonnet-5-6",
        label: "Claude Sonnet 5.6 (claude-sonnet-5-6)",
        provider: "anthropic",
        config: { model: "claude-sonnet-5-6" },
        recommended: true,
      },
      {
        key: "claude-haiku-5-5",
        label: "Claude Haiku 5.5 (claude-haiku-5-5) - Cheapest",
        provider: "anthropic",
        config: { model: "claude-haiku-5-5" },
        recommended: false,
      },
    ],
  },
};

/**
 * Get all available models across all enabled providers
 * @returns {Array} Array of model configurations
 */
export function getAvailableModels() {
  const models = [];

  for (const [providerId, provider] of Object.entries(AI_PROVIDERS)) {
    if (provider.enabled) {
      for (const model of provider.models) {
        models.push({
          key: model.key,
          label: model.label,
          provider: model.provider,
          recommended: model.recommended || false,
          config: model.config,
        });
      }
    }
  }

  return models;
}

/** Key of a model that came from the AI company's own list, e.g. "mistral/ministral-14b-latest". */
export const listedKey = (provider, id) => `${provider}/${id}`;

function getListedModel(modelKey) {
  const [, provider, id] = String(modelKey).match(/^([a-z]+)\/([a-z0-9][\w.:-]{0,99})$/i) || [];
  if (!AI_PROVIDERS[provider] || id.includes("..")) return null;
  return { key: modelKey, label: id, provider, listed: true, config: { model: id, temperature: 0.2 } };
}

/**
 * Get model configuration by key
 * @param {string} modelKey - The model key (e.g., "gemini-3.1-flash-lite")
 * @returns {Object|null} Model configuration or null if not found
 */
export function getModelConfig(modelKey) {
  return getAvailableModels().find((m) => m.key === modelKey) || getListedModel(modelKey);
}
