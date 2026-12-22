import React, { useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";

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
    <div className="flex flex-wrap items-start gap-4 rounded-lg border border-line bg-panel p-6">
      <Spinner className="mt-1 h-5 w-5 text-accent-text" />
      <div className="min-w-0 flex-1 basis-60">
        <p role="status" className="text-lg font-bold">
          {title}
        </p>
        <p className="mt-1 max-w-prose text-muted">{children}</p>
        <p className="mt-3 tabular-nums">
          <span className="text-muted">Running for</span> {elapsed(startedAt)}
        </p>
      </div>
      <Button variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}
