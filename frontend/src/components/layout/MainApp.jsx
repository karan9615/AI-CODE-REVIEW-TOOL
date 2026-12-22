import React, { useCallback, useState } from "react";
import { ArrowLeft, BookOpen } from "lucide-react";
import { AppHeader, IconButton } from "../common/AppHeader";
import { CreateMR } from "../mergeRequests/CreateMR";
import { ReviewMRs } from "../mergeRequests/ReviewMRs";
import { ProjectContextModal } from "../projects/ProjectContextModal";

const TABS = [
  { id: "review", label: "Review" },
  { id: "create", label: "New merge request" },
];

export function MainApp({ project, view, setView, onBack, logout }) {
  const [contextOpen, setContextOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshList = useCallback(() => setRefreshKey((n) => n + 1), []);

  const tabs = (
    <nav aria-label="Merge requests" className="flex">
      {TABS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-current={view === id ? "page" : undefined}
          onClick={() => setView(id)}
          className={`-mb-px min-h-[48px] flex-1 whitespace-nowrap border-b-[3px] px-4 font-semibold sm:min-h-[60px] sm:flex-none ${
            view === id ? "border-accent-text text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          {label}
        </button>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen">
      <AppHeader
        onLogout={logout}
        tabs={tabs}
        actions={<IconButton label="Instructions for the AI" icon={BookOpen} onClick={() => setContextOpen(true)} />}
      >
        <IconButton label="Back to projects" icon={ArrowLeft} onClick={onBack} className="-ml-2.5" />
        <p className="truncate text-lg font-bold">{project.name}</p>
      </AppHeader>

      {/* Both tabs stay mounted, so switching never stops a running review */}
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div hidden={view !== "review"}>
          <ReviewMRs project={project} refreshKey={refreshKey} />
        </div>
        <div hidden={view !== "create"}>
          <CreateMR project={project} onCreated={refreshList} />
        </div>
      </main>

      <ProjectContextModal isOpen={contextOpen} onClose={() => setContextOpen(false)} project={project} />
    </div>
  );
}
