import React from "react";
import { ArrowLeft } from "lucide-react";

/** Heading of a step inside a tab, with an optional way back. */
export function PageTitle({ title, children, backLabel, onBack }) {
  return (
    <div className="mb-6">
      {onBack && (
        <button type="button" onClick={onBack} className="-ml-2 mb-3 flex min-h-[36px] items-center gap-2 rounded-md px-2 font-semibold text-accent-text hover:bg-sunken">
          <ArrowLeft size={18} aria-hidden="true" /> {backLabel}
        </button>
      )}
      <h1 className="break-words text-2xl font-bold leading-tight">{title}</h1>
      {children && <div className="mt-1.5 text-muted">{children}</div>}
    </div>
  );
}

export function BranchLine({ mr }) {
  return (
    <p className="break-words">
      {mr.iid && <span className="mr-2 font-semibold text-ink">!{mr.iid}</span>}
      <span className="break-all font-mono text-sm">{mr.source_branch}</span> into <span className="break-all font-mono text-sm">{mr.target_branch}</span>
    </p>
  );
}
