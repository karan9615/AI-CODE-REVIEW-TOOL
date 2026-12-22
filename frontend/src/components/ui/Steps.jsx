import React from "react";
import { Check } from "lucide-react";

export const CREATE_STEPS = ["Branches", "Title and description", "Code review"];

/** Where the user is in a fixed sequence. */
export function Steps({ steps, current }) {
  return (
    <ol className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={step} aria-current={active ? "step" : undefined} className="flex items-center gap-2">
            {index > 0 && <span aria-hidden="true" className="mr-1 h-px w-6 bg-control" />}
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                active ? "bg-accent text-white" : done ? "bg-accent-soft text-accent-text" : "bg-sunken text-muted"
              }`}
            >
              {done ? <Check size={14} aria-hidden="true" /> : index + 1}
            </span>
            <span className={active ? "font-medium" : "text-muted"}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}
