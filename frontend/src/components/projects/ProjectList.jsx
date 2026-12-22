import React from "react";
import { FolderGit2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Alert } from "../common/Alert";
import { AppShell } from "../common/AppShell";
import { PageTitle } from "../common/PageTitle";
import { ReviewRequests } from "./ReviewRequests";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { SearchField } from "../ui/SearchField";
import { Loading } from "../ui/Spinner";
import { useRoot } from "../../hooks/useRoot";
import { usePagedList } from "../../hooks/usePagedList";
import { usePageTitle } from "../../hooks/usePageTitle";
import { useUrlSearch } from "../../hooks/useUrlSearch";
import { api } from "../../utils/api";
import { paths } from "../../utils/paths";
import { keys, write } from "../../utils/store";
import { timeAgo } from "../../utils/text";

const NAV = [{ to: paths.projects, label: "Projects", icon: FolderGit2 }];

const fetchPage = (search, page) => api("/projects", { page, per_page: 21, search }, "GET");

export function ProjectList() {
  const { onLogout } = useRoot();
  const { input, setInput, query } = useUrlSearch();
  const { items, status, error, hasMore, reload, loadMore } = usePagedList(fetchPage, query);
  usePageTitle("Projects");

  return (
    <AppShell nav={NAV} onLogout={onLogout}>
      <ReviewRequests />

      <PageTitle title="Projects">
        <p>Choose a project to review its merge requests or open a new one.</p>
      </PageTitle>

      <SearchField
        label="Find a project"
        placeholder="Find a project"
        className="mb-6 max-w-sm"
        value={input}
        onChange={setInput}
        busy={status === "loading" && items.length > 0}
      />

      {error && (
        <div className="mb-6">
          <Alert
            action={
              <Button variant="secondary" size="sm" onClick={reload}>
                Try again
              </Button>
            }
          >
            Could not load projects. {error}
          </Alert>
        </div>
      )}

      {items.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy={status === "loading"}>
          {items.map((project) => (
            <li key={project.id}>
              <Link
                to={paths.mrs(project.id)}
                onClick={() => write(keys.project(project.id), project)}
                className="card flex h-full w-full items-start gap-3.5 p-4 transition-colors hover:border-accent/50 hover:bg-accent-soft/40"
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
              </Link>
            </li>
          ))}
        </ul>
      )}

      {status === "loading" && items.length === 0 && <Loading>Loading projects</Loading>}

      {status === "ready" && items.length === 0 && (
        <p className="card px-6 py-14 text-center text-muted">
          {query
            ? `No project matches “${query}”.`
            : "Your token has no projects. Check that you are a member of a GitLab project and that the token has the api scope."}
        </p>
      )}

      {hasMore && items.length > 0 && (
        <div className="mt-6 text-center">
          <Button variant="secondary" isLoading={status === "loading"} onClick={loadMore}>
            Show more
          </Button>
        </div>
      )}
    </AppShell>
  );
}
