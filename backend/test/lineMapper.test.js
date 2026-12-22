import test from "node:test";
import assert from "node:assert/strict";
import { parseDiff, renderRows, resolveAnchor, toPosition } from "../src/review/lineMapper.js";

const DIFF = `@@ -10,7 +10,6 @@
 function a() {
   const x = 1;
   const y = 2;
-  legacyCall(x);
-  legacyCall(y);
+  modernCall(x, y);
   return x;
 }
@@ -60,3 +59,4 @@
 function b(u) {
+  return u.name.trim();
 }
 // end
\\ No newline at end of file`;

const rows = parseDiff(DIFF);
const shas = { base_sha: "b", start_sha: "s", head_sha: "h" };
const diff = { old_path: "src/old.js", new_path: "src/a.js" };
const lines = (finding) => {
  const row = resolveAnchor(rows, finding);
  if (!row) return null;
  const { old_line, new_line } = toPosition(row, shas, diff);
  return { old_line, new_line };
};

test("renders IDs in the original diff order", () => {
  const text = renderRows(rows);
  assert.match(text, /N12 {4}const y = 2;\nO13 - {2}legacyCall\(x\);\nO14 - {2}legacyCall\(y\);\nN13 \+ {2}modernCall/);
});

test("added line sends only new_line", () => {
  assert.deepEqual(lines({ lineId: "N60", code: "  return u.name.trim();" }), { old_line: undefined, new_line: 60 });
});

test("deleted line sends only old_line", () => {
  assert.deepEqual(lines({ lineId: "O14", code: "legacyCall(y);" }), { old_line: 14, new_line: undefined });
});

test("unchanged line sends both lines", () => {
  assert.deepEqual(lines({ lineId: "N14", code: "return x;" }), { old_line: 15, new_line: 14 });
});

test("wrong ID is corrected when the code is unique", () => {
  assert.deepEqual(lines({ lineId: "N57", code: "return u.name.trim();" }), { old_line: undefined, new_line: 60 });
});

test("copied line prefix is ignored", () => {
  assert.deepEqual(lines({ lineId: "N13", code: "N13 +  modernCall(x, y);" }), { old_line: undefined, new_line: 13 });
});

test("does not guess when the code is ambiguous, invented or missing", () => {
  assert.equal(lines({ lineId: "N99", code: "}" }), null);
  assert.equal(lines({ lineId: "N13", code: "eval(x)" }), null);
  assert.equal(lines({ lineId: "N13" }), null);
});

test("ID picks the right line when the same code appears twice", () => {
  assert.equal(lines({ lineId: "N61", code: "}" }).new_line, 61);
});

test("renamed file keeps both paths", () => {
  const position = toPosition(rows[1], shas, diff);
  assert.equal(position.old_path, "src/old.js");
  assert.equal(position.new_path, "src/a.js");
});
