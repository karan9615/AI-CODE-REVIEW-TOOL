import React, { useMemo } from "react";
import { WandSparkles } from "lucide-react";
import { CodeSnippet } from "./CodeSnippet";

/** Old and new code as diff rows. Lines at both ends that stay the same are not marked. */
function diffRows({ original, startLine }, replacement) {
  const before = original.split("\n");
  const after = replacement ? replacement.split("\n") : [];
  const shortest = Math.min(before.length, after.length);
  let head = 0;
  while (head < shortest && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < shortest - head && before.at(-1 - tail) === after.at(-1 - tail)) tail++;

  const row = (type, text, i) => ({
    type,
    text,
    [type === "deleted" ? "oldLine" : "newLine"]: startLine + i,
  });
  const end = after.length - tail;
  return [
    ...after.slice(0, head).map((text, i) => row("context", text, i)),
    ...before.slice(head, before.length - tail).map((text, i) => row("deleted", text, head + i)),
    ...after.slice(head, end).map((text, i) => row("added", text, head + i)),
    ...after.slice(end).map((text, i) => row("context", text, end + i)),
  ];
}

/** What the merge request will look like when someone applies the fix in GitLab. */
export function SuggestedFix({ fix, replacement, included, disabled, onToggle }) {
  const unchanged = replacement === fix.original;
  const rows = useMemo(() => diffRows(fix, replacement), [fix, replacement]);

  return (
    <div>
      <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-muted">
        <WandSparkles size={14} aria-hidden="true" /> One-click fix
      </p>
      {included && <CodeSnippet rows={rows} label="Change this fix makes" />}
      {onToggle && (
        <label className="-ml-1 mt-1 inline-flex cursor-pointer items-center gap-2.5 py-1.5 pl-1 text-[13px]">
          <input
            type="checkbox"
            className="check"
            checked={included && !unchanged}
            disabled={disabled || unchanged}
            onChange={onToggle}
          />
          {unchanged ? "No fix to add: the code is the same as before" : 'Add an "Apply suggestion" button in GitLab'}
        </label>
      )}
    </div>
  );
}
