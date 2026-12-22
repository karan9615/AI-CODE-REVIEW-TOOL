import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";

/**
 * Searchable select for long remote lists.
 * `value` is the chosen option ({ value, label }) or null.
 */
export function Combobox({ label, value, onChange, loadOptions, placeholder = "Search", optional = false }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [state, setState] = useState("idle"); // idle | loading | error
  const [active, setActive] = useState(0);
  const latestRequest = useRef(0);
  const rootRef = useRef(null);
  const listRef = useRef(null);

  const load = useCallback(
    async (search, pageNumber) => {
      const request = ++latestRequest.current;
      setState("loading");
      try {
        const result = await loadOptions(search, pageNumber);
        if (request !== latestRequest.current) return; // A newer search is running
        setOptions((previous) => (pageNumber > 1 ? [...previous, ...result.options] : result.options));
        setHasMore(result.hasMore);
        setPage(pageNumber);
        if (pageNumber === 1) setActive(0);
        setState("idle");
      } catch {
        if (request === latestRequest.current) setState("error");
      }
    },
    [loadOptions],
  );

  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => load(query, 1), query ? 250 : 0);
    return () => clearTimeout(timer);
  }, [open, query, load]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  const choose = (option) => {
    onChange(option);
    close();
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => Math.min(Math.max(index + step, 0), Math.max(options.length - 1, 0)));
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (options[active] && state !== "loading") choose(options[active]);
    }
    return undefined;
  };

  const handleScroll = ({ target }) => {
    const nearEnd = target.scrollHeight - target.scrollTop <= target.clientHeight + 40;
    if (nearEnd && hasMore && state === "idle") load(query, page + 1);
  };

  return (
    <div ref={rootRef} onBlur={(e) => !rootRef.current.contains(e.relatedTarget) && close()}>
      <label htmlFor={id} className="label">
        {label} {optional && <span className="font-normal text-muted">(optional)</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? `${id}-${active}` : undefined}
          autoComplete="off"
          className="field pr-9"
          placeholder={value ? value.label : placeholder}
          value={open ? query : value?.label || ""}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onKeyDown={handleKeyDown}
        />
        {optional && value ? (
          <button
            type="button"
            aria-label={`Clear ${label.toLowerCase()}`}
            className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted hover:text-ink"
            onClick={() => onChange(null)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        ) : (
          <ChevronDown
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted"
          />
        )}

        {open && (
          <ul
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            tabIndex={-1}
            onScroll={handleScroll}
            onMouseDown={(e) => e.preventDefault()}
            className="absolute z-20 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-line bg-panel p-1 shadow-float"
          >
            {options.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-${index}`}
                role="option"
                aria-selected={option.value === value?.value}
                data-active={index === active}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(option)}
                className={`cursor-pointer truncate rounded-lg px-2.5 py-2 ${index === active ? "bg-sunken" : ""} ${
                  option.value === value?.value ? "font-medium text-accent-text" : ""
                }`}
              >
                {option.label}
              </li>
            ))}
            {state !== "idle" || options.length === 0 ? (
              <li role="presentation" className="px-2.5 py-2 text-muted">
                {state === "loading"
                  ? "Loading"
                  : state === "error"
                    ? "Could not load the list. Type to try again."
                    : "No matches"}
              </li>
            ) : null}
          </ul>
        )}
      </div>
    </div>
  );
}
