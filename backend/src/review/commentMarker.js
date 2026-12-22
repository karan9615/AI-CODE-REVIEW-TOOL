import { createHash } from "crypto";

const MARKER = /<!-- ai-review:([a-f0-9]{16}) -->/g;

/** Stable key for "this kind of issue on this line of code in this file". */
export function commentKey({ filePath, code, category }) {
  const line = String(code ?? "").replace(/\s+/g, " ").trim();
  const kind = String(category ?? "").toLowerCase().trim();
  return createHash("sha256")
    .update(`${filePath}\n${line}\n${kind}`)
    .digest("hex")
    .slice(0, 16);
}

/** Append a marker that GitLab stores but does not display. */
export const withMarker = (body, key) => `${body}\n\n<!-- ai-review:${key} -->`;

/** Collect the keys of every AI comment already on the MR. */
export function findMarkers(bodies) {
  const keys = new Set();
  for (const body of bodies) {
    for (const match of String(body ?? "").matchAll(MARKER)) keys.add(match[1]);
  }
  return keys;
}
