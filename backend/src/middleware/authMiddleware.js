import envConfig from "../../config/envConfig.js";
import { readSession } from "../utils/session.js";

/**
 * Sets req.gitlab ({ token, url }) req.aiConfig and req.userId for signed-in users.
 * Scripts can send "Authorization: Bearer <token>" instead of a cookie, and
 * then use the first configured GitLab server.
 */
export const requireAuth = (req, res, next) => {
  const session = readSession(req);
  if (session) {
    req.gitlab = { token: session.token, url: session.gitlabUrl };
    req.aiConfig = session.aiConfig;
    req.userId = session.userId;
    return next();
  }

  const token = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (token) {
    req.gitlab = { token, url: envConfig.gitlabUrls[0] };
    return next();
  }

  return res.status(401).json({ error: "Sign in to continue." });
};
