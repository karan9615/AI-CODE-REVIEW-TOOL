import React, { useCallback, useState } from "react";
import { BookOpen, GitPullRequest, Plus } from "lucide-react";
import { AppShell } from "../common/AppShell";
import { CreateMR } from "../mergeRequests/CreateMR";
import { ReviewMRs } from "../mergeRequests/ReviewMRs";
import { ProjectContextModal } from "../projects/ProjectContextModal";

export function MainApp({ project, view, setView, onBack, logout }) {
  const [contextOpen, setContextOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshList = useCallback(() => setRefreshKey((n) => n + 1), []);

  const nav = [
    {
      id: "review",
      label: "Merge requests",
      icon: GitPullRequest,
      active: view === "review",
      onClick: () => setView("review"),
    },
    {
      id: "create",
      label: "New merge request",
      short: "New",
      icon: Plus,
      active: view === "create",
      onClick: () => setView("create"),
    },
    { id: "context", label: "AI instructions", icon: BookOpen, active: false, onClick: () => setContextOpen(true) },
  ];

  return (
    <AppShell nav={nav} project={project} onSwitchProject={onBack} onLogout={logout}>
      {/* Both views stay mounted, so switching never stops a running review */}
      <div hidden={view !== "review"}>
        <ReviewMRs project={project} refreshKey={refreshKey} onCreate={() => setView("create")} />
      </div>
      <div hidden={view !== "create"}>
        <CreateMR project={project} onCreated={refreshList} />
      </div>
      <ProjectContextModal isOpen={contextOpen} onClose={() => setContextOpen(false)} project={project} />
    </AppShell>
  );
}
