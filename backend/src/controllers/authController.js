import envConfig from "../../config/envConfig.js";
import { client } from "../gitlab/gitlabClient.js";
import { readSession, saveSession } from "../utils/session.js";

const loginError = (error, url) => {
  const status = error.response?.status;
  if (status === 401) return [401, "GitLab did not accept this token. Check that it is complete and has not expired."];
  if (status === 403) return [403, "This token cannot read your GitLab profile. Create one with the api scope."];
  return [502, `Could not reach ${url}. Try again, or ask your administrator to check the address.`];
};

/** Check the token with GitLab, then keep it in the encrypted session cookie. */
export const login = async (req, res) => {
  const { token, apiKey, provider, gitlabUrl = envConfig.gitlabUrls[0] } = req.body;

  if (!token || typeof token !== "string") {
    return res.status(400).json({ error: "Token is required" });
  }
  if (!envConfig.gitlabUrls.includes(gitlabUrl)) {
    return res.status(400).json({ error: "This GitLab server is not set up in the app." });
  }

  try {
    const { data: user } = await client({ token, url: gitlabUrl }).get("/user");
    saveSession(req, { token, gitlabUrl, userId: user.id, aiConfig: apiKey && provider ? { apiKey, provider } : null });
    console.log(`Signed in: user ${user.id} on ${gitlabUrl}`);
    return res.json({
      success: true,
      gitlabUrl,
      user: { id: user.id, username: user.username, name: user.name, avatar_url: user.avatar_url },
    });
  } catch (error) {
    // Only the status: the full error holds the token in its request headers
    console.warn(`Sign-in failed on ${gitlabUrl}: ${error.response?.status || error.code || error.message}`);
    const [status, message] = loginError(error, gitlabUrl);
    return res.status(status).json({ error: message });
  }
};

export const logout = (req, res) => {
  req.session = null; // Tells cookie-session to remove the cookie
  res.json({ success: true });
};

/** Whether the user is signed in, and which GitLab servers they can choose. */
export const checkAuth = (req, res) => {
  const session = readSession(req);
  res.json({
    authenticated: Boolean(session),
    gitlabUrl: session?.gitlabUrl || null,
    userId: session?.userId || null,
    gitlabUrls: envConfig.gitlabUrls,
  });
};
