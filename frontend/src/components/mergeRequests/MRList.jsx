import React, { useCallback, useEffect } from "react";
import { MessageSquare, PenLine, Plus, RotateCw, ScanSearch } from "lucide-react";
import { useLocation } from "react-router-dom";
import { Alert } from "../common/Alert";
import { ModelSelect } from "../common/ModelSelect";
import { BranchLine, PageTitle } from "../common/PageTitle";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { SearchField } from "../ui/SearchField";
import { Loading, Spinner } from "../ui/Spinner";
import { useProject } from "../projects/ProjectLayout";
import { reviewTask } from "../review/ReviewSession";
import { useModels } from "../../context/ModelsContext";
import { usePagedList } from "../../hooks/usePagedList";
import { usePageTitle } from "../../hooks/usePageTitle";
import { useUrlSearch } from "../../hooks/useUrlSearch";
import { api } from "../../utils/api";
import { paths } from "../../utils/paths";
import { hasNewCommits, openCount } from "../../utils/review";
import { keys, useStored, write } from "../../utils/store";
import { useTask } from "../../utils/tasks";
import { plural, timeAgo } from "../../utils/text";

function MRRow({ project, mr, canRun }) {
  const [draft] = useStored(keys.review(project.id, mr.iid));
  const reviewing = useTask(reviewTask(project.id, mr.iid)).status === "running";
  const waiting = openCount(draft);
  const remember = () => write(keys.mr(project.id, mr.iid), mr);

  let reviewLabel = "Review code";
  if (reviewing) reviewLabel = "Show progress";
  else if (waiting > 0) reviewLabel = "Continue review";
  else if (draft) reviewLabel = "Show review";

  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 transition-colors hover:bg-sunken/50">
      <div className="flex min-w-0 flex-1 basis-80 gap-3.5">
        <Avatar round name={mr.author?.name || "?"} src={mr.author?.avatar_url} className="mt-0.5 h-8 w-8 text-xs" />
        <div className="min-w-0">
          <a
            href={mr.web_url}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in GitLab"
            className="break-words text-[15px] font-semibold leading-6 hover:text-accent-text hover:underline"
          >
            {mr.title}
          </a>
          <div className="mt-1 text-[13px] text-muted">
            <BranchLine mr={mr} />
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
            {mr.author?.name && <span>{mr.author.name}</span>}
            <span>Updated {timeAgo(mr.updated_at)}</span>
            {mr.user_notes_count > 0 && (
              <span className="flex items-center gap-1.5">
                <MessageSquare size={14} aria-hidden="true" /> {plural(mr.user_notes_count, "comment")}
              </span>
            )}
            {reviewing && (
              <span className="flex items-center gap-1.5 font-medium text-accent-text">
                <Spinner className="h-3.5 w-3.5" /> Reviewing
              </span>
            )}
            {hasNewCommits(draft, mr) && !reviewing && (
              <span className="font-medium text-accent-text">New commits since your review</span>
            )}
            {waiting > 0 && !reviewing && (
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-text">
                {plural(waiting, "finding")} waiting for you
              </span>
            )}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="quiet"
          icon={PenLine}
          disabled={!canRun}
          to={paths.rewrite(project.id, mr.iid)}
          state={{ start: true }}
          onClick={remember}
        >
          Rewrite description
        </Button>
        <Button
          size="sm"
          variant={waiting > 0 && !reviewing ? "primary" : "soft"}
          icon={ScanSearch}
          disabled={!canRun && !draft}
          to={paths.review(project.id, mr.iid)}
          state={{ start: true }}
          onClick={remember}
        >
          {reviewLabel}
        </Button>
      </div>
    </li>
  );
}

export function MRList() {
  const project = useProject();
  const { model } = useModels();
  const { search } = useLocation();
  const { input, setInput, query } = useUrlSearch();
  const fetchPage = useCallback(
    (text, page) => api("/mrs", { projectId: project.id, search: text, page }),
    [project.id],
  );
  const { items, status, error, hasMore, reload, loadMore } = usePagedList(fetchPage, query);
  const loading = status === "loading";
  usePageTitle(`Merge requests in ${project.name}`);

  // So that "All merge requests" on the other screens returns to this search
  useEffect(() => write(keys.listSearch(project.id), search), [project.id, search]);

  return (
    <div>
      <PageTitle
        title="Merge requests"
        actions={
          // The top bar already has this on narrow screens
          <div className="hidden lg:block">
            <Button icon={Plus} to={paths.create(project.id)}>
              New merge request
            </Button>
          </div>
        }
      >
        <p>Open in {project.name}. AI comments are only posted after you approve them.</p>
      </PageTitle>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-3 sm:px-5">
          <div className="flex min-w-0 flex-1 basis-64 gap-2">
            <SearchField
              label="Find a merge request"
              placeholder="Title, description or !number"
              className="min-w-0 max-w-sm flex-1"
              value={input}
              onChange={setInput}
            />
            <Button
              variant="secondary"
              className="!px-2.5"
              aria-label="Refresh the list"
              title="Refresh the list"
              icon={RotateCw}
              isLoading={loading}
              onClick={reload}
            />
          </div>
          <ModelSelect inline className="w-full sm:w-auto" />
        </div>

        {error && (
          <div className="p-5">
            <Alert
              action={
                <Button variant="secondary" size="sm" onClick={reload}>
                  Try again
                </Button>
              }
            >
              Could not load merge requests. {error}
            </Alert>
          </div>
        )}

        {loading && items.length === 0 && <Loading>Loading merge requests</Loading>}

        {status === "ready" && items.length === 0 && (
          <p className="px-6 py-14 text-center text-muted">
            {query ? `No open merge request matches “${query}”.` : "No open merge requests. Create one to get started."}
          </p>
        )}

        {items.length > 0 && (
          <ul className="divide-y divide-line" aria-busy={loading}>
            {items.map((mr) => (
              <MRRow key={mr.iid} project={project} mr={mr} canRun={Boolean(model)} />
            ))}
          </ul>
        )}
      </div>

      {hasMore && items.length > 0 && (
        <div className="mt-5 text-center">
          <Button variant="secondary" isLoading={loading} onClick={loadMore}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}
