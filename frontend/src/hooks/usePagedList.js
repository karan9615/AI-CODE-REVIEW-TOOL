import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A searchable list that loads page by page.
 * `fetchPage(query, page)` returns { data, pagination: { nextPage } }.
 */
export function usePagedList(fetchPage, query) {
  const [items, setItems] = useState([]);
  const [nextPage, setNextPage] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState(null);
  const latest = useRef(0);

  const load = useCallback(
    async (page) => {
      const request = ++latest.current;
      setStatus("loading");
      setError(null);
      try {
        const { data, pagination } = await fetchPage(query.trim(), page);
        if (request !== latest.current) return; // A newer request is running
        setItems((previous) => {
          if (page === 1) return data;
          // Items can move between pages while the user reads
          const seen = new Set(previous.map((item) => item.id));
          return [...previous, ...data.filter((item) => !seen.has(item.id))];
        });
        setNextPage(Number(pagination.nextPage) || null);
        setStatus("ready");
      } catch (err) {
        if (request !== latest.current) return;
        setError(err.message);
        setStatus("error");
      }
    },
    [fetchPage, query],
  );

  useEffect(() => {
    load(1);
    return () => {
      latest.current++; // Ignore answers that arrive after leaving
    };
  }, [load]);

  const reload = useCallback(() => load(1), [load]);
  const loadMore = useCallback(() => nextPage && load(nextPage), [load, nextPage]);

  return { items, status, error, hasMore: Boolean(nextPage), reload, loadMore };
}
