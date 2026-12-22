import { clearStore, read, write } from "./store";

/**
 * Which GitLab server this tab works with. Project and MR numbers repeat
 * between servers, so saved work must never carry over from one to another.
 */
export const GITLAB_COM = "https://gitlab.com";
export const SERVER_KEY = "gitlab_url"; // In localStorage: the last server signed in to

export const currentServer = () => read("server") || GITLAB_COM;

/** localStorage key for something kept per project. gitlab.com has no prefix, so older data still works. */
export const projectKey = (name, projectId) => {
  const server = currentServer();
  return `${name}_${server === GITLAB_COM ? "" : `${server}_`}${projectId}`;
};

/** Call when signed in. Drops unfinished work that belongs to another server. */
export function openServer(url) {
  if (url !== currentServer()) clearStore();
  write("server", url);
  try {
    localStorage.setItem(SERVER_KEY, url);
  } catch {
    // Storage is blocked: the first server is offered next time
  }
}

export function lastServer(urls) {
  try {
    const saved = localStorage.getItem(SERVER_KEY);
    if (urls.includes(saved)) return saved;
  } catch {
    // Storage is blocked
  }
  return urls[0];
}
