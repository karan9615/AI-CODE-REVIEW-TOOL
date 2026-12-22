import React from "react";
import { LogOut } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

export function IconButton({ label, icon: Icon, className = "", ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink ${className}`}
      {...props}
    >
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}

/** One header for every signed-in screen. */
export function AppHeader({ children, actions, tabs, onLogout }) {
  return (
    <header className="border-b border-line bg-panel">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 px-4 sm:px-6">
        <div className="flex min-h-[60px] min-w-0 flex-1 items-center gap-2">{children}</div>
        {tabs && <div className="order-last w-full sm:order-none sm:w-auto">{tabs}</div>}
        <div className="flex items-center">
          {actions}
          <ThemeToggle />
          <IconButton label="Sign out" icon={LogOut} onClick={onLogout} />
        </div>
      </div>
    </header>
  );
}
