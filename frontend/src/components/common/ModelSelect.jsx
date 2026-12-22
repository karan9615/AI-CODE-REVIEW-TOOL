import React from "react";
import { Alert } from "./Alert";
import { Button } from "../ui/Button";
import { Select } from "../ui/Select";
import { useModels } from "../../context/ModelsContext";

/** `inline` puts the label beside the field, for toolbars. */
export function ModelSelect({ className, inline }) {
  const { models, model, setModel, error, loadModels } = useModels();

  if (error) {
    return (
      <Alert
        action={
          <Button variant="secondary" size="sm" onClick={loadModels}>
            Try again
          </Button>
        }
      >
        {error}
      </Alert>
    );
  }
  const loading = models.length === 0;
  return (
    <Select
      label="AI model"
      value={model}
      onChange={setModel}
      options={loading ? [{ value: "", label: "Loading models" }] : models}
      disabled={loading}
      className={className}
      inline={inline}
    />
  );
}
