import React from "react";
import { Check, WandSparkles } from "lucide-react";

// A small diff, written so that the finding below is really true for it
const BEFORE = [
  [" ", 'import { audit } from "./audit.js";'],
  [" ", 'import { store } from "./store.js";'],
  [" ", ""],
  [" ", "const MAX_AGE = 30 * 60 * 1000;"],
  [" ", ""],
  [" ", "function isExpired(session) {"],
  ["-", "  return session.createdAt < Date.now() - MAX_AGE;"],
  ["+", "  return session.lastSeen < Date.now() - MAX_AGE;"],
  [" ", "}"],
  [" ", ""],
  ["+", "// Expired sessions keep their ID, but lose their user"],
  ["+", "async function load(id) {"],
  ["+", "  const session = await store.get(id);"],
  ["+", "  if (isExpired(session)) session.user = null;"],
  ["+", "  return session;"],
  ["+", "}"],
  [" ", ""],
  [" ", "export async function displayName(id) {"],
  ["-", "  const session = await store.get(id);"],
  ["+", "  const session = await load(id);"],
  ["+", "  return session.user.name;", "target"],
];
const AFTER = [
  [" ", "}"],
  [" ", ""],
  [" ", "export async function signOut(id) {"],
  ["-", "  store.remove(id);"],
  ["+", "  await store.remove(id);"],
  ["+", '  await audit("signed out", id);'],
  [" ", "}"],
  [" ", ""],
  [" ", "export async function touch(id) {"],
  ["+", "  const session = await load(id);"],
  ["+", "  session.lastSeen = Date.now();"],
  ["+", "  await store.set(id, session);"],
  [" ", "}"],
  [" ", ""],
];
const FIX = [
  ["-", "  return session.user.name;"],
  ["+", "  return session.user?.name ?? null;"],
];

/** Number the lines the way GitLab does: removed lines count in the old file, the others in the new one. */
function numbered(lines, oldLine, newLine) {
  return lines.map(([sign, code, mark]) => {
    const number = sign === "-" ? oldLine : newLine;
    if (sign !== "+") oldLine++;
    if (sign !== "-") newLine++;
    return { sign, code, number, target: mark === "target" };
  });
}
const TARGET_LINE = 42;
const added = BEFORE.filter(([sign]) => sign !== "-").length;
const kept = BEFORE.filter(([sign]) => sign !== "+").length;
const FIRST = TARGET_LINE - added + 1;
const before = numbered(BEFORE, FIRST, FIRST);
const after = numbered(AFTER, FIRST + kept, TARGET_LINE + 1);

const ROW = { "+": "bg-picture-added", "-": "bg-picture-deleted", " ": "" };

function Lines({ lines }) {
  return lines.map(({ sign, code, number, target }, i) => (
    <div key={i} className={`flex ${ROW[sign]} ${target ? "font-semibold text-white" : ""}`}>
      <span className={`w-14 shrink-0 pr-3 text-right tabular-nums ${target ? "bg-accent" : "opacity-60"}`}>
        {number}
      </span>
      <span className="w-7 shrink-0 text-center opacity-60">{sign}</span>
      <span className="whitespace-pre">{code}</span>
    </div>
  ));
}

/**
 * The product in one picture: a diff that fills the panel, and a finding on
 * the line it is about. Decoration, so screen readers only get the sentence.
 */
export function ProductPicture() {
  return (
    <div className="sticky top-0 hidden h-screen flex-col overflow-hidden bg-picture text-picture-text lg:flex">
      <div
        aria-hidden="true"
        className="picture-fade flex min-h-0 select-none flex-1 flex-col font-mono text-[13px] leading-7"
      >
        {/* Cut off at the top, so that the finding stays in view on a low screen */}
        <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
          <Lines lines={before} />
        </div>

        <div className="shrink-0 py-4 pl-14 pr-8 font-sans xl:pr-12">
          <div className="max-w-lg overflow-hidden rounded-xl border border-picture-line bg-brand-raised text-white shadow-[0_24px_60px_-12px_rgb(0_0_0/0.6)]">
            <div className="p-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4A1D29] px-2.5 py-0.5 text-[13px] font-medium leading-5 text-[#FFA5A9]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" /> Critical
              </span>
              <p className="mt-3 text-[17px] font-semibold leading-6">
                An expired session has no user, so this line throws.
              </p>
              <p className="mb-2 mt-4 flex items-center gap-1.5 text-[13px] font-medium leading-5 text-brand-muted">
                <WandSparkles size={14} /> One-click fix
              </p>
              <div className="overflow-hidden rounded-lg border border-brand-line font-mono text-[13px] leading-7">
                {FIX.map(([sign, code]) => (
                  <div key={sign} className={`flex ${sign === "+" ? "bg-[#14302A]" : "bg-[#3A1824]"}`}>
                    <span className="w-8 shrink-0 text-center text-brand-muted">{sign}</span>
                    <span className="truncate whitespace-pre pr-3">{code.trim()}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2.5 border-t border-brand-line bg-[#2A2154] px-5 py-3.5 text-sm font-medium leading-5">
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-[5px] bg-accent">
                <Check size={14} strokeWidth={3.5} />
              </span>
              Post this comment
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <Lines lines={after} />
        </div>
      </div>

      <p className="absolute bottom-9 left-14 max-w-lg text-balance pr-8 text-xl font-medium leading-8 text-white">
        The AI reads your merge request. You choose which of its comments your team sees.
      </p>
    </div>
  );
}
