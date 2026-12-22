import { randomBytes } from "crypto";
import dotenv from "dotenv";
dotenv.config();

const nodeEnv = process.env.NODE_ENV || "development";
const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(clientUrl);

/**
 * SESSION_SECRET protects users' GitLab tokens. A server that others can reach
 * must have its own; a local one gets a random secret that lasts until restart.
 */
function getSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (nodeEnv === "production" || !isLocal) {
    throw new Error(
      "SESSION_SECRET is not set. Create one with `openssl rand -hex 32` and add it to the server's environment variables.",
    );
  }
  console.warn("⚠️  SESSION_SECRET is not set. Using a random one, so everyone is signed out when the server restarts.");
  return randomBytes(32).toString("hex");
}

/**
 * GitLab servers that users may sign in to, from GITLAB_URL (comma separated).
 * It is a fixed list because this server sends requests to these addresses:
 * accepting any address from a user would open up the internal network.
 */
function getGitlabUrls() {
  const urls = (process.env.GITLAB_URL || "https://gitlab.com")
    .split(",")
    .map((url) => url.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  for (const url of urls) {
    if (!/^https?:\/\/[^\s/]+/.test(url)) {
      throw new Error(`GITLAB_URL contains "${url}", which is not a web address such as https://gitlab.example.com`);
    }
    if (url.startsWith("http://") && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)) {
      console.warn(`⚠️  ${url} does not use HTTPS, so GitLab tokens are sent to it unprotected.`);
    }
  }
  return [...new Set(urls)];
}

export default {
  openApiKey: process.env.OPENAI_API_KEY,
  geminiApiKey: process.env.GEMINI_API_KEY,
  huggingfaceApiKey: process.env.HUGGINGFACE_API_KEY,
  port: process.env.PORT || 3001,
  nodeEnv,
  clientUrl,
  isLocal,
  sessionSecret: getSessionSecret(),
  gitlabUrls: getGitlabUrls(),
  // Projects whose code must never go to an AI provider: IDs, project paths or group paths
  blockedProjects: (process.env.AI_BLOCKED_PROJECTS || "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase().replace(/^\/+|\/+$/g, ""))
    .filter(Boolean),
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY,
};
