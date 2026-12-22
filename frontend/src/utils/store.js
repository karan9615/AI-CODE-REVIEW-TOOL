import { useCallback, useSyncExternalStore } from "react";

/**
 * Small key-value store kept in sessionStorage, so unfinished work survives a
 * reload. Components that use a key re-render when anything writes to it.
 */
const PREFIX = "air:";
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
      value = JSON.parse(sessionStorage.getItem(PREFIX + key));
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
    if (value === null) sessionStorage.removeItem(PREFIX + key);
    else sessionStorage.setItem(PREFIX + key, JSON.stringify(value));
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
  } catch {
    // Nothing was stored
  }
}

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
