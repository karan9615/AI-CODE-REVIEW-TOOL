import { isSameLine } from "./lineMapper.js";
import { REMOVED } from "./privacy.js";

/**
 * One-click fixes, posted as GitLab suggestions.
 *
 * Applying a suggestion commits it, so a fix is only offered when the code the
 * AI wants to replace really is in the diff, at the commented line. A fix is
 * { original, replacement }: the current lines and what should be there instead.
 */
const MAX_OFFSET = 100; // GitLab's limit above and below the commented line
const LINE_ID = /^\s*[NO]\d+ [+\- ]?/;
// "// ...", "# rest of the code…" and similar stand for code the AI left out
const PLACEHOLDER = /^\s*(\/\/|#|--|\/\*|<!--|\{\/\*).*(\.\.\.|…)|^\s*(\.\.\.|…)\s*$/;

const indentOf = (line) => line.match(/^[ \t]*/)[0];
const splitLines = (text) => (text === "" ? [] : text.split("\n"));

/** Clean up an AI answer. Returns null when there is no usable fix in it. */
export function cleanFix(fix) {
  if (typeof fix?.original !== "string" || typeof fix.replacement !== "string") return null;

  const unwrap = (text) => {
    const plain = text.replace(/\r/g, "").replace(/^\n+|\n+$/g, "");
    return plain.match(/^```[^\n]*\n([\s\S]*?)\n?```$/)?.[1] ?? plain;
  };
  let original = splitLines(unwrap(fix.original));
  let replacement = splitLines(unwrap(fix.replacement));

  if (original.length > 0 && original.every((line) => LINE_ID.test(line))) {
    const strip = (line) => line.replace(LINE_ID, "");
    original = original.map(strip);
    replacement = replacement.map(strip);
  }
  if (replacement.some((line) => line.includes(REMOVED))) return null; // Would commit the placeholder
  if (replacement.some((line) => PLACEHOLDER.test(line) && !original.includes(line))) return null;

  return { original: original.join("\n"), replacement: replacement.join("\n") };
}

/**
 * Find the lines a fix replaces: consecutive lines of the new file that
 * include the commented `row`. Returns null when that is not certain.
 *
 * @returns {{original, replacement, startLine, above, below}|null}
 */
export function resolveFix(rows, row, fix) {
  if (!row?.newLine || !fix?.original || typeof fix.replacement !== "string") return null;

  const wanted = fix.original.split("\n");
  const lines = rows.filter((r) => r.newLine);
  const at = lines.indexOf(row);
  const matches = [];

  for (let start = Math.max(0, at - wanted.length + 1); start <= at; start++) {
    const found = lines.slice(start, start + wanted.length);
    const consecutive = found.length === wanted.length && found.every((r, i) => r.newLine === found[0].newLine + i);
    if (consecutive && found.every((r, i) => isSameLine(wanted[i], r.text))) matches.push(found);
  }
  if (matches.length !== 1) return null;

  const [found] = matches;
  if (found.some((r) => r.text.endsWith("\r"))) return null; // Would mix line endings

  // Models often drop the indentation the block shares. Put it back, or give
  // up when it cannot be worked out: in Python a wrong indent is a wrong fix.
  const first = wanted.findIndex((line) => line.trim());
  if (first < 0) return null;
  const actual = indentOf(found[first].text);
  const given = indentOf(wanted[first]);
  if (!actual.endsWith(given)) return null;
  const missing = actual.slice(0, actual.length - given.length);
  const indent = (line) => (line.trim() ? missing + line : line);
  if (!found.every((r, i) => !r.text.trim() || indentOf(r.text) === indentOf(indent(wanted[i])))) return null;

  const original = found.map((r) => r.text).join("\n");
  const replacement = splitLines(fix.replacement).map(indent).join("\n");
  if (replacement === original) return null;

  const above = row.newLine - found[0].newLine;
  const below = found.length - 1 - above;
  if (above > MAX_OFFSET || below > MAX_OFFSET) return null;

  return { original, replacement, startLine: found[0].newLine, above, below };
}

/** Code containing ``` needs a longer fence around it. */
const fenced = (info, code) => {
  const longest = Math.max(2, ...(code.match(/`{3,}/g) || []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}${info}\n${code}${code ? "\n" : ""}${fence}`;
};

/** GitLab shows this with an "Apply suggestion" button. Empty code removes the lines. */
export const toSuggestion = ({ replacement, above, below }) => fenced(`suggestion:-${above}+${below}`, replacement);

/** The same fix as plain text, for when it cannot be applied with a click. */
export const toPlainFix = ({ replacement }) =>
  replacement ? `Suggested code:\n\n${fenced("", replacement)}` : "Suggested fix: remove these lines.";
