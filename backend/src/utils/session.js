import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "crypto";
import envConfig from "../../config/envConfig.js";

/**
 * The session cookie holds the user's GitLab token and AI key. cookie-session
 * only signs the cookie, so its content is encrypted here with AES-256-GCM.
 * There is no server-side store: any instance with the same SESSION_SECRET can
 * read the session, and nobody else can.
 */
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const key = Buffer.from(hkdfSync("sha256", envConfig.sessionSecret, "", "ai-review session v1", 32));

function encrypt(data) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const sealed = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString("base64url");
}

function decrypt(text) {
  const raw = Buffer.from(text, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12), { authTagLength: 16 });
  decipher.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8"));
}

/** Store { token, gitlabUrl, aiConfig } for this user. */
export function saveSession(req, data) {
  req.session = { data: encrypt({ ...data, expires: Date.now() + SESSION_MAX_AGE_MS }) };
}

/** The stored data, or null when signed out, expired, or not readable with our key. */
export function readSession(req) {
  if (!req.session?.data) return null;
  try {
    const data = decrypt(req.session.data);
    return data.expires > Date.now() ? data : null;
  } catch {
    return null;
  }
}
