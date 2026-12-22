import React from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { ModelSelect } from "./ModelSelect";
import { Button } from "../ui/Button";

const linkClass = "font-medium text-accent-text underline underline-offset-2";

/** Asks before a project's code goes to an AI company, or says why it does not. */
export function AiPermission({ project, permission }) {
  const { status, ready, company, ownKey, trainsOnFreeKeys, allow, block, reset } = permission;

  if (status === "forbidden" || status === "blocked") {
    return (
      <div className="card max-w-3xl p-5 sm:p-6">
        <ShieldOff size={24} aria-hidden="true" className="mb-3 text-muted" />
        <h2 className="text-lg font-semibold">AI is off for {project.name}</h2>
        <p className="mt-1.5 max-w-prose leading-6 text-muted">
          {status === "forbidden"
            ? "The administrator of this app does not allow its code to go to an AI company."
            : "You chose not to send its code to an AI company. This is saved in this browser."}
        </p>
        {status === "blocked" && (
          <Button variant="secondary" className="mt-5" onClick={reset}>
            Change this
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="card max-w-3xl p-5 sm:p-6">
      <ShieldCheck size={24} aria-hidden="true" className="mb-3 text-accent-text" />
      <h2 className="text-lg font-semibold">
        {ready ? `Send code from ${project.name} to ${company}?` : `Send code from ${project.name} to an AI company?`}
      </h2>
      <div className="mt-3 max-w-prose space-y-3 leading-6">
        {ready && (
          <p>
            The AI gets the diff, files it imports, documentation, your AI instructions, comments on the merge request
            and a linked Jira ticket. This uses {ownKey ? "your own API key" : "the API key of this app"}.
          </p>
        )}
        {trainsOnFreeKeys && (
          <p className="rounded-lg bg-warn-soft px-3.5 py-2.5">
            If that key is on a free plan, {company} may use the code to improve its AI. Do not send your company&apos;s
            code without permission.
          </p>
        )}
        <p className="text-muted">
          Files such as .env and private keys are never sent. Passwords and tokens in other files are removed when the
          app recognizes them, but it cannot find every one.
        </p>
      </div>
      <div className="mt-5">
        <ModelSelect />
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={allow} disabled={!ready}>
          I am allowed to send it
        </Button>
        <Button variant="secondary" onClick={block}>
          Never for this project
        </Button>
      </div>
    </div>
  );
}

/** One line that says where the code goes, next to the button that sends it. */
export function SentTo({ permission: { company, ownKey, reset } }) {
  return (
    <p className="text-[13px] leading-5 text-muted">
      Code goes to {company}, using {ownKey ? "your own API key" : "the API key of this app"}.{" "}
      <button type="button" onClick={reset} className={linkClass}>
        Change
      </button>
    </p>
  );
}
