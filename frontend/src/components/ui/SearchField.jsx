import React from "react";
import { Search } from "lucide-react";
import { Spinner } from "./Spinner";

export function SearchField({ label, className = "", busy = false, onChange, ...props }) {
  return (
    <div className={`relative ${className}`}>
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">
        {busy ? <Spinner /> : <Search size={16} aria-hidden="true" />}
      </span>
      <input
        type="search"
        aria-label={label}
        className="field pl-9"
        onChange={(e) => onChange(e.target.value)}
        {...props}
      />
    </div>
  );
}
