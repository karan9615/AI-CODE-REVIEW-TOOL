import React, { useId } from "react";

/** Native select, so keyboard, screen readers and phones all just work. */
export function Select({ label, value, onChange, options = [], hint, inline = false, className = "", ...props }) {
  const id = useId();
  return (
    <div className={`${inline ? "flex items-center gap-2.5" : ""} ${className}`}>
      <label htmlFor={id} className={inline ? "shrink-0 text-[13px] text-muted" : "label"}>
        {label}
      </label>
      <select
        id={id}
        className={`field ${inline ? "min-w-0 sm:w-72" : ""}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
