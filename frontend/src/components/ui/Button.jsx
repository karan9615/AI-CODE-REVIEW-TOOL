import React from "react";
import { Link } from "react-router-dom";
import { Spinner } from "./Spinner";

const VARIANTS = {
  primary: "bg-accent text-white shadow-sm hover:bg-accent-hover",
  soft: "bg-accent-soft text-accent-text hover:bg-accent/15",
  secondary: "border border-control bg-panel text-ink shadow-sm hover:bg-sunken",
  quiet: "text-muted hover:bg-sunken hover:text-ink",
};

const SIZES = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-[38px] px-4 text-sm",
};

/** A button, or a link styled as one: `to` stays in the app, `href` leaves it. */
export const Button = React.forwardRef(function Button(
  {
    children,
    variant = "primary",
    size = "md",
    className = "",
    disabled,
    isLoading,
    icon: Icon,
    href,
    to,
    state,
    ...props
  },
  ref,
) {
  const classes = `inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
  const content = (
    <>
      {isLoading ? <Spinner /> : Icon && <Icon size={16} aria-hidden="true" />}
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

  if (to && !disabled) {
    return (
      <Link ref={ref} to={to} state={state} className={classes} {...props}>
        {content}
      </Link>
    );
  }

  return (
    <button
      ref={ref}
      type="button"
      className={classes}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {content}
    </button>
  );
});
