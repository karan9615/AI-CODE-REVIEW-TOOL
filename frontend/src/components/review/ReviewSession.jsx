import React, { useEffect, useRef } from "react";
import { CheckCircle2, ExternalLink, RotateCw, ScanSearch } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { AiProgress } from "../common/AiProgress";
import { Alert } from "../common/Alert";
import { AiPermission, SentTo } from "../common/AiPermission";
import { ModelSelect } from "../common/ModelSelect";
import { BranchLine, PageTitle } from "../common/PageTitle";
import { Button } from "../ui/Button";
import { FindingsReview } from "./FindingsReview";
import { useModels } from "../../context/ModelsContext";
import { useAiPermission } from "../../hooks/useAiPermission";
import { usePageTitle } from "../../hooks/usePageTitle";
import { earlierReview, hasNewCommits, mergeDraft, newDraft, openCount } from "../../utils/review";
import { reviewMR } from "../../utils/mrApi";
import { paths } from "../../utils/paths";
import { keys, read, useStored, write } from "../../utils/store";
import { cancelTask, startTask, useTask } from "../../utils/tasks";
import { plural, timeAgo } from "../../utils/text";

export const reviewTask = (projectId, mrIid) => `review:${projectId}:${mrIid}`;

/** "From the new commits: 2 findings. 3 are still open from before." */
function describeUpdate({ update: { added, kept, gone }, review }) {
  const whole =
    review.scope === "all" && "GitLab could not compare the two versions, so the AI reviewed everything again.";
  return [
    whole,
    `${plural(added, "new finding")}.`,
    kept > 0 && `${kept} still open from before.`,
    gone > 0 && `${gone} removed, because ${gone === 1 ? "its" : "their"} code changed.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Review one MR: run the AI, decide on each finding, post the chosen ones. */
export function ReviewSession({ project, mr }) {
  const { model } = useModels();
  const permission = useAiPermission(project);
  const canRun = Boolean(model) && permission.allowed;
  const navigate = useNavigate();
  const { state } = useLocation();
  const taskKey = reviewTask(project.id, mr.iid);
  const task = useTask(taskKey);
  const [draft, setDraft] = useStored(keys.review(project.id, mr.iid));
  const autoStarted = useRef(false);
  usePageTitle(`Review !${mr.iid} ${mr.title}`);

  const running = task.status === "running";
  const update = (changes) => setDraft((previous) => ({ ...previous, ...changes }));

  // `start` stays in the history entry while the AI runs, so a reload picks the
  // review up again. A link opened from elsewhere never starts a paid run.
  const setStart = (start) => navigate({ search: "" }, { replace: true, state: start ? { start } : null });

  const finish = (review, next) => {
    setDraft(next);
    // Commits pushed since this screen loaded are part of the review already
    const mrKey = keys.mr(project.id, mr.iid);
    if (review.headSha) write(mrKey, { ...(read(mrKey) || mr), sha: review.headSha });
  };

  const run = () => {
    setStart(true);
    startTask(
      taskKey,
      (signal) => reviewMR(project.id, mr.iid, model, signal),
      (review) => finish(review, newDraft(review, model)),
    );
  };

  const runNewCommits = () => {
    const earlier = earlierReview(draft);
    startTask(
      taskKey,
      (signal) => reviewMR(project.id, mr.iid, model, signal, earlier),
      (review) => finish(review, mergeDraft(draft, review, model)),
    );
  };

  const cancel = () => {
    cancelTask(taskKey);
    setStart(false);
  };

  useEffect(() => {
    if (autoStarted.current || !canRun || !state?.start || draft || task.status !== "idle") return;
    autoStarted.current = true;
    run();
  }, [canRun]); // eslint-disable-line react-hooks/exhaustive-deps

  const rerun = () => {
    const undecided = openCount(draft);
    if (
      undecided > 0 &&
      !window.confirm(
        `Review again? A new review replaces the ${plural(undecided, "finding")} you have not posted, including your edits.`,
      )
    ) {
      return;
    }
    run();
  };

  const showDraft = draft && !running;

  return (
    <div>
      <PageTitle
        title={mr.title}
        backLabel="All merge requests"
        backTo={paths.mrs(project.id) + (read(keys.listSearch(project.id)) || "")}
        actions={
          showDraft &&
          task.status !== "error" && (
            <Button variant="secondary" icon={RotateCw} onClick={rerun} disabled={!canRun}>
              Review again
            </Button>
          )
        }
      >
        <BranchLine mr={mr} />
        {showDraft && (
          <p className="mt-1.5 text-[13px]">
            Reviewed {timeAgo(draft.reviewedAt)}
            {draft.review.jiraTicket && `, checked against Jira ticket ${draft.review.jiraTicket.key}`}
          </p>
        )}
      </PageTitle>

      {running ? (
        <AiProgress title="Reviewing the code" startedAt={task.startedAt} onCancel={cancel}>
          The AI is reading the diff and the files it touches. Large merge requests can take a few minutes. You can open
          other screens meanwhile. Nothing goes to GitLab until you choose it.
        </AiProgress>
      ) : (
        <>
          {task.status === "error" && (
            <div className="mb-5">
              <Alert>
                {task.error}
                {draft && <p className="mt-1 text-muted">The findings below are from the earlier review.</p>}
              </Alert>
            </div>
          )}

          {!permission.allowed && (
            <div className="mb-8">
              <AiPermission project={project} permission={permission} />
            </div>
          )}

          {permission.allowed && (!draft || task.status === "error") && (
            <div className="card mb-8 max-w-3xl p-5 sm:p-6">
              {!draft && task.status !== "error" && (
                <div className="mb-5">
                  {state?.created && <CheckCircle2 size={28} aria-hidden="true" className="mb-3 text-ok" />}
                  <h2 className="text-lg font-semibold">
                    {state?.created ? `!${mr.iid} is open` : "Review this merge request"}
                  </h2>
                  <p className="mt-1.5 max-w-prose leading-6 text-muted">
                    The AI reads the diff and lists what it finds. You decide which findings are posted.
                  </p>
                </div>
              )}
              <ModelSelect />
              <div className="mt-3">
                <SentTo permission={permission} />
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button icon={ScanSearch} onClick={hasNewCommits(draft, mr) ? runNewCommits : run} disabled={!canRun}>
                  {task.status === "error" ? "Try again" : "Start review"}
                </Button>
                <Button variant="secondary" icon={ExternalLink} href={mr.web_url}>
                  Open in GitLab
                </Button>
              </div>
            </div>
          )}

          {draft && task.status !== "error" && hasNewCommits(draft, mr) && (
            <div className="mb-5">
              <Alert
                type="info"
                action={
                  <Button size="sm" icon={ScanSearch} onClick={runNewCommits} disabled={!canRun}>
                    Review new commits
                  </Button>
                }
              >
                This merge request has new commits. Review only what they changed. Findings you have not decided on
                stay.
              </Alert>
            </div>
          )}

          {draft?.update && !hasNewCommits(draft, mr) && <p className="mb-5 text-muted">{describeUpdate(draft)}</p>}

          {draft && <FindingsReview project={project} mr={mr} draft={draft} onChange={update} onRerun={rerun} />}
        </>
      )}
    </div>
  );
}
