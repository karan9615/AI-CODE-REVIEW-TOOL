import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

/**
 * Runs one cancellable AI request at a time.
 * state: { status: "idle" | "running" | "error", startedAt, error }
 */
export function useAiTask() {
  const [state, setState] = useState({ status: "idle" });
  const controller = useRef(null);

  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(async (request) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setState({ status: "running", startedAt: Date.now() });
    try {
      const result = await request(current.signal);
      setState({ status: "idle" });
      return result;
    } catch (err) {
      if (!axios.isCancel(err)) setState({ status: "error", error: err.message });
      return null;
    }
  }, []);

  const cancel = useCallback(() => {
    controller.current?.abort();
    setState({ status: "idle" });
  }, []);

  return { ...state, run, cancel };
}
