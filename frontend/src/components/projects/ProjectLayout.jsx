import React, { useMemo, useState } from "react";
import { BookOpen, GitPullRequest, Plus, Target } from "lucide-react";
import { Outlet, useOutletContext, useParams } from "react-router-dom";
import { AppShell } from "../common/AppShell";
import { LoadError } from "../common/ScreenMessage";
import { ProjectContextModal } from "./ProjectContextModal";
import { Loading } from "../ui/Spinner";
import { useRoot } from "../../hooks/useRoot";
import { useResource } from "../../hooks/useResource";
import { paths } from "../../utils/paths";
import { keys } from "../../utils/store";

/** Loads the project named in the URL and frames all of its screens. */
export function ProjectLayout() {
  const { projectId } = useParams();
  const { onLogout } = useRoot();
  const { data: project, error, retry } = useResource(keys.project(projectId), `/projects/${projectId}`);
  const [contextOpen, setContextOpen] = useState(false);

  const nav = useMemo(
    () => [
      { to: paths.mrs(projectId), label: "Merge requests", short: "MRs", icon: GitPullRequest },
      { to: paths.create(projectId), label: "New merge request", short: "New", icon: Plus },
      { label: "AI instructions", short: "Instructions", icon: BookOpen, onClick: () => setContextOpen(true) },
      { to: paths.accuracy(projectId), label: "Accuracy", icon: Target },
    ],
    [projectId],
  );

  return (
    <AppShell
      nav={project ? nav : []}
      project={project || { name: error ? "No project" : "Loading" }}
      onLogout={onLogout}
    >
      {error ? (
        <LoadError what="project" error={error} onRetry={retry} backTo={paths.projects} backLabel="All projects" />
      ) : project ? (
        <>
          <Outlet context={{ project }} key={project.id} />
          <ProjectContextModal isOpen={contextOpen} onClose={() => setContextOpen(false)} project={project} />
        </>
      ) : (
        <Loading>Opening the project</Loading>
      )}
    </AppShell>
  );
}

export const useProject = () => useOutletContext().project;
