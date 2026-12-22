import React from "react";

export function Spinner({ className = "h-4 w-4" }) {
  return (
    <span
      aria-hidden="true"
      className={`busy inline-block shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
    />
  );
}

export function Loading({ children }) {
  return (
    <p role="status" className="flex items-center justify-center gap-3 px-6 py-16 text-muted">
      <Spinner /> {children}
    </p>
  );
}
