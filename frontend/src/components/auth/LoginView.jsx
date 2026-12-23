import React, { useState } from "react";
import { Moon, Sun } from "lucide-react";
import { ProductPicture } from "./ProductPicture";
import { Alert } from "../common/Alert";
import { Logo } from "../common/AppShell";
import { Button } from "../ui/Button";
import { Select } from "../ui/Select";
import { useTheme } from "../../context/ThemeContext";
import { lastServer } from "../../utils/server";

const PROVIDERS = [
  { value: "google", label: "Google Gemini" },
  { value: "openai", label: "OpenAI" },
  { value: "mistral", label: "Mistral AI" },
  { value: "anthropic", label: "Anthropic Claude" },
];

const hostOf = (url) => url.replace(/^https?:\/\//, "");

export function LoginView({ loading, error, gitlabUrls, onLogin }) {
  const { theme, toggleTheme } = useTheme();
  const [server, setServer] = useState(() => lastServer(gitlabUrls));
  const [token, setToken] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [provider, setProvider] = useState("google");
  const ThemeIcon = theme === "dark" ? Sun : Moon;

  const submit = (event) => {
    event.preventDefault();
    onLogin({ token: token.trim(), apiKey: apiKey.trim(), provider, gitlabUrl: server });
  };

  return (
    <main className="min-h-screen bg-panel lg:grid lg:grid-cols-2">
      <div className="relative flex min-h-screen flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-semibold">GitLab AI Review</span>
          <button
            type="button"
            aria-label={theme === "dark" ? "Light theme" : "Dark theme"}
            onClick={toggleTheme}
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-sunken hover:text-ink"
          >
            <ThemeIcon size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Sign in with GitLab</h1>
          <p className="mb-8 mt-2 leading-6 text-muted">
            Use a personal access token. The AI only comments when you say so.
          </p>

          <form onSubmit={submit} className="space-y-5">
            {gitlabUrls.length > 1 && (
              <Select
                label="GitLab server"
                value={server}
                onChange={setServer}
                options={gitlabUrls.map((url) => ({ value: url, label: hostOf(url) }))}
              />
            )}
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
                For {hostOf(server)}, with the api scope.{" "}
                <a
                  className="font-medium text-accent-text underline underline-offset-2"
                  href={`${server}/-/user_settings/personal_access_tokens?name=GitLab+AI+Review&scopes=api`}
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
                With your own key you can use every model it offers. Leave it empty to use the server&apos;s key.
              </p>
            </div>

            {error && <Alert>{error}</Alert>}

            <Button type="submit" className="w-full" isLoading={loading} disabled={!token.trim()}>
              Sign in
            </Button>
          </form>
        </div>
      </div>

      <ProductPicture />
    </main>
  );
}
