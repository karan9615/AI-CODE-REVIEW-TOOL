import React, { useState } from "react";
import { ScanSearch } from "lucide-react";
import { Alert } from "../common/Alert";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";
import { useModels } from "../../context/ModelsContext";
import { useReviewRequests } from "../../context/ReviewRequestsContext";
import { paths } from "../../utils/paths";
import { permissionStatus } from "../../utils/permission";
import { hasNewCommits, openCount } from "../../utils/review";
import { reviewTask } from "../../utils/reviewTask";
import { keys, useStored, write } from "../../utils/store";
import { useTask } from "../../utils/tasks";
import { plural, timeAgo } from "../../utils/text";

const FIRST = 5;

/** What the AI did with an MR, and what the user can do next. */
function describe({ mr, draft, task, permission, auto }) {
  if (task.status === "running") return { text: "Reviewing", action: "Show progress", running: true };
  if (task.status === "error") return { text: "The review failed", action: "See why", warn: true };
  if (draft) {
    const open = openCount(draft);
    if (hasNewCommits(draft, mr)) return { text: "New commits since your review", action: "Open", primary: true };
    if (open > 0)
      return { text: `${plural(open, "finding")} waiting for you`, action: "Continue review", primary: true };
    return { text: "Reviewed, nothing left to decide", action: "Show review" };
  }
  if (permission === "forbidden" || permission === "blocked") return { text: "AI is off for this project" };
  if (permission === "ask") return { text: "Needs your permission to use AI", action: "Decide", start: true };
  if (mr.draft) return { text: "Draft, not reviewed automatically", action: "Review code", start: true };
  return { text: auto ? "Next in line" : "Not reviewed yet", action: "Review code", start: true };
}

function RequestRow({ mr }) {
  const { project } = mr;
  const { chosen } = useModels();
  const { auto } = useReviewRequests();
  const [draft] = useStored(keys.review(project.id, mr.iid));
  const task = useTask(reviewTask(project.id, mr.iid));
  const state = describe({ mr, draft, task, auto, permission: permissionStatus(project, chosen) });

  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 sm:px-5">
      <div className="flex min-w-0 flex-1 basis-72 gap-3.5">
        <Avatar round name={mr.author?.name || "?"} src={mr.author?.avatar_url} className="mt-0.5 h-8 w-8 text-xs" />
        <div className="min-w-0">
          <p className="break-words font-semibold leading-6">{mr.title}</p>
          <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-muted">
            <span className="break-all">
              {project.path_with_namespace} !{mr.iid}
            </span>
            <span>Updated {timeAgo(mr.updated_at)}</span>
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span
          className={`flex items-center gap-1.5 text-[13px] font-medium ${state.warn ? "text-danger" : state.primary || state.running ? "text-accent-text" : "text-muted"}`}
        >
          {state.running && <Spinner className="h-3.5 w-3.5" />} {state.text}
        </span>
        {state.action && (
          <Button
            size="sm"
            variant={state.primary ? "primary" : "soft"}
            to={paths.review(project.id, mr.iid)}
            state={state.start ? { start: true } : undefined}
            aria-label={`${state.action}: ${mr.title}`}
            onClick={() => write(keys.mr(project.id, mr.iid), mr)}
          >
            {state.action}
          </Button>
        )}
      </div>
    </li>
  );
}

/** Every open MR that waits for this user's review, and the switch for automatic reviews. */
export function ReviewRequests() {
  const { requests, error, reload, auto, setAuto } = useReviewRequests();
  const [all, setAll] = useState(false);
  const shown = all ? requests : requests?.slice(0, FIRST);

  return (
    <section aria-labelledby="review-requests" className="mb-12">
      <h2 id="review-requests" className="text-lg font-semibold">
        Waiting for your review
      </h2>
      <div className="card mt-4 overflow-hidden">
        <div className="border-b border-line bg-sunken/50 px-4 py-3.5 sm:px-5">
          <label className="flex w-fit cursor-pointer items-center gap-2.5 font-medium">
            <input type="checkbox" className="check" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            Review automatically when someone adds me as a reviewer
          </label>
          <p className="ml-7 mt-1 max-w-prose text-[13px] leading-5 text-muted">
            Works while this app is open in a tab, in projects where you allowed AI. Findings wait for you here. Nothing
            is posted.
          </p>
        </div>

        {error && (
          <div className="p-4 sm:px-5">
            <Alert
              action={
                <Button variant="secondary" size="sm" onClick={reload}>
                  Try again
                </Button>
              }
            >
              Could not load your review requests. {error}
            </Alert>
          </div>
        )}
        {!requests && !error && (
          <p role="status" className="flex items-center gap-3 px-4 py-6 text-muted sm:px-5">
            <Spinner /> Looking for merge requests
          </p>
        )}
        {requests?.length === 0 && (
          <p className="flex items-center gap-3 px-4 py-6 text-muted sm:px-5">
            <ScanSearch size={18} aria-hidden="true" /> No open merge request has you as a reviewer.
          </p>
        )}
        {shown?.length > 0 && (
          <ul className="divide-y divide-line">
            {shown.map((mr) => (
              <RequestRow key={mr.id} mr={mr} />
            ))}
          </ul>
        )}
        {!all && requests?.length > FIRST && (
          <div className="border-t border-line p-2 text-center">
            <Button variant="quiet" size="sm" onClick={() => setAll(true)}>
              Show all {requests.length}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
