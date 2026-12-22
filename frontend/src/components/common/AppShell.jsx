import React from "react";
import { ChevronsUpDown, LogOut, Moon, Sun } from "lucide-react";
import { Avatar } from "../ui/Avatar";
import { useTheme } from "../../context/ThemeContext";

export function Logo({ className = "h-8 w-8" }) {
  return <img src="/logo.png" alt="" className={`shrink-0 rounded-lg ${className}`} />;
}

const itemClass = (active) =>
  `flex h-9 w-full items-center gap-3 rounded-lg px-3 text-left font-medium transition-colors ${
    active ? "bg-brand-raised text-white" : "text-brand-muted hover:bg-brand-raised hover:text-white"
  }`;

function BarButton({ label, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-brand-muted hover:bg-brand-raised hover:text-white"
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}

/**
 * Frame of every signed-in screen: a sidebar on wide screens, a top bar on
 * narrow ones. `nav` items are { id, label, icon, active, onClick }.
 */
export function AppShell({ nav, project, onSwitchProject, onLogout, children }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const themeLabel = isDark ? "Light theme" : "Dark theme";
  const ThemeIcon = isDark ? Sun : Moon;

  return (
    <div className="min-h-screen lg:pl-60">
      {/* Wide screens */}
      <aside
        aria-label="Sidebar"
        className="on-brand fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-brand-line bg-brand p-3 lg:flex"
      >
        <div className="flex items-center gap-2.5 px-2 pb-5 pt-2">
          <Logo />
          <span className="text-[15px] font-semibold text-white">GitLab AI Review</span>
        </div>

        {project && (
          <button
            type="button"
            onClick={onSwitchProject}
            className="mb-4 flex items-center gap-3 rounded-lg border border-brand-line bg-brand-raised p-2.5 text-left hover:border-brand-muted/50"
          >
            <Avatar name={project.name} className="h-8 w-8 text-xs" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-white">{project.name}</span>
              <span className="block text-xs text-brand-muted">Switch project</span>
            </span>
            <ChevronsUpDown size={16} aria-hidden="true" className="shrink-0 text-brand-muted" />
          </button>
        )}

        <nav aria-label="Main" className="space-y-1">
          {nav.map(({ id, label, icon: Icon, active, onClick }) => (
            <button
              key={id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={onClick}
              className={itemClass(active)}
            >
              <Icon size={18} aria-hidden="true" /> {label}
            </button>
          ))}
        </nav>

        <div className="mt-auto space-y-1 border-t border-brand-line pt-3">
          <button type="button" onClick={toggleTheme} className={itemClass(false)}>
            <ThemeIcon size={18} aria-hidden="true" /> {themeLabel}
          </button>
          <button type="button" onClick={onLogout} className={itemClass(false)}>
            <LogOut size={18} aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>

      {/* Narrow screens */}
      <header className="on-brand bg-brand lg:hidden">
        <div className="flex h-14 items-center gap-2 px-4">
          <Logo />
          {project ? (
            <button
              type="button"
              onClick={onSwitchProject}
              aria-label={`${project.name}, switch project`}
              className="flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 font-medium text-white hover:bg-brand-raised"
            >
              <span className="truncate">{project.name}</span>
              <ChevronsUpDown size={16} aria-hidden="true" className="shrink-0 text-brand-muted" />
            </button>
          ) : (
            <span className="px-1 font-semibold text-white">GitLab AI Review</span>
          )}
          <span className="ml-auto flex">
            <BarButton label={themeLabel} icon={ThemeIcon} onClick={toggleTheme} />
            <BarButton label="Sign out" icon={LogOut} onClick={onLogout} />
          </span>
        </div>
        {project && (
          <nav aria-label="Main" className="flex overflow-x-auto border-t border-brand-line px-2">
            {nav.map(({ id, short, label, icon: Icon, active, onClick }) => (
              <button
                key={id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={onClick}
                className={`flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap border-b-2 px-2 text-[13px] font-medium focus-visible:-outline-offset-2 ${
                  active ? "border-white text-white" : "border-transparent text-brand-muted"
                }`}
              >
                <Icon size={16} aria-hidden="true" /> {short || label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">{children}</main>
    </div>
  );
}
