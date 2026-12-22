import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../utils/api";

/** `onAuthError` must be stable (useCallback), or projects reload on every render. */
export const useProjects = (isAuthenticated, onAuthError) => {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [nextPage, setNextPage] = useState(null);
  const search = useRef("");
  const latest = useRef(0);

  const load = useCallback(
    async (page) => {
      const request = ++latest.current;
      setLoading(true);
      setError(null);
      try {
        const { data, pagination } = await api("/projects", { page, per_page: 20, search: search.current }, "GET");
        if (request !== latest.current) return; // A newer search is running
        setProjects((previous) => (page > 1 ? [...previous, ...data] : data));
        setNextPage(Number(pagination.nextPage) || null);
      } catch (err) {
        if (request !== latest.current) return;
        if (err.message.includes("Unauthorized")) onAuthError();
        else setError(err.message);
      } finally {
        if (request === latest.current) setLoading(false);
      }
    },
    [onAuthError],
  );

  useEffect(() => {
    if (isAuthenticated) load(1);
  }, [isAuthenticated, load]);

  const handleSearch = useCallback(
    (query) => {
      search.current = query;
      load(1);
    },
    [load],
  );

  const handleLoadMore = useCallback(() => nextPage && load(nextPage), [nextPage, load]);

  return { projects, loading, error, hasMore: Boolean(nextPage), handleSearch, handleLoadMore };
};
