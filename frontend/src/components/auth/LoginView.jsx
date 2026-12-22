import React, { useState } from "react";
import { Alert } from "../common/Alert";
import { ThemeToggle } from "../common/ThemeToggle";
import { Button } from "../ui/Button";
import { Select } from "../ui/Select";

const PROVIDERS = [
  { value: "google", label: "Google Gemini" },
  { value: "openai", label: "OpenAI" },
  { value: "mistral", label: "Mistral AI" },
];

export function LoginView({ loading, error, onLogin }) {
  const [token, setToken] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [provider, setProvider] = useState("google");

  const submit = (event) => {
    event.preventDefault();
    onLogin(token.trim(), apiKey.trim(), provider);
  };

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 py-8 sm:py-16">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-bold">GitLab AI Review</h1>
        <ThemeToggle />
      </div>
      <p className="mb-8 text-lg">The AI reads your merge request. You choose which of its comments your team sees.</p>

      <form onSubmit={submit} className="space-y-6">
        <div>
          <label htmlFor="token" className="label">
            GitLab personal access token
          </label>
          <input
            id="token"
            type="password"
            autoComplete="off"
            className="field"
            placeholder="glpat-"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            aria-describedby="token-hint"
            required
          />
          <p id="token-hint" className="hint">
            Needs the api scope.{" "}
            <a
              className="font-semibold text-accent-text underline"
              href="https://gitlab.com/-/user_settings/personal_access_tokens"
              target="_blank"
              rel="noopener noreferrer"
            >
              Create a token
            </a>
          </p>
        </div>

        <Select label="AI provider" value={provider} onChange={setProvider} options={PROVIDERS} />

        <div>
          <label htmlFor="api-key" className="label">
            API key for this provider <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="api-key"
            type="password"
            autoComplete="off"
            className="field"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            aria-describedby="key-hint"
          />
          <p id="key-hint" className="hint">
            Leave it empty to use the server's key.
          </p>
        </div>

        {error && <Alert>{error}</Alert>}

        <Button type="submit" className="w-full" isLoading={loading} disabled={!token.trim()}>
          Sign in
        </Button>
      </form>
    </main>
  );
}
