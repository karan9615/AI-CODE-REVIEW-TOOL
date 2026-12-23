import { createHash } from "crypto";
import axios from "axios";
import { AppError } from "../utils/errors.js";

/**
 * Which models an API key can use, asked from the AI company itself. Each list
 * is reduced to current text models that can answer a review request.
 *
 * A listed model can still be refused: Mistral, for one, does not say which
 * ones the plan includes. The error of that request then explains it.
 */
const CACHE_MS = 10 * 60 * 1000;
const MAX_CACHED = 200;
const MIN_CONTEXT = 32_000; // A diff with its context does not fit in less
const cache = new Map();

const get = (url, headers) => axios.get(url, { headers, timeout: 15_000 }).then((response) => response.data);

const SOURCES = {
  google: {
    name: "Google",
    fetch: (key) =>
      get("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", { "x-goog-api-key": key }),
    read: ({ models = [] }) =>
      models.map((m) => ({
        id: m.name.replace("models/", ""),
        label: m.displayName,
        usable:
          /^models\/gemini-/.test(m.name) &&
          m.supportedGenerationMethods?.includes("generateContent") &&
          !/image|tts|audio|live|embedding|robotics|computer-use|-\d{3}$/.test(m.name) &&
          (m.inputTokenLimit ?? MIN_CONTEXT) >= MIN_CONTEXT,
      })),
  },
  mistral: {
    name: "Mistral",
    fetch: (key) => get("https://api.mistral.ai/v1/models", { Authorization: `Bearer ${key}` }),
    read: ({ data = [] }) => {
      const seen = new Set();
      // One model is listed under several names. "-latest" keeps working when a new version comes
      return [...data]
        .sort((a, b) => Number(b.id.endsWith("-latest")) - Number(a.id.endsWith("-latest")))
        .map((m) => {
          const names = [m.id, ...(m.aliases || [])];
          const repeated = names.some((name) => seen.has(name));
          names.forEach((name) => seen.add(name));
          return {
            id: m.id,
            label: m.id,
            usable:
              !repeated &&
              Boolean(m.capabilities?.completion_chat) &&
              !(Date.parse(m.deprecation) <= Date.now()) &&
              !/ocr|moderation|embed|voxtral|transcribe|tts|shieldstral/.test(m.id) &&
              (m.max_context_length ?? MIN_CONTEXT) >= MIN_CONTEXT,
          };
        });
    },
  },
  anthropic: {
    name: "Anthropic",
    fetch: (key) =>
      get("https://api.anthropic.com/v1/models?limit=1000", {
        Authorization: `Bearer ${key}`,
        "anthropic-version": "2026-10-21",
      }),
    read: ({ data = [] }) =>
      data.map((m) => ({
        id: m.id,
        label: m.display_name,
        usable:
          m.lifecycle !== "deprecated" &&
          m.capabilities?.structured_outputs?.supported !== false &&
          (m.max_input_tokens ?? MIN_CONTEXT) >= MIN_CONTEXT,
      })),
  },
  openai: {
    name: "OpenAI",
    fetch: (key) => get("https://api.openai.com/v1/models", { Authorization: `Bearer ${key}` }),
    // This list has names only, so the name has to tell. Dated copies of a model are left out
    read: ({ data = [] }) =>
      data.map(({ id }) => ({
        id,
        label: id,
        usable:
          /^(gpt-(4o|4\.1|[5-9])|o\d)/.test(id) &&
          !/audio|realtime|transcribe|tts|image|search|codex|deep-research|-pro|\d{4}-\d{2}-\d{2}/.test(id),
      })),
  },
};

export const isProvider = (provider) => Object.hasOwn(SOURCES, provider);

const isRejectedKey = ({ response }) =>
  response?.status === 401 ||
  // Google answers 400 for a wrong key
  (response?.status === 400 && /api[_ ]key/i.test(JSON.stringify(response.data)));

/**
 * @returns {Promise<{models: Array<{id, label}>, ids: Set<string>}>} `models`
 *   to offer, and the `ids` of everything the company listed
 */
export async function listModels(provider, apiKey) {
  const cacheKey = createHash("sha256").update(`${provider}\n${apiKey}`).digest("hex");
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.list;

  const source = SOURCES[provider];
  let entries;
  try {
    entries = source.read(await source.fetch(apiKey));
  } catch (error) {
    if (isRejectedKey(error)) {
      // Not 401: that would mean the GitLab token
      throw new AppError(`${source.name} did not accept your API key. Sign out, and sign in with a working one.`, 422);
    }
    throw new AppError(`${source.name} did not send its list of models. Try again in a minute.`, 502);
  }

  const list = {
    models: entries.filter((entry) => entry.usable).map(({ id, label }) => ({ id, label: label || id })),
    ids: new Set(entries.map((entry) => entry.id)),
  };
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value);
  cache.set(cacheKey, { at: Date.now(), list });
  return list;
}
