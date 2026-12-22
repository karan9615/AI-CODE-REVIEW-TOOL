import { errorMessage } from "../gitlab/gitlabService.js";

/** GitLab's own 4xx means something to the user; anything else is a 500. */
const statusOf = (error) => {
  if (error.statusCode) return error.statusCode;
  const status = error.response?.status;
  return status >= 400 && status < 500 ? status : 500;
};

/** Wrap a controller: send its result, or a JSON error the app can show. */
export const handle = (action, fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (error) {
    const status = statusOf(error);
    console.error(`${action} failed:`, error.response?.data || error.message);
    res.status(status).json({
      error: status === 401 ? "Your GitLab token has expired or was revoked. Sign in again." : errorMessage(error),
    });
  }
};
