import React from "react";
import { Search } from "lucide-react";

export function SearchField({ label, className = "", onChange, ...props }) {
  return (
    <div className={`relative ${className}`}>
      <Search
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
      />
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
