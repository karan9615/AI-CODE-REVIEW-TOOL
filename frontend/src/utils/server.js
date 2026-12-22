import { clearStore, read, write } from "./store";

/**
 * Which GitLab server this tab works with. Project and MR numbers repeat
 * between servers, so saved work must never carry over from one to another.
 */
export const GITLAB_COM = "https://gitlab.com";
export const SERVER_KEY = "gitlab_url"; // In localStorage: the last server signed in to

const OWNER_KEY = "air-owner"; // In localStorage: whose saved work this is

const fromStorage = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Storage is blocked
  }
};

// All tabs share one session, so a new tab starts on the same server
export const currentServer = () => read("server") || fromStorage(SERVER_KEY) || GITLAB_COM;

/** localStorage key for something kept per project. gitlab.com has no prefix, so older data still works. */
export const projectKey = (name, projectId) => {
  const server = currentServer();
  return `${name}_${server === GITLAB_COM ? "" : `${server}_`}${projectId}`;
};

/** Call when signed in. Drops unfinished work that belongs to another server or user. */
export function openServer(url, userId) {
  const owner = fromStorage(OWNER_KEY);
  if (url !== currentServer() || (userId && owner && owner !== String(userId))) clearStore();
  write("server", url);
  try {
    localStorage.setItem(SERVER_KEY, url);
    if (userId) localStorage.setItem(OWNER_KEY, userId);
  } catch {
    // Storage is blocked: the first server is offered next time
  }
}

export function lastServer(urls) {
  const saved = fromStorage(SERVER_KEY);
  return urls.includes(saved) ? saved : urls[0];
}
