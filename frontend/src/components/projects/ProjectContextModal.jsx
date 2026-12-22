import React, { useId, useState } from "react";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { useToast } from "../../context/ToastContext";
import { contextKey, readProjectContext } from "../../utils/mrApi";

export function ProjectContextModal({ isOpen, onClose, project }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="AI instructions">
      <ContextForm project={project} onClose={onClose} />
    </Modal>
  );
}

/** Mounts each time the dialog opens, so it always starts from the saved text. */
function ContextForm({ project, onClose }) {
  const [context, setContext] = useState(() => readProjectContext(project.id));
  const toast = useToast();
  const id = useId();

  const save = () => {
    try {
      if (context.trim()) localStorage.setItem(contextKey(project.id), context.trim());
      else localStorage.removeItem(contextKey(project.id));
      onClose();
    } catch {
      toast.error("This browser is blocking storage, so the instructions could not be saved.");
    }
  };

  return (
    <>
      <label htmlFor={id} className="mb-3 block leading-6 text-muted">
        Rules the AI should follow when it reviews {project.name}. They are saved in this browser only.
      </label>
      <textarea
        id={id}
        rows={9}
        maxLength={50000}
        className="field font-mono text-[13px] leading-6"
        placeholder={"Use the Options API, not the Composition API.\nEvery API call needs an error state."}
        value={context}
        onChange={(e) => setContext(e.target.value)}
      />
      <div className="mt-5 flex justify-end gap-3">
        <Button variant="quiet" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={save}>Save instructions</Button>
      </div>
    </>
  );
}
