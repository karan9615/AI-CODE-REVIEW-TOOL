import React, { useState } from "react";
import { Moon, Sun } from "lucide-react";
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
];

const DEMO = [
  { line: 41, sign: "", code: "const session = await load(id);" },
  { line: 42, sign: "+", code: "return session.user.name;", target: true },
];

/** The product in one picture: a finding, its line, and the user's decision. */
function Demo() {
  return (
    <div
      aria-hidden="true"
      className="w-full max-w-md overflow-hidden rounded-xl border border-brand-line bg-brand-raised text-white shadow-float"
    >
      <div className="p-5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4A1D29] px-2.5 py-0.5 text-[13px] font-medium text-[#FFA5A9]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" /> Critical
        </span>
        <p className="mt-3 text-[15px] font-semibold leading-6">An expired session has no user, so this line throws.</p>
        <div className="mt-4 overflow-hidden rounded-lg border border-brand-line font-mono text-[13px] leading-7">
          {DEMO.map(({ line, sign, code, target }) => (
            <div key={line} className={`flex ${sign ? "bg-[#14302A]" : "bg-brand"}`}>
              <span
                className={`w-11 shrink-0 pr-2.5 text-right ${target ? "bg-accent font-semibold" : "text-brand-muted"}`}
              >
                {line}
              </span>
              <span className="w-6 shrink-0 text-center text-brand-muted">{sign}</span>
              <span className="truncate">{code}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2.5 border-t border-brand-line bg-[#241D45] px-5 py-3.5 text-sm font-medium">
        <span className="flex h-[18px] w-[18px] items-center justify-center rounded-[5px] bg-accent">
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="white"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 12.5l4 4 8-9" />
          </svg>
        </span>
        Post this comment
      </div>
    </div>
  );
}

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

      <div className="hidden flex-col items-center justify-center gap-10 bg-brand px-12 lg:flex">
        <Demo />
        <p className="max-w-md text-center text-xl font-medium leading-8 text-white">
          The AI reads your merge request. You choose which of its comments your team sees.
        </p>
      </div>
    </main>
  );
}
