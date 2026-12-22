import React, { useEffect, useState } from "react";
import { AiProgress } from "../common/AiProgress";
import { Alert } from "../common/Alert";
import { ModelSelect } from "../common/ModelSelect";
import { BranchLine, PageTitle } from "../common/PageTitle";
import { Button } from "../ui/Button";
import { ContentEditor } from "./ContentEditor";
import { useAiTask } from "../../hooks/useAiTask";
import { useModels } from "../../context/ModelsContext";
import { useToast } from "../../context/ToastContext";
import { generateContent, updateContent } from "../../utils/mrApi";

/** Propose a new title and description for an MR, and save it once approved. */
export function RewriteSession({ project, mr, onBack, onSaved }) {
  const { model } = useModels();
  const task = useAiTask();
  const toast = useToast();
  const [proposal, setProposal] = useState(null);

  const run = async () => {
    const result = await task.run((signal) => generateContent(project.id, { mrIid: mr.iid }, model, signal));
    if (result) setProposal(result);
  };

  useEffect(() => {
    if (model) run();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (content) => {
    await updateContent(project.id, mr.iid, content);
    toast.success(`Saved the title and description of !${mr.iid}`);
    onSaved();
  };

  return (
    <div className="max-w-3xl">
      <PageTitle title={`Rewrite the description of !${mr.iid}`} backLabel="All merge requests" onBack={onBack}>
        <BranchLine mr={mr} />
      </PageTitle>

      {task.status === "running" ? (
        <AiProgress title="Writing a title and description" startedAt={task.startedAt} onCancel={task.cancel}>
          You can edit both before they are saved to GitLab.
        </AiProgress>
      ) : proposal ? (
        <ContentEditor
          initial={proposal}
          current={proposal.current}
          submitLabel="Save to GitLab"
          onSubmit={save}
          secondaryAction={
            <Button variant="quiet" onClick={onBack}>
              Keep the current one
            </Button>
          }
        />
      ) : (
        <div className="card space-y-5 p-5 sm:p-6">
          {task.status === "error" && <Alert>{task.error}</Alert>}
          <ModelSelect />
          <Button onClick={run} disabled={!model}>
            {task.status === "error" ? "Try again" : "Write a proposal"}
          </Button>
        </div>
      )}
    </div>
  );
}
