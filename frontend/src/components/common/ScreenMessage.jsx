import React from "react";
import { Alert } from "./Alert";
import { Button } from "../ui/Button";

/** For a screen that cannot be shown at all, with the ways out. */
export function LoadError({ what, error, onRetry, backTo, backLabel }) {
  const missing = error.status === 404 || error.status === 400;
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-[22px] font-semibold tracking-[-0.015em]">
        {missing ? "Not found" : "Something went wrong"}
      </h1>
      <Alert>
        {missing
          ? `This ${what} does not exist, or your token cannot see it.`
          : `Could not load this ${what}. ${error.message}`}
      </Alert>
      <div className="flex gap-2">
        {!missing && (
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )}
        <Button variant="secondary" to={backTo}>
          {backLabel}
        </Button>
      </div>
    </div>
  );
}
