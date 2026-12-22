import React from "react";
import { ArrowLeft, ArrowRight, GitBranch } from "lucide-react";
import { Link } from "react-router-dom";

export function PageTitle({ title, children, backLabel, backTo, actions }) {
  return (
    <div className="mb-6">
      {backTo && (
        <Link
          to={backTo}
          className="-ml-2 mb-3 flex h-8 w-fit items-center gap-1.5 rounded-lg px-2 font-medium text-muted hover:bg-sunken hover:text-ink"
        >
          <ArrowLeft size={16} aria-hidden="true" /> {backLabel}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 max-w-3xl">
          <h1 className="break-words text-[22px] font-semibold leading-8 tracking-[-0.015em]">{title}</h1>
          {children && <div className="mt-1.5 text-muted">{children}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

const Branch = ({ children }) => (
  <span className="break-all rounded-md bg-sunken px-1.5 py-0.5 font-mono text-xs text-ink">{children}</span>
);

/** "!40  feature > main" */
export function BranchLine({ mr }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
      {mr.iid && <span className="font-medium tabular-nums">!{mr.iid}</span>}
      <GitBranch size={14} aria-hidden="true" />
      <Branch>{mr.source_branch}</Branch>
      <ArrowRight size={14} aria-hidden="true" />
      <span className="sr-only">into</span>
      <Branch>{mr.target_branch}</Branch>
    </p>
  );
}
