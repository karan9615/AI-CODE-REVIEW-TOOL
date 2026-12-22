import React from "react";
import { Alert } from "./Alert";
import { Button } from "../ui/Button";
import { Select } from "../ui/Select";
import { useModels } from "../../context/ModelsContext";

export function ModelSelect({ className, disabled }) {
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
  return <Select label="AI model" value={model} onChange={setModel} options={models} className={className} disabled={disabled} />;
}
