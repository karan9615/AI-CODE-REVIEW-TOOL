import React, { useEffect, useState } from "react";
import { Logo } from "./AppShell";
import { Button } from "../ui/Button";

const elapsed = (since) => {
  const seconds = Math.max(0, Math.floor((Date.now() - since) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** Shows what is really known about a running AI request: that it runs, and for how long. */
export function AiProgress({ title, children, startedAt, onCancel }) {
  const [, tick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="card overflow-hidden">
      <div aria-hidden="true" className="h-1 overflow-hidden bg-accent-soft">
        <div className="busy h-full w-2/5 animate-slide rounded-full bg-accent" />
      </div>
      <div className="flex flex-col items-center px-6 py-14 text-center">
        <Logo className="mb-5 h-14 w-14 rounded-2xl" />
        <p role="status" className="text-lg font-semibold">
          {title}
        </p>
        <p className="mt-2 max-w-md leading-6 text-muted">{children}</p>
        <p className="mb-6 mt-5 rounded-full bg-sunken px-3 py-1 text-[13px] tabular-nums text-muted">
          Running for {elapsed(startedAt)}
        </p>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
