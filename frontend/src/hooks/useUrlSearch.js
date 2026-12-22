import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Search text kept in the URL as ?q=, so it survives reload, Back and sharing.
 * `input` follows the keyboard; `query` follows shortly after and drives requests.
 */
export function useUrlSearch() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const [input, setInput] = useState(query);
  const written = useRef(query);

  // The URL changed from outside, such as the Back button
  useEffect(() => {
    if (query === written.current) return;
    written.current = query;
    setInput(query);
  }, [query]);

  useEffect(() => {
    if (input === written.current) return undefined;
    const timer = setTimeout(() => {
      written.current = input;
      setParams(input ? { q: input } : {}, { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [input, setParams]);

  return { input, setInput, query };
}
