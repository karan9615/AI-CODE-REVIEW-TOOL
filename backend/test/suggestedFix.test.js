import test from "node:test";
import assert from "node:assert/strict";
import { parseDiff, resolveAnchor } from "../src/review/lineMapper.js";
import { cleanFix, resolveFix, toPlainFix, toSuggestion } from "../src/review/suggestedFix.js";

const rows = parseDiff(`@@ -10,5 +10,6 @@
 function load(id) {
-  const s = get(id);
+  const s = find(id);
+  log(s.name);
   return s;
 }
@@ -40,2 +41,3 @@
 a();
+b();
 a();`);
const at = (lineId, code) => resolveAnchor(rows, { lineId, code });
const LOG = at("N12", "log(s.name);");
const resolve = (original, replacement, row = LOG) => resolveFix(rows, row, cleanFix({ original, replacement }));

test("replaces the commented line and its neighbours", () => {
  assert.deepEqual(resolve("  log(s.name);", "  log(s?.name);"), {
    original: "  log(s.name);", replacement: "  log(s?.name);", startLine: 12, above: 0, below: 0,
  });
  const wide = resolve("  const s = find(id);\n  log(s.name);\n  return s;", "  return find(id);");
  assert.deepEqual([wide.startLine, wide.above, wide.below], [11, 1, 1]);
  assert.equal(toSuggestion(wide), "```suggestion:-1+1\n  return find(id);\n```");
});

test("works on an unchanged line, but not on a deleted one", () => {
  assert.equal(resolve("  return s;", "  return s || null;", at("N13", "return s;")).startLine, 13);
  assert.equal(resolve("  const s = get(id);", "  x();", at("O11", "const s = get(id);")), null);
});

test("refuses code that is not there, not next to the comment, or in two hunks", () => {
  assert.equal(resolve("  log(s.title);", "  x();"), null);
  assert.equal(resolve("function load(id) {", "function load() {"), null);
  assert.equal(resolve("}\na();", "x();", at("N14", "}")), null);
  assert.equal(resolve("", "x();"), null);
});

test("restores shared indentation, and refuses when it cannot", () => {
  const fix = resolve("log(s.name);\nreturn s;", "if (s) {\n  log(s.name);\n}\n\nreturn s;");
  assert.equal(fix.replacement, "  if (s) {\n    log(s.name);\n  }\n\n  return s;");
  assert.equal(fix.original, "  log(s.name);\n  return s;");
  assert.equal(resolve("log(s.name);\n  return s;", "x();"), null);
  assert.equal(resolve("      log(s.name);", "      x();"), null);
});

test("refuses incomplete code and changes nothing", () => {
  for (const code of ["  // ...", "  # rest of the code...", "  ...", "  /* … */"]) {
    assert.equal(resolve("  log(s.name);", `  x();\n${code}`), null, code);
  }
  assert.ok(resolve("  log(s.name);", "  log(...s.names);"));
  assert.equal(resolve("  log(s.name);", "  log(s.name);"), null);
});

test("accepts fenced code and copied line IDs", () => {
  assert.equal(resolve("```js\n  log(s.name);\n```", "```js\n  log(s);\n```").replacement, "  log(s);");
  assert.equal(resolve("N12 +  log(s.name);", "N12 +  log(s);").replacement, "  log(s);");
});

test("malformed fixes are ignored", () => {
  for (const fix of [undefined, null, "code", {}, { original: "x" }, { original: 1, replacement: "" }]) {
    assert.equal(resolveFix(rows, LOG, cleanFix(fix)), null);
  }
});

test("removes lines, and survives backticks in the code", () => {
  const removed = resolve("  log(s.name);", "");
  assert.equal(toSuggestion(removed), "```suggestion:-0+0\n```");
  assert.match(toPlainFix(removed), /remove these lines/);
  assert.equal(toSuggestion(resolve("  log(s.name);", "  ```")), "````suggestion:-0+0\n  ```\n````");
});

test("does not mix line endings", () => {
  const crlf = parseDiff("@@ -1,0 +1,1 @@\n+a();\r");
  assert.equal(resolveFix(crlf, crlf[1], { original: "a();", replacement: "b();" }), null);
});
