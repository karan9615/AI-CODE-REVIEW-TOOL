import React from "react";

/** Inline `code`, **bold** and *emphasis*. */
export function Inline({ text }) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((part, i) => {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="rounded-[5px] bg-sunken px-1.5 py-0.5 font-mono text-[0.9em] font-medium">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**"))
      return <strong key={i}>{part.slice(2, -2)}</strong>;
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
    <div className="space-y-2.5 break-words leading-6">
      {blocks.map((block, i) => {
        if (i % 2 === 1) {
          return (
            <pre
              key={i}
              tabIndex={0}
              className="overflow-x-auto rounded-lg border border-line bg-sunken px-3.5 py-3 font-mono text-[13px] leading-5"
            >
              {block.replace(/\n$/, "")}
            </pre>
          );
        }
        return block
          .split(/\n{2,}/)
          .map((paragraph) => paragraph.trim())
          .filter(Boolean)
          .map((paragraph, j) => (
            <p key={`${i}-${j}`} className="max-w-prose whitespace-pre-line">
              <Inline text={paragraph} />
            </p>
          ));
      })}
    </div>
  );
}

const LABELS = { Risk: "Why it matters", Fix: "Suggested fix", "Similar issues found in": "Also found in" };

/**
 * Split an AI comment into its headline and labelled parts. Text the user has
 * rewritten may not follow that shape, and is then returned as one part.
 */
export function parseComment(text) {
  const pieces = String(text).split(/\*\*(Issue|Risk|Fix|Similar issues found in):\*\*/);
  const issueAt = pieces.indexOf("Issue");
  if (pieces[0].trim() || issueAt !== 1) return { headline: null, parts: [{ text }] };

  const [headline, ...rest] = pieces[2].trim().split(/\n{2,}/);
  const parts = rest.length > 0 ? [{ text: rest.join("\n\n") }] : [];
  for (let i = 3; i < pieces.length; i += 2) {
    parts.push({ label: LABELS[pieces[i]] || pieces[i], text: pieces[i + 1].trim() });
  }
  return { headline, parts };
}
