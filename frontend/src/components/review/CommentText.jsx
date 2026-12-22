import React from "react";

/** Inline `code`, **bold** and *emphasis*. */
function Inline({ text }) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((part, i) => {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="rounded bg-sunken px-1 py-0.5 font-mono text-[0.92em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

/**
 * Renders the small Markdown subset the AI uses, as React nodes. No HTML from
 * the AI is ever inserted into the page.
 */
export function CommentText({ children }) {
  const blocks = String(children).split(/```[^\n]*\n([\s\S]*?)(?:```|$)/g);

  return (
    <div className="max-w-prose space-y-3 break-words">
      {blocks.map((block, i) => {
        if (i % 2 === 1) {
          return (
            <pre key={i} tabIndex={0} className="overflow-x-auto rounded-md bg-sunken p-3 font-mono text-sm">
              {block.replace(/\n$/, "")}
            </pre>
          );
        }
        return block
          .split(/\n{2,}/)
          .map((paragraph) => paragraph.trim())
          .filter(Boolean)
          .map((paragraph, j) => (
            <p key={`${i}-${j}`} className="whitespace-pre-line">
              <Inline text={paragraph} />
            </p>
          ));
      })}
    </div>
  );
}
