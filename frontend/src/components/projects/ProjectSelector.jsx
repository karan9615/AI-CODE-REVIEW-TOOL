import React, { useEffect, useRef, useState } from "react";
import { FolderGit2 } from "lucide-react";
import { AppShell } from "../common/AppShell";
import { Alert } from "../common/Alert";
import { PageTitle } from "../common/PageTitle";
import { Button } from "../ui/Button";
import { Avatar } from "../ui/Avatar";
import { SearchField } from "../ui/SearchField";
import { Loading } from "../ui/Spinner";
import { timeAgo } from "../../utils/text";

export function ProjectSelector({ projects, loading, error, setProject, logout, onSearch, onLoadMore, hasMore }) {
  const [query, setQuery] = useState("");
  const typed = useRef(false);

  useEffect(() => {
    if (!typed.current) return undefined; // The first page is already loading
    const timer = setTimeout(() => onSearch(query), 300);
    return () => clearTimeout(timer);
  }, [query, onSearch]);

  return (
    <AppShell nav={[{ id: "projects", label: "Projects", icon: FolderGit2, active: true }]} onLogout={logout}>
      <PageTitle title="Projects">
        <p>Choose a project to review its merge requests or open a new one.</p>
      </PageTitle>

      <SearchField
        label="Find a project"
        placeholder="Find a project"
        className="mb-6 max-w-sm"
        value={query}
        onChange={(value) => {
          typed.current = true;
          setQuery(value);
        }}
      />

      {error && (
        <Alert
          action={
            <Button variant="secondary" size="sm" onClick={() => onSearch(query)}>
              Try again
            </Button>
          }
        >
          Could not load projects. {error}
        </Alert>
      )}

      {projects.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <li key={project.id}>
              <button
                type="button"
                onClick={() => setProject(project)}
                className="card flex h-full w-full items-start gap-3.5 p-4 text-left transition-colors hover:border-accent/50 hover:bg-accent-soft/40"
              >
                <Avatar name={project.name} className="h-10 w-10 text-sm" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[15px] font-semibold">{project.name}</span>
                  <span className="block truncate text-[13px] text-muted">{project.path_with_namespace}</span>
                  {project.last_activity_at && (
                    <span className="mt-2.5 block text-[13px] text-muted">
                      Active {timeAgo(project.last_activity_at)}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {loading && projects.length === 0 && <Loading>Loading projects</Loading>}

      {!loading && !error && projects.length === 0 && (
        <p className="card px-6 py-14 text-center text-muted">
          {query
            ? `No project matches “${query}”.`
            : "Your token has no projects. Check that you are a member of a GitLab project and that the token has the api scope."}
        </p>
      )}

      {hasMore && projects.length > 0 && (
        <div className="mt-6 text-center">
          <Button variant="secondary" isLoading={loading} onClick={onLoadMore}>
            Show more
          </Button>
        </div>
      )}
    </AppShell>
  );
}
