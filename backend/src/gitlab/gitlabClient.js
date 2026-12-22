import axios from "axios";

/** `auth` is { token, url }: the user's token and the GitLab server it belongs to. */
export const client = (auth) =>
  axios.create({
    baseURL: `${auth.url}/api/v4`,
    headers: { Authorization: `Bearer ${auth.token}` },
    timeout: 60_000,
  });
