import React from "react";
import { Spinner } from "./Spinner";

const VARIANTS = {
  primary: "bg-accent text-white hover:bg-accent-hover",
  secondary: "border border-control bg-panel text-ink hover:bg-sunken",
  quiet: "text-ink hover:bg-sunken",
};

const SIZES = {
  sm: "min-h-[36px] px-3 text-sm",
  md: "min-h-[42px] px-4",
};

/** A button, or a link styled as one when `href` is given. */
export const Button = React.forwardRef(function Button(
  { children, variant = "primary", size = "md", className = "", disabled, isLoading, icon: Icon, href, ...props },
  ref,
) {
  const classes = `inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
  const content = (
    <>
      {isLoading ? <Spinner /> : Icon && <Icon size={size === "sm" ? 16 : 18} aria-hidden="true" />}
      {children}
    </>
  );

  if (href) {
    return (
      <a ref={ref} href={href} target="_blank" rel="noopener noreferrer" className={classes} {...props}>
        {content}
      </a>
    );
  }

  return (
    <button ref={ref} type="button" className={classes} disabled={disabled || isLoading} aria-busy={isLoading || undefined} {...props}>
      {content}
    </button>
  );
});
