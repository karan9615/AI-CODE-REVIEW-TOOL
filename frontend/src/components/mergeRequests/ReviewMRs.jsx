import React, { useCallback, useEffect, useRef, useState } from "react";
import { RotateCw } from "lucide-react";
import { Alert } from "../common/Alert";
import { ModelSelect } from "../common/ModelSelect";
import { PageTitle } from "../common/PageTitle";
import { Button } from "../ui/Button";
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
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
      <div className="min-w-0 flex-1 basis-72">
        <a href={mr.web_url} target="_blank" rel="noopener noreferrer" className="break-words font-semibold hover:underline">
          <span className="mr-2 tabular-nums text-muted">!{mr.iid}</span>
          {mr.title}
        </a>
        <p className="mt-1 text-sm text-muted">
          <span className="break-all font-mono">{mr.source_branch}</span> into <span className="break-all font-mono">{mr.target_branch}</span>
        </p>
        <p className="mt-1 text-sm text-muted">
          {mr.author?.name && `By ${mr.author.name}, `}updated {timeAgo(mr.updated_at)}
          {mr.user_notes_count > 0 && `, ${plural(mr.user_notes_count, "comment")}`}
        </p>
        {waiting > 0 && <p className="mt-1.5 text-sm font-semibold text-accent-text">{plural(waiting, "finding")} waiting for you</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="quiet" disabled={!canRun} onClick={onRewrite}>
          Rewrite description
        </Button>
        <Button size="sm" variant={waiting > 0 ? "primary" : "secondary"} disabled={!canRun && waiting === 0} onClick={onReview}>
          {waiting > 0 ? "Continue review" : "Review code"}
        </Button>
      </div>
    </li>
  );
}

export function ReviewMRs({ project, refreshKey }) {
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
    return <ReviewSession key={session.mr.iid} project={project} mr={session.mr} backLabel="All merge requests" onBack={back} />;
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
      <PageTitle title="Open merge requests" />

      <div className="mb-5 grid items-end gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="mr-search" className="label">
            Find a merge request
          </label>
          <div className="flex gap-2">
            <input id="mr-search" type="search" className="field" placeholder="Title or description" value={query} onChange={(e) => setQuery(e.target.value)} />
            <Button variant="secondary" aria-label="Refresh the list" title="Refresh the list" icon={RotateCw} onClick={() => load(query)} />
          </div>
        </div>
        <ModelSelect />
      </div>

      {error && (
        <div className="mb-5">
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
        <p className="py-10 text-muted">
          {query ? `No open merge request matches “${query}”.` : "No open merge requests. Use “New merge request” to create one."}
        </p>
      )}

      {mrs.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line bg-panel" aria-busy={status === "loading"}>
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

      {nextPage && (
        <Button variant="secondary" className="mt-4" isLoading={status === "loading"} onClick={() => load(query, nextPage)}>
          Show more
        </Button>
      )}
    </div>
  );
}
