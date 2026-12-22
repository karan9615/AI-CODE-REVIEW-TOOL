import React, { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AiProgress } from "../common/AiProgress";
import { Alert } from "../common/Alert";
import { AiPermission, SentTo } from "../common/AiPermission";
import { ModelSelect } from "../common/ModelSelect";
import { BranchLine, PageTitle } from "../common/PageTitle";
import { Button } from "../ui/Button";
import { ContentEditor } from "./ContentEditor";
import { useModels } from "../../context/ModelsContext";
import { useToast } from "../../context/ToastContext";
import { useAiPermission } from "../../hooks/useAiPermission";
import { usePageTitle } from "../../hooks/usePageTitle";
import { generateContent, updateContent } from "../../utils/mrApi";
import { paths } from "../../utils/paths";
import { keys, read, useStored, write } from "../../utils/store";
import { cancelTask, startTask, useTask } from "../../utils/tasks";

/** Propose a new title and description for an MR, and save it once approved. */
export function RewriteSession({ project, mr }) {
  const { model } = useModels();
  const permission = useAiPermission(project);
  const canRun = Boolean(model) && permission.allowed;
  const navigate = useNavigate();
  const { state } = useLocation();
  const toast = useToast();
  const taskKey = `rewrite:${project.id}:${mr.iid}`;
  const task = useTask(taskKey);
  const [proposal, setProposal] = useStored(keys.rewrite(project.id, mr.iid));
  const autoStarted = useRef(false);
  const listPath = paths.mrs(project.id) + (read(keys.listSearch(project.id)) || "");
  usePageTitle(`Rewrite !${mr.iid}`);

  const setStart = (start) => navigate(".", { replace: true, state: start ? { start } : null });

  const run = () => {
    setStart(true);
    startTask(taskKey, (signal) => generateContent(project.id, { mrIid: mr.iid }, model, signal), setProposal);
  };

  useEffect(() => {
    if (autoStarted.current || !canRun || !state?.start || proposal || task.status !== "idle") return;
    autoStarted.current = true;
    run();
  }, [canRun]); // eslint-disable-line react-hooks/exhaustive-deps

  const leave = () => {
    navigate(listPath);
    setProposal(null);
  };

  const save = async (content) => {
    await updateContent(project.id, mr.iid, content);
    write(keys.mr(project.id, mr.iid), { ...mr, ...content });
    toast.success(`Saved the title and description of !${mr.iid}`);
    leave();
  };

  return (
    <div className="max-w-3xl">
      <PageTitle title={`Rewrite the description of !${mr.iid}`} backLabel="All merge requests" backTo={listPath}>
        <p className="mb-1.5">{mr.title}</p>
        <BranchLine mr={mr} />
      </PageTitle>

      {task.status === "running" ? (
        <AiProgress
          title="Writing a title and description"
          startedAt={task.startedAt}
          onCancel={() => {
            cancelTask(taskKey);
            setStart(false);
          }}
        >
          You can edit both before they are saved to GitLab.
        </AiProgress>
      ) : proposal ? (
        <ContentEditor
          content={proposal}
          onChange={(change) => setProposal((previous) => ({ ...previous, ...change }))}
          current={proposal.current}
          submitLabel="Save to GitLab"
          onSubmit={save}
          secondaryAction={
            <Button variant="quiet" onClick={leave}>
              Keep the current one
            </Button>
          }
        />
      ) : !permission.allowed ? (
        <AiPermission project={project} permission={permission} />
      ) : (
        <div className="card space-y-5 p-5 sm:p-6">
          {task.status === "error" && <Alert>{task.error}</Alert>}
          <ModelSelect />
          <SentTo permission={permission} />
          <Button onClick={run} disabled={!canRun}>
            {task.status === "error" ? "Try again" : "Write a proposal"}
          </Button>
        </div>
      )}
    </div>
  );
}
