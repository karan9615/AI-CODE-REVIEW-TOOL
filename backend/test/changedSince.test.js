import test from "node:test";
import assert from "node:assert/strict";
import { changedSince, isNearEdit } from "../src/review/changedSince.js";
import { parseDiff } from "../src/review/lineMapper.js";

const file = (new_path, diff, extra = {}) => ({ new_path, old_path: new_path, diff, ...extra });
const added = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `+line ${from + i}`).join("\n");
const NEW_FILE = file("a.js", `@@ -0,0 +1,100 @@\n${added(1, 100)}`);
const reduce = (diffs, compared) => changedSince(diffs, { diffs: compared });
const ids = (diff) => parseDiff(diff.diff).filter((row) => row.type !== "hunk").map((row) => row.id);

test("keeps only the lines around an edit, with their line numbers", () => {
  const [a] = reduce([NEW_FILE, file("b.js", "@@ -1 +1 @@\n+b")], [file("a.js", "@@ -50 +50 @@\n-old\n+line 50")]);
  assert.deepEqual([ids(a)[0], ids(a).at(-1)], ["N34", "N65"]);
  assert.equal(parseDiff(a.diff).find((row) => row.id === "N50").text, "line 50");
  assert.equal(reduce([file("b.js", "@@ -1 +1 @@\n+b")], [file("a.js", "@@ -1 +1 @@\n+x")]).length, 0);
});

test("splits distant edits into parts, and keeps both line numbers right", () => {
  const mixed = file("a.js", `@@ -10,60 +10,61 @@\n ctx 10\n-gone\n+new 11\n${Array.from({ length: 50 }, (_, i) => ` ctx ${12 + i}`).join("\n")}\n+new 62\n ctx 63`);
  const [a] = reduce([mixed], [file("a.js", "@@ -11 +11 @@\n+new 11\n@@ -61 +62 @@\n+new 62")]);
  const rows = parseDiff(a.diff);
  assert.equal(rows.filter((row) => row.type === "hunk").length, 2);
  assert.ok(rows.some((row) => row.id === "O11" && row.text === "gone"));
  const last = rows.at(-1);
  assert.deepEqual([last.text, last.newLine, last.oldLine], ["ctx 63", 63, 62]);
});

test("notices removed lines, and ignores edits that leave no change behind", () => {
  const removed = [file("a.js", "@@ -20,3 +20,2 @@\n x\n-check();\n y")];
  assert.ok(ids(reduce([NEW_FILE], removed)[0]).includes("N21"));
  const diff = file("a.js", "@@ -1,3 +1,3 @@\n a\n b\n c\n@@ -90 +90 @@\n+z");
  assert.deepEqual(reduce([diff], [file("a.js", "@@ -2 +2 @@\n-changed b\n+b")]), []);
});

test("edits elsewhere in the file, such as merged changes from main, are left out", () => {
  assert.deepEqual(reduce([file("a.js", "@@ -90 +90 @@\n+z")], [file("a.js", "@@ -2 +2 @@\n+merged")]), []);
});

test("reviews a whole file when GitLab leaves out its text, but not for a rename", () => {
  assert.deepEqual(reduce([NEW_FILE], [file("a.js", "", { too_large: true })]), [NEW_FILE]);
  assert.deepEqual(reduce([NEW_FILE], [file("a.js", "", { renamed_file: true })]), []);
});

test("an incomplete comparison is not trusted", () => {
  for (const bad of [null, {}, { diffs: [], compare_timeout: true }, { diffs: Array(1000).fill(file("x", "")) }]) {
    assert.equal(changedSince([NEW_FILE], bad), null);
  }
});

test("knows which lines are close to an edit", () => {
  const [change] = reduce([NEW_FILE], [file("a.js", "@@ -50 +50 @@\n+line 50")]);
  const row = (id) => parseDiff(NEW_FILE.diff).find((r) => r.id === id);
  assert.deepEqual(["N44", "N45", "N55", "N56"].map((id) => isNearEdit(change, row(id))), [false, true, true, false]);
  assert.equal(isNearEdit(undefined, row("N50")), false);
  assert.equal(isNearEdit(NEW_FILE, row("N1")), true);
});
