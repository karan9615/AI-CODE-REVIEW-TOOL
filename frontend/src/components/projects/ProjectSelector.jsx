import React, { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { AppHeader } from "../common/AppHeader";
import { Alert } from "../common/Alert";
import { PageTitle } from "../common/PageTitle";
import { Button } from "../ui/Button";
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
    <div className="min-h-screen">
      <AppHeader onLogout={logout}>
        <p className="text-lg font-bold">GitLab AI Review</p>
      </AppHeader>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <PageTitle title="Choose a project" />

        <label htmlFor="project-search" className="label">
          Find a project
        </label>
        <input
          id="project-search"
          type="search"
          className="field mb-6 max-w-xl"
          placeholder="Project name"
          value={query}
          onChange={(e) => {
            typed.current = true;
            setQuery(e.target.value);
          }}
        />

        {error && (
          <div className="mb-6">
            <Alert
              action={
                <Button variant="secondary" size="sm" onClick={() => onSearch(query)}>
                  Try again
                </Button>
              }
            >
              Could not load projects. {error}
            </Alert>
          </div>
        )}

        {projects.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel">
            {projects.map((project) => (
              <li key={project.id}>
                <button
                  type="button"
                  onClick={() => setProject(project)}
                  className="flex w-full items-center gap-4 p-4 text-left hover:bg-sunken focus-visible:-outline-offset-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{project.name}</span>
                    <span className="block break-all text-sm text-muted">{project.path_with_namespace}</span>
                  </span>
                  {project.last_activity_at && (
                    <span className="hidden shrink-0 text-sm text-muted sm:block">Active {timeAgo(project.last_activity_at)}</span>
                  )}
                  <ChevronRight size={20} aria-hidden="true" className="shrink-0 text-control" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {loading && projects.length === 0 && <Loading>Loading projects</Loading>}

        {!loading && !error && projects.length === 0 && (
          <p className="max-w-prose py-10 text-muted">
            {query
              ? `No project matches “${query}”.`
              : "Your token has no projects. Check that you are a member of a GitLab project and that the token has the api scope."}
          </p>
        )}

        {hasMore && projects.length > 0 && (
          <Button variant="secondary" className="mt-4" isLoading={loading} onClick={onLoadMore}>
            Show more
          </Button>
        )}
      </main>
    </div>
  );
}
