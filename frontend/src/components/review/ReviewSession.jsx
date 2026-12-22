import React, { useEffect, useRef, useState } from "react";
import { RotateCw } from "lucide-react";
import { AiProgress } from "../common/AiProgress";
import { Alert } from "../common/Alert";
import { ModelSelect } from "../common/ModelSelect";
import { BranchLine, PageTitle } from "../common/PageTitle";
import { Button } from "../ui/Button";
import { FindingsReview } from "./FindingsReview";
import { useAiTask } from "../../hooks/useAiTask";
import { useModels } from "../../context/ModelsContext";
import { loadDraft, openCount, saveDraft } from "../../utils/reviewDraft";
import { reviewMR } from "../../utils/mrApi";
import { plural, timeAgo } from "../../utils/text";

/** Review one MR: run the AI, decide on each finding, post the chosen ones. */
export function ReviewSession({ project, mr, backLabel, onBack }) {
  const { model } = useModels();
  const task = useAiTask();
  const [draft, setDraft] = useState(() => loadDraft(project.id, mr.iid));
  const started = useRef(false);

  const update = (changes) =>
    setDraft((previous) => {
      const next = { ...previous, ...changes };
      saveDraft(project.id, mr.iid, next);
      return next;
    });

  const run = async () => {
    const review = await task.run((signal) => reviewMR(project.id, mr.iid, model, signal));
    if (review) update({ review, selected: [], edits: {}, results: {}, reviewedAt: new Date().toISOString() });
  };

  useEffect(() => {
    if (started.current || draft || !model) return;
    started.current = true;
    run();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rerun = () => {
    const undecided = openCount(draft);
    if (
      undecided > 0 &&
      !window.confirm(`Review again? A new review replaces the ${plural(undecided, "finding")} you have not posted, including your edits.`)
    ) {
      return;
    }
    run();
  };

  const running = task.status === "running";

  return (
    <div>
      <PageTitle title={mr.title} backLabel={backLabel} onBack={onBack}>
        <BranchLine mr={mr} />
        {draft?.review.jiraTicket && !running && <p>Checked against Jira ticket {draft.review.jiraTicket.key}</p>}
      </PageTitle>

      {running ? (
        <AiProgress title="Reviewing the code" startedAt={task.startedAt} onCancel={task.cancel}>
          The AI is reading the diff and the files it touches. Large merge requests can take a few minutes. You will see every finding here before anything goes to GitLab.
        </AiProgress>
      ) : (
        <>
          {task.status === "error" && (
            <div className="mb-6">
              <Alert>
                {task.error}
                {draft && " The findings below are from the earlier review."}
              </Alert>
            </div>
          )}
          {(!draft || task.status === "error") && (
            <div className="mb-8 flex flex-wrap items-end gap-3">
              <ModelSelect className="min-w-0 max-w-md flex-1 basis-64" />
              <Button onClick={run} disabled={!model}>
                {task.status === "error" ? "Try again" : "Start review"}
              </Button>
            </div>
          )}
          {draft && (
            <>
              {task.status !== "error" && (
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
                  <p className="text-muted">Reviewed {timeAgo(draft.reviewedAt)}</p>
                  <Button variant="secondary" size="sm" icon={RotateCw} onClick={rerun}>
                    Review again
                  </Button>
                </div>
              )}
              <FindingsReview project={project} mr={mr} draft={draft} onChange={update} onRerun={rerun} />
            </>
          )}
        </>
      )}
    </div>
  );
}
