import React, { useId, useState } from "react";
import { Alert } from "../common/Alert";
import { Button } from "../ui/Button";

const MAX_TITLE = 255;

/** Edit a title and description before they are saved to GitLab. */
export function ContentEditor({ initial, current, submitLabel, onSubmit, secondaryAction }) {
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const titleId = useId();
  const descriptionId = useId();

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ title: title.trim(), description });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="card">
      <div className="space-y-5 p-5 sm:p-6">
        <div>
          <label htmlFor={titleId} className="label">
            Title
          </label>
          <input
            id={titleId}
            className="field text-[15px] font-medium"
            value={title}
            maxLength={MAX_TITLE}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor={descriptionId} className="label">
            Description (Markdown)
          </label>
          <textarea
            id={descriptionId}
            rows={16}
            className="field font-mono text-[13px] leading-6"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {current && (
          <details className="rounded-lg border border-line bg-sunken/50 px-4 py-3">
            <summary className="cursor-pointer font-medium">What GitLab has now</summary>
            <p className="mt-3 font-medium">{current.title}</p>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[13px] text-muted">
              {current.description || "No description"}
            </pre>
          </details>
        )}

        {error && <Alert>{error}</Alert>}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-b-xl border-t border-line bg-sunken/50 px-5 py-4 sm:px-6">
        <Button type="submit" isLoading={saving} disabled={!title.trim()}>
          {submitLabel}
        </Button>
        {secondaryAction}
      </div>
    </form>
  );
}
