import React, { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquare, PenLine, Plus, RotateCw, ScanSearch } from "lucide-react";
import { Alert } from "../common/Alert";
import { ModelSelect } from "../common/ModelSelect";
import { BranchLine, PageTitle } from "../common/PageTitle";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { SearchField } from "../ui/SearchField";
import { Loading } from "../ui/Spinner";
import { ReviewSession } from "../review/ReviewSession";
import { RewriteSession } from "./RewriteSession";
import { api } from "../../utils/api";
import { loadDraft, openCount } from "../../utils/reviewDraft";
import { plural, timeAgo } from "../../utils/text";
import { useModels } from "../../context/ModelsContext";

function MRRow({ project, mr, canRun, onReview, onRewrite }) {
  const waiting = openCount(loadDraft(project.id, mr.iid));
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 transition-colors hover:bg-sunken/50">
      <div className="flex min-w-0 flex-1 basis-80 gap-3.5">
        <Avatar round name={mr.author?.name || "?"} src={mr.author?.avatar_url} className="mt-0.5 h-8 w-8 text-xs" />
        <div className="min-w-0">
          <a
            href={mr.web_url}
            target="_blank"
            rel="noopener noreferrer"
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
            {waiting > 0 && (
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-text">
                {plural(waiting, "finding")} waiting for you
              </span>
            )}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="quiet" icon={PenLine} disabled={!canRun} onClick={onRewrite}>
          Rewrite description
        </Button>
        <Button
          size="sm"
          variant={waiting > 0 ? "primary" : "soft"}
          icon={ScanSearch}
          disabled={!canRun && waiting === 0}
          onClick={onReview}
        >
          {waiting > 0 ? "Continue review" : "Review code"}
        </Button>
      </div>
    </li>
  );
}

export function ReviewMRs({ project, refreshKey, onCreate }) {
  const { model } = useModels();
  const [list, setList] = useState({ mrs: [], nextPage: null, status: "loading", error: null });
  const [query, setQuery] = useState("");
  const [session, setSession] = useState(null); // { type: "review" | "rewrite", mr }
  const latest = useRef(0);

  const load = useCallback(
    async (search, page = 1) => {
      const request = ++latest.current;
      setList((previous) => ({ ...previous, status: "loading", error: null }));
      try {
        const { data, pagination } = await api("/mrs", { projectId: project.id, search, page });
        if (request !== latest.current) return;
        setList((previous) => ({
          mrs: page > 1 ? [...previous.mrs, ...data] : data,
          nextPage: Number(pagination.nextPage) || null,
          status: "ready",
          error: null,
        }));
      } catch (err) {
        if (request === latest.current) setList((previous) => ({ ...previous, status: "error", error: err.message }));
      }
    },
    [project.id],
  );

  useEffect(() => {
    const timer = setTimeout(() => load(query), query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [query, load, refreshKey]);

  const back = () => setSession(null);

  if (session?.type === "review") {
    return (
      <ReviewSession
        key={session.mr.iid}
        project={project}
        mr={session.mr}
        backLabel="All merge requests"
        onBack={back}
      />
    );
  }
  if (session?.type === "rewrite") {
    return (
      <RewriteSession
        project={project}
        mr={session.mr}
        onBack={back}
        onSaved={() => {
          back();
          load(query);
        }}
      />
    );
  }

  const { mrs, nextPage, status, error } = list;
  const firstLoad = status === "loading" && mrs.length === 0;

  return (
    <div>
      <PageTitle
        title="Merge requests"
        actions={
          // The top bar already has this on narrow screens
          <div className="hidden lg:block">
            <Button icon={Plus} onClick={onCreate}>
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
              placeholder="Find by title or description"
              className="min-w-0 max-w-sm flex-1"
              value={query}
              onChange={setQuery}
            />
            <Button
              variant="secondary"
              className="!px-2.5"
              aria-label="Refresh the list"
              title="Refresh the list"
              icon={RotateCw}
              onClick={() => load(query)}
            />
          </div>
          <ModelSelect inline className="w-full sm:w-auto" />
        </div>

        {error && (
          <div className="p-5">
            <Alert
              action={
                <Button variant="secondary" size="sm" onClick={() => load(query)}>
                  Try again
                </Button>
              }
            >
              Could not load merge requests. {error}
            </Alert>
          </div>
        )}

        {firstLoad && <Loading>Loading merge requests</Loading>}

        {status === "ready" && mrs.length === 0 && (
          <p className="px-6 py-14 text-center text-muted">
            {query ? `No open merge request matches “${query}”.` : "No open merge requests. Create one to get started."}
          </p>
        )}

        {mrs.length > 0 && (
          <ul className="divide-y divide-line" aria-busy={status === "loading"}>
            {mrs.map((mr) => (
              <MRRow
                key={mr.iid}
                project={project}
                mr={mr}
                canRun={Boolean(model)}
                onReview={() => setSession({ type: "review", mr })}
                onRewrite={() => setSession({ type: "rewrite", mr })}
              />
            ))}
          </ul>
        )}
      </div>

      {nextPage && (
        <div className="mt-5 text-center">
          <Button variant="secondary" isLoading={status === "loading"} onClick={() => load(query, nextPage)}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}
