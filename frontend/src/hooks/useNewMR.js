import { useStored, keys } from "../utils/store";

const branchOption = (name) => (name ? { value: name, label: name } : null);

/**
 * The unfinished new MR of a project, shared by both steps of the form.
 * `content` is the title and description once there is one.
 */
export function useNewMR(project) {
  const [stored, setStored] = useStored(keys.create(project.id));
  const form = {
    source: null,
    target: branchOption(project.default_branch),
    assignee: null,
    reviewer: null,
    removeSource: false,
    content: null,
    ...stored,
  };

  const update = (changes) => setStored((previous) => ({ ...previous, ...changes }));
  const sameBranch = Boolean(form.source) && form.source.value === form.target?.value;

  return {
    form,
    update,
    clear: () => setStored(null),
    sameBranch,
    ready: Boolean(form.source && form.target) && !sameBranch,
  };
}

export { branchOption };
