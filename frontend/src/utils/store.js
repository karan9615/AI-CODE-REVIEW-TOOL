import { useCallback, useSyncExternalStore } from "react";

/**
 * Small key-value store, so unfinished work survives a reload. Components that
 * use a key re-render when anything writes to it.
 *
 * Reviews cost money, so they are kept in localStorage: they outlive the tab,
 * and other tabs see them. Everything else is in sessionStorage.
 */
const PREFIX = "air:";
const REVIEW = "review:";
const MAX_REVIEWS = 40;
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

const storageOf = (key) => (key.startsWith(REVIEW) ? localStorage : sessionStorage);
const storedKeys = (storage) => Object.keys(storage).filter((name) => name.startsWith(PREFIX));
const cache = new Map();
const listeners = new Set();

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function read(key) {
  if (!cache.has(key)) {
    let value = null;
    try {
      value = JSON.parse(storageOf(key).getItem(PREFIX + key));
    } catch {
      // Blocked or damaged storage counts as empty
    }
    cache.set(key, value);
  }
  return cache.get(key);
}

export function write(key, value) {
  cache.set(key, value);
  try {
    if (value === null) storageOf(key).removeItem(PREFIX + key);
    else storageOf(key).setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Full or blocked: still works until the page closes
  }
  listeners.forEach((listener) => listener());
}

/** Forget everything. Used on sign-out, because drafts contain source code. */
export function clearStore() {
  cache.clear();
  try {
    sessionStorage.clear();
    storedKeys(localStorage).forEach((name) => localStorage.removeItem(name));
  } catch {
    // Nothing was stored
  }
}

/** Reviews contain source code, so old ones do not stay on this computer. */
function removeOldReviews() {
  try {
    storedKeys(localStorage)
      .map((name) => ({ name, at: Date.parse(JSON.parse(localStorage.getItem(name))?.reviewedAt) || 0 }))
      .sort((a, b) => b.at - a.at)
      .forEach(({ name, at }, i) => {
        if (i >= MAX_REVIEWS || Date.now() - at > MAX_AGE_MS) localStorage.removeItem(name);
      });
  } catch {
    // Storage is blocked
  }
}
removeOldReviews();

// Another tab changed a review. A null name means that it cleared everything
window.addEventListener("storage", ({ key: name, storageArea }) => {
  if (storageArea !== localStorage || (name && !name.startsWith(PREFIX))) return;
  if (name) cache.delete(name.slice(PREFIX.length));
  else cache.clear();
  listeners.forEach((listener) => listener());
});

/** Like useState, but shared by key and kept across reloads. */
export function useStored(key) {
  const value = useSyncExternalStore(subscribe, () => read(key));
  const set = useCallback((next) => write(key, typeof next === "function" ? next(read(key)) : next), [key]);
  return [value, set];
}

export const keys = {
  project: (projectId) => `project:${projectId}`,
  mr: (projectId, mrIid) => `mr:${projectId}:${mrIid}`,
  listSearch: (projectId) => `list-search:${projectId}`,
  review: (projectId, mrIid) => `review:${projectId}:${mrIid}`,
  rewrite: (projectId, mrIid) => `rewrite:${projectId}:${mrIid}`,
  create: (projectId) => `create:${projectId}`,
};
