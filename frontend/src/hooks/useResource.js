import { useCallback, useEffect, useState } from "react";
import { api } from "../utils/api";
import { useStored } from "../utils/store";

/** Load one item by URL. A stored copy shows at once and is refreshed behind it. */
export function useResource(key, path) {
  const [data, setData] = useStored(key);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    const controller = new AbortController();
    setError(null);
    api(path, {}, "GET", { signal: controller.signal })
      .then(setData)
      .catch((err) => !controller.signal.aborted && setError(err));
    return () => controller.abort();
  }, [path, setData]);

  useEffect(() => load(), [load]);

  // "Not found" matters even with a stored copy; a network blip does not
  const failed = error && (!data || error.status === 404);
  return { data: failed ? null : data, error: failed ? error : null, retry: load };
}
