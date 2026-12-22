import { REMOVED, redactSecrets } from "./privacy.js";

/**
 * Maps AI findings to real diff lines.
 *
 * The model is shown the diff with an ID on every line (N13 = new line 13,
 * O13 = old line 13) and must return that ID plus the code it is commenting on.
 * A finding is only anchored when the code really is on that line, so a
 * miscounted line number can never put a comment on unrelated code.
 */
const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

const normalize = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

/** Whether quoted code is this line. The AI saw secrets replaced, so that form counts too. */
export const isSameLine = (quoted, line) =>
  normalize(quoted) === normalize(line) ||
  (String(quoted).includes(REMOVED) && normalize(quoted) === normalize(redactSecrets(line)));

/** Parse one GitLab diff into rows, in their original order. */
export function parseDiff(diffText) {
  const rows = [];
  let oldLine = 0;
  let newLine = 0;

  for (const raw of (diffText || "").split("\n")) {
    const hunk = raw.match(HUNK_HEADER);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[2]);
      rows.push({ type: "hunk", text: raw });
      continue;
    }

    const text = raw.slice(1);
    if (raw[0] === "+") {
      rows.push({ type: "added", id: `N${newLine}`, newLine, text });
      newLine++;
    } else if (raw[0] === "-") {
      rows.push({ type: "deleted", id: `O${oldLine}`, oldLine, text });
      oldLine++;
    } else if (raw[0] === " ") {
      rows.push({ type: "context", id: `N${newLine}`, oldLine, newLine, text });
      oldLine++;
      newLine++;
    }
  }

  return rows;
}

const SIGNS = { added: "+", deleted: "-", context: " " };

/** Render rows for the prompt, e.g. "N13 +  modernCall(x, y);" */
export function renderRows(rows) {
  return rows
    .map((row) => (row.type === "hunk" ? row.text : `${row.id} ${SIGNS[row.type]}${row.text}`))
    .join("\n");
}

/**
 * Find the row a finding belongs to, or null when that is not certain.
 * A wrong ID is corrected only if the quoted code occurs exactly once.
 */
export function resolveAnchor(rows, { lineId, code }) {
  const lines = rows.filter((row) => row.type !== "hunk");

  // Models sometimes copy the "N13 +" prefix along with the code
  const withoutPrefix = String(code ?? "").replace(/^\s*[NO]\d+ [+\- ]?/, "");
  const wanted = [code, withoutPrefix].filter((text) => normalize(text));
  if (wanted.length === 0) return null;

  const matches = lines.filter((row) => wanted.some((text) => isSameLine(text, row.text)));
  const claimed = matches.find((row) => row.id === String(lineId ?? "").trim());
  if (claimed) return claimed;

  return matches.length === 1 ? matches[0] : null;
}

/** The commented row with a few rows of the same hunk around it, for display. */
export function snippetAround(rows, row, context = 3) {
  const at = rows.indexOf(row);
  let start = at;
  let end = at;
  while (start > 0 && at - start < context && rows[start - 1].type !== "hunk") start--;
  while (end < rows.length - 1 && end - at < context && rows[end + 1].type !== "hunk") end++;

  return rows.slice(start, end + 1).map(({ type, oldLine, newLine, text }, i) => ({
    type,
    oldLine,
    newLine,
    text,
    target: start + i === at,
  }));
}

/**
 * Build GitLab's text position. Added lines take new_line, removed lines take
 * old_line, and unchanged lines need both.
 */
export function toPosition(row, shas, diff) {
  const position = {
    position_type: "text",
    base_sha: shas.base_sha,
    start_sha: shas.start_sha || shas.base_sha,
    head_sha: shas.head_sha,
    old_path: diff.old_path,
    new_path: diff.new_path,
  };
  if (row.newLine) position.new_line = row.newLine;
  if (row.oldLine) position.old_line = row.oldLine;
  return position;
}
