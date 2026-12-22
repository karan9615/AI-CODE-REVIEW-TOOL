import { parseDiff } from "./lineMapper.js";

const CONTEXT = 15; // Unchanged lines kept around a change, so the AI can follow it
const MAX_FILES = 1000; // GitLab leaves files out of larger comparisons

/** Positions in the new file that an edit touched: added lines, and where lines were removed. */
function touchedLines(diffText) {
  const touched = new Set();
  let next = 0; // Number that the next line of the new file has
  for (const row of parseDiff(diffText)) {
    if (row.type === "hunk") {
      next = Number(row.text.match(/\+(\d+)/)[1]);
    } else if (row.type === "deleted") {
      touched.add(next);
    } else {
      if (row.type === "added") touched.add(row.newLine);
      next = row.newLine + 1;
    }
  }
  return touched;
}

/** Keep the lines near an edit. Line numbers stay the same, so comments still land correctly. */
function trimDiff(diffText, touched) {
  const lines = [];
  let oldLine = 0;
  let newLine = 0;
  let hunk = 0;
  for (const row of parseDiff(diffText)) {
    if (row.type === "hunk") {
      const [, old, next] = row.text.match(/-(\d+)(?:,\d+)? \+(\d+)/);
      oldLine = Number(old);
      newLine = Number(next);
      hunk++;
      continue;
    }
    const sign = { added: "+", deleted: "-", context: " " }[row.type];
    // Removed lines, or the line after them, sit at the position where the edit was
    const near = touched.has(newLine) || (row.type !== "deleted" && touched.has(newLine + 1));
    lines.push({ text: sign + row.text, oldLine, newLine, hunk, near });
    if (row.type !== "added") oldLine++;
    if (row.type !== "deleted") newLine++;
  }

  const keep = new Set();
  lines.forEach((line, at) => {
    if (!line.near) return;
    for (let i = Math.max(0, at - CONTEXT); i <= Math.min(lines.length - 1, at + CONTEXT); i++) {
      if (lines[i].hunk === line.hunk) keep.add(i);
    }
  });

  const kept = [...keep].sort((a, b) => a - b);
  // Context alone is not worth a review: the edit only undid earlier changes
  if (!kept.some((i) => !lines[i].text.startsWith(" "))) return "";

  return kept
    .map((i, n) => {
      const line = lines[i];
      const continues = n > 0 && kept[n - 1] === i - 1 && lines[i - 1].hunk === line.hunk;
      return continues ? line.text : `@@ -${line.oldLine} +${line.newLine} @@\n${line.text}`;
    })
    .join("\n");
}

/**
 * Reduce an MR's diffs to what changed since an earlier version.
 *
 * @param {Array} diffs - The MR's current diffs
 * @param {Object} comparison - GitLab's comparison of the earlier version with
 *   the current one
 * @returns {Array|null} Diffs to review, with the `touched` lines of the new
 *   file (missing when the whole file counts as changed), or null when GitLab's comparison is
 *   incomplete and everything has to be reviewed
 */
export function changedSince(diffs, comparison) {
  if (!Array.isArray(comparison?.diffs) || comparison.compare_timeout || comparison.diffs.length >= MAX_FILES) {
    return null;
  }
  const edits = new Map(comparison.diffs.map((diff) => [diff.new_path, diff]));

  return diffs.flatMap((diff) => {
    const edit = edits.get(diff.new_path);
    if (!edit) return [];
    if (edit.diff) {
      const touched = touchedLines(edit.diff);
      const trimmed = trimDiff(diff.diff, touched);
      return trimmed ? [{ ...diff, diff: trimmed, touched }] : [];
    }
    // GitLab omits the text of large files. A pure rename has no text either.
    return edit.renamed_file && !edit.too_large && !edit.collapsed ? [] : [diff];
  });
}

const NEARBY = 5;

/** Whether an edit was made close to a diff line. `change` is one of changedSince's diffs. */
export function isNearEdit(change, row) {
  if (!change) return false;
  if (!change.touched) return true;
  if (!row.newLine) return parseDiff(change.diff).some((other) => other.id === row.id);
  return [...change.touched].some((line) => Math.abs(line - row.newLine) <= NEARBY);
}
