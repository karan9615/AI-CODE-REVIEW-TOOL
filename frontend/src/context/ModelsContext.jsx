import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { api } from "../utils/api";

const ModelsContext = createContext();
const STORAGE_KEY = "ai_model";

const remembered = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

/**
 * Holds the AI models this user can run and the one they chose.
 * The choice is remembered, so it does not have to be made for every review.
 */
export function ModelsProvider({ children }) {
  const [models, setModels] = useState([]);
  const [model, setModelState] = useState("");
  const [error, setError] = useState(null);

  // Runs after sign-in, because the list depends on the user's AI provider
  const loadModels = useCallback(async () => {
    setError(null);
    try {
      const data = await api("/config/models", null, "GET");
      const saved = remembered();
      const initial = data.find((m) => m.key === saved) || data.find((m) => m.recommended) || data[0];
      // "Mistral Large (mistral-large-latest) - Fast" -> "Mistral Large - Fast"
      setModels(
        data.map((m) => ({
          label: m.label.replace(/\s*\([^)]*\)/, ""),
          value: m.key,
          provider: m.provider,
          ownKey: m.ownKey,
        })),
      );
      setModelState(initial?.key || "");
      if (!initial) setError("No AI model is available for the provider you signed in with.");
    } catch (err) {
      setError(`Could not load AI models. ${err.message}`);
    }
  }, []);

  const setModel = useCallback((key) => {
    setModelState(key);
    try {
      localStorage.setItem(STORAGE_KEY, key);
    } catch {
      // Private mode: the choice lasts until the page is closed
    }
  }, []);

  const value = useMemo(
    () => ({ models, model, chosen: models.find((m) => m.value === model), setModel, error, loadModels }),
    [models, model, setModel, error, loadModels],
  );

  return <ModelsContext.Provider value={value}>{children}</ModelsContext.Provider>;
}

export function useModels() {
  const context = useContext(ModelsContext);
  if (!context) throw new Error("useModels must be used within ModelsProvider");
  return context;
}
