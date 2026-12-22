import { useSyncExternalStore } from "react";
import axios from "axios";

/**
 * AI requests take minutes, so they live outside the components: opening
 * another screen does not stop them. One task per key.
 */
const IDLE = { status: "idle" };
const tasks = new Map();
const listeners = new Set();

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const set = (key, task) => {
  tasks.set(key, task);
  listeners.forEach((listener) => listener());
};

/** Resolves to true when the request succeeded. `onResult` runs even if the screen was left. */
export async function startTask(key, request, onResult) {
  tasks.get(key)?.controller?.abort();
  const controller = new AbortController();
  set(key, { status: "running", startedAt: Date.now(), controller });
  const isCurrent = () => tasks.get(key)?.controller === controller;

  try {
    const result = await request(controller.signal);
    if (!isCurrent()) return false;
    onResult(result);
    set(key, IDLE);
    return true;
  } catch (error) {
    if (isCurrent()) set(key, axios.isCancel(error) ? IDLE : { status: "error", error: error.message });
    return false;
  }
}

export function cancelTask(key) {
  tasks.get(key)?.controller?.abort();
  set(key, IDLE);
}

/** { status: "idle" | "running" | "error", startedAt, error } */
export const getTask = (key) => tasks.get(key) || IDLE;
export const useTask = (key) => useSyncExternalStore(subscribe, () => getTask(key));
