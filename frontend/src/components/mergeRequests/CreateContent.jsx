import React, { useRef } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { BranchLine, PageTitle } from "../common/PageTitle";
import { CREATE_STEPS, Steps } from "../ui/Steps";
import { ContentEditor } from "./ContentEditor";
import { useProject } from "../projects/ProjectLayout";
import { useNewMR } from "../../hooks/useNewMR";
import { usePageTitle } from "../../hooks/usePageTitle";
import { createMR } from "../../utils/mrApi";
import { paths } from "../../utils/paths";
import { keys, write } from "../../utils/store";

/** Step 2 of a new MR: check the title and description, then create it. */
export function CreateContent() {
  const project = useProject();
  const navigate = useNavigate();
  const { form, update, clear, ready } = useNewMR(project);
  const { source, target, assignee, reviewer, removeSource, content } = form;
  usePageTitle("New merge request");

  const created = useRef(false);
  if (created.current) return null; // On the way to the new MR
  if (!ready || !content) return <Navigate to={paths.create(project.id)} replace />;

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
    write(keys.mr(project.id, mr.iid), mr);
    created.current = true;
    // Replaces this step, so Back cannot return to a form that was already sent
    navigate(paths.review(project.id, mr.iid), { replace: true, state: { created: true } });
    clear();
  };

  return (
    <div className="max-w-3xl">
      <PageTitle title="New merge request" backLabel="Change branches" backTo={paths.create(project.id)}>
        <BranchLine mr={{ source_branch: source.value, target_branch: target.value }} />
        {content.jiraTicket && <p className="mt-1.5">Written with Jira ticket {content.jiraTicket.key}</p>}
      </PageTitle>
      <Steps steps={CREATE_STEPS} current={1} />
      <ContentEditor
        content={content}
        onChange={(change) => update({ content: { ...content, ...change } })}
        submitLabel="Create merge request"
        onSubmit={create}
      />
    </div>
  );
}
