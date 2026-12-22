import React, { useCallback, useState } from "react";
import { CheckCircle2, ExternalLink, ScanSearch } from "lucide-react";
import { AiProgress } from "../common/AiProgress";
import { Alert } from "../common/Alert";
import { ModelSelect } from "../common/ModelSelect";
import { BranchLine, PageTitle } from "../common/PageTitle";
import { Button } from "../ui/Button";
import { Combobox } from "../ui/Combobox";
import { Steps } from "../ui/Steps";
import { ContentEditor } from "./ContentEditor";
import { ReviewSession } from "../review/ReviewSession";
import { useAiTask } from "../../hooks/useAiTask";
import { useModels } from "../../context/ModelsContext";
import { api } from "../../utils/api";
import { createMR, generateContent } from "../../utils/mrApi";

const branchOption = (name) => (name ? { value: name, label: name } : null);

const STEPS = ["Branches", "Title and description", "Code review"];

/** Branches, then title and description, then an optional code review. */
export function CreateMR({ project, onCreated }) {
  const { model } = useModels();
  const task = useAiTask();

  const [source, setSource] = useState(null);
  const [target, setTarget] = useState(branchOption(project.default_branch));
  const [assignee, setAssignee] = useState(null);
  const [reviewer, setReviewer] = useState(null);
  const [removeSource, setRemoveSource] = useState(false);

  const [content, setContent] = useState(null); // Proposed title and description
  const [created, setCreated] = useState(null); // The MR GitLab returned
  const [reviewing, setReviewing] = useState(false);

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

  const sameBranch = source && source.value === target?.value;
  const ready = source && target && !sameBranch;

  const propose = async () => {
    const result = await task.run((signal) =>
      generateContent(project.id, { source_branch: source.value, target_branch: target.value }, model, signal),
    );
    if (result) setContent(result);
  };

  const create = async ({ title, description }) => {
    const { mr } = await createMR(project.id, {
      source_branch: source.value,
      target_branch: target.value,
      title,
      description,
      assignee_id: assignee?.value,
      reviewer_ids: reviewer ? [reviewer.value] : undefined,
      remove_source_branch: removeSource,
    });
    setCreated(mr);
    onCreated();
  };

  const reset = () => {
    setSource(null);
    setContent(null);
    setCreated(null);
    setReviewing(false);
  };

  if (created && reviewing) {
    return <ReviewSession project={project} mr={created} backLabel="New merge request" onBack={reset} />;
  }

  if (created) {
    return (
      <div className="max-w-3xl">
        <PageTitle title="New merge request" />
        <Steps steps={STEPS} current={2} />
        <div className="card p-6">
          <CheckCircle2 size={28} aria-hidden="true" className="text-ok" />
          <h2 className="mt-3 text-lg font-semibold">!{created.iid} is open</h2>
          <p className="mt-1 text-muted">{created.title}</p>
          <p className="mb-6 mt-4 max-w-prose leading-6">
            Run an AI review before your team looks at it. You decide which findings are posted.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button icon={ScanSearch} onClick={() => setReviewing(true)}>
              Review code
            </Button>
            <Button variant="secondary" icon={ExternalLink} href={created.web_url}>
              Open in GitLab
            </Button>
            <Button variant="quiet" onClick={reset}>
              Create another
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (content) {
    return (
      <div className="max-w-3xl">
        <PageTitle title="New merge request" backLabel="Change branches" onBack={() => setContent(null)}>
          <BranchLine mr={{ source_branch: source.value, target_branch: target.value }} />
          {content.jiraTicket && <p>Written with Jira ticket {content.jiraTicket.key}</p>}
        </PageTitle>
        <Steps steps={STEPS} current={1} />
        <ContentEditor initial={content} submitLabel="Create merge request" onSubmit={create} />
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <PageTitle title="New merge request" />
      <Steps steps={STEPS} current={0} />

      {task.status === "running" ? (
        <AiProgress title="Writing a title and description" startedAt={task.startedAt} onCancel={task.cancel}>
          You can edit both before the merge request is created.
        </AiProgress>
      ) : (
        <div className="card">
          <div className="space-y-6 p-5 sm:p-6">
            {task.status === "error" && <Alert>{task.error}</Alert>}

            <div className="grid gap-5 sm:grid-cols-2">
              <Combobox
                label="Source branch"
                value={source}
                onChange={setSource}
                loadOptions={loadBranches}
                placeholder="Search branches"
              />
              <Combobox
                label="Target branch"
                value={target}
                onChange={setTarget}
                loadOptions={loadBranches}
                placeholder="Search branches"
              />
              <Combobox
                label="Assignee"
                optional
                value={assignee}
                onChange={setAssignee}
                loadOptions={loadMembers}
                placeholder="Search people"
              />
              <Combobox
                label="Reviewer"
                optional
                value={reviewer}
                onChange={setReviewer}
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
                onChange={(e) => setRemoveSource(e.target.checked)}
              />
              Delete the source branch after merging
            </label>

            <ModelSelect />
          </div>

          <div className="flex flex-wrap gap-2 rounded-b-xl border-t border-line bg-sunken/50 px-5 py-4 sm:px-6">
            <Button onClick={propose} disabled={!ready || !model}>
              Write title and description
            </Button>
            <Button variant="quiet" disabled={!ready} onClick={() => setContent({ title: "", description: "" })}>
              I will write them myself
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
