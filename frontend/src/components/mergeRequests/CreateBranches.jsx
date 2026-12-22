import React, { useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AiProgress } from "../common/AiProgress";
import { Alert } from "../common/Alert";
import { AiPermission, SentTo } from "../common/AiPermission";
import { ModelSelect } from "../common/ModelSelect";
import { PageTitle } from "../common/PageTitle";
import { Button } from "../ui/Button";
import { Combobox } from "../ui/Combobox";
import { CREATE_STEPS, Steps } from "../ui/Steps";
import { useProject } from "../projects/ProjectLayout";
import { useModels } from "../../context/ModelsContext";
import { branchOption, useNewMR } from "../../hooks/useNewMR";
import { useAiPermission } from "../../hooks/useAiPermission";
import { usePageTitle } from "../../hooks/usePageTitle";
import { api } from "../../utils/api";
import { generateContent } from "../../utils/mrApi";
import { paths } from "../../utils/paths";
import { cancelTask, startTask, useTask } from "../../utils/tasks";

/** Step 1 of a new MR: branches and people, then a title and description from the AI. */
export function CreateBranches() {
  const project = useProject();
  const { model } = useModels();
  const permission = useAiPermission(project);
  const navigate = useNavigate();
  const taskKey = `create:${project.id}`;
  const task = useTask(taskKey);
  const { form, update, clear, sameBranch, ready } = useNewMR(project);
  const { source, target, assignee, reviewer, removeSource, content } = form;
  usePageTitle("New merge request");

  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const loadBranches = useCallback(
    async (query, page) => {
      const res = await api(`/branches?page=${page}&search=${encodeURIComponent(query)}`, { projectId: project.id });
      return { options: res.data.map((b) => branchOption(b.name)), hasMore: Boolean(res.pagination?.nextPage) };
    },
    [project.id],
  );

  const loadMembers = useCallback(
    async (query) => {
      const users = await api(`/projects/${project.id}/members`, { search: query }, "GET");
      return { options: users.map((u) => ({ value: u.id, label: u.name })), hasMore: false };
    },
    [project.id],
  );

  const propose = async () => {
    const done = await startTask(
      taskKey,
      (signal) =>
        generateContent(project.id, { source_branch: source.value, target_branch: target.value }, model, signal),
      (result) => update({ content: result }),
    );
    if (done && here.current) navigate(paths.createContent(project.id));
  };

  const writeMyself = () => {
    update({ content: { title: "", description: "" } });
    navigate(paths.createContent(project.id));
  };

  return (
    <div className="max-w-3xl">
      <PageTitle title="New merge request" />
      <Steps steps={CREATE_STEPS} current={0} />

      {task.status === "running" ? (
        <AiProgress
          title="Writing a title and description"
          startedAt={task.startedAt}
          onCancel={() => cancelTask(taskKey)}
        >
          You can edit both before the merge request is created.
        </AiProgress>
      ) : (
        <div className="card">
          <div className="space-y-6 p-5 sm:p-6">
            {task.status === "error" && <Alert>{task.error}</Alert>}
            {content && (
              <Alert
                type="info"
                action={
                  <Button size="sm" to={paths.createContent(project.id)}>
                    Continue
                  </Button>
                }
              >
                You have an unfinished title and description for these branches.
              </Alert>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <Combobox
                label="Source branch"
                value={source}
                onChange={(option) => update({ source: option, content: null })}
                loadOptions={loadBranches}
                placeholder="Search branches"
              />
              <Combobox
                label="Target branch"
                value={target}
                onChange={(option) => update({ target: option, content: null })}
                loadOptions={loadBranches}
                placeholder="Search branches"
              />
              <Combobox
                label="Assignee"
                optional
                value={assignee}
                onChange={(option) => update({ assignee: option })}
                loadOptions={loadMembers}
                placeholder="Search people"
              />
              <Combobox
                label="Reviewer"
                optional
                value={reviewer}
                onChange={(option) => update({ reviewer: option })}
                loadOptions={loadMembers}
                placeholder="Search people"
              />
            </div>

            {sameBranch && (
              <Alert type="warning">Source and target are the same branch. Choose two different ones.</Alert>
            )}

            <label className="flex w-fit cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                className="check"
                checked={removeSource}
                onChange={(e) => update({ removeSource: e.target.checked })}
              />
              Delete the source branch after merging
            </label>

            {permission.allowed ? (
              <div className="space-y-3">
                <ModelSelect />
                <SentTo permission={permission} />
              </div>
            ) : (
              <AiPermission project={project} permission={permission} />
            )}
          </div>

          <div className="flex flex-wrap gap-2 rounded-b-xl border-t border-line bg-sunken/50 px-5 py-4 sm:px-6">
            <Button onClick={propose} disabled={!ready || !model || !permission.allowed}>
              {content ? "Write them again" : "Write title and description"}
            </Button>
            {!content && (
              <Button variant="quiet" disabled={!ready} onClick={writeMyself}>
                I will write them myself
              </Button>
            )}
            {source && (
              <Button variant="quiet" className="sm:ml-auto" onClick={clear}>
                Clear form
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
