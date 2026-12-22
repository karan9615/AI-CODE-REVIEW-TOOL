import test from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { mrService } from "../src/services/mrService.js";
import { getAvailableModels } from "../src/config/aiConfig.js";

const DIFF = `@@ -10,3 +10,4 @@
 function a(u) {
+  const name = u.name.trim();
+  return name;
-  return u;
 }
`;
const finding = (extra = {}) => ({
  filePath: "src/a.js",
  lineId: "N11",
  code: "const name = u.name.trim();",
  category: "bug",
  severity: "high",
  comment: "**Issue:** u.name can be null.",
  ...extra,
});

/** Fake GitLab and Mistral behind axios. Returns the list of GitLab writes. */
function fakeApis({ review, content = { title: "Add name", description: "Adds name" }, diffs, discussions = [[]] }) {
  const writes = [];
  axios.defaults.adapter = async (config) => {
    const reply = (data, status = 200, headers = {}) => {
      const response = { data: JSON.stringify(data), status, headers, config };
      if (status >= 400) throw new axios.AxiosError(`Request failed with status code ${status}`, "ERR", config, {}, response);
      return response;
    };
    const url = config.url;
    const body = config.data ? JSON.parse(config.data) : undefined;

    if (url.includes("mistral.ai")) {
      const prompt = body.messages[0].content;
      const answer = prompt.includes("Merge Request title and description based ONLY") ? content : review(prompt);
      if (answer === null) return reply({ message: "Unauthorized" }, 401);
      return reply({ choices: [{ message: { content: JSON.stringify(answer) } }] });
    }
    if (config.method !== "get") {
      writes.push({ method: config.method, url, body });
      return reply({ iid: 7, web_url: "https://gitlab.com/mr/7" }, 201);
    }
    if (url.endsWith("/compare")) return reply({ diffs: [{ new_path: "src/a.js", diff: DIFF }] });
    if (url.endsWith("/changes")) return reply({ changes: diffs || [{ old_path: "src/a.js", new_path: "src/a.js", diff: DIFF }] });
    if (url.endsWith("/tree")) return reply([]);
    if (url.endsWith("/discussions")) {
      const page = config.params.page;
      return reply(discussions[page - 1], 200, { "x-next-page": page < discussions.length ? String(page + 1) : "" });
    }
    return reply({
      iid: 7, state: "opened", title: "Mine", description: "Mine", source_branch: "x",
      diff_refs: { base_sha: "b", start_sha: "s", head_sha: "h" },
    });
  };
  return writes;
}

const review = () => mrService.reviewExistingMR("token", 1, 7, "mistral-large", "key");
const inline = (writes) => writes.filter((w) => w.url.endsWith("/discussions"));
const notes = (writes) => writes.filter((w) => w.url.endsWith("/notes")).map((w) => w.body.body);

test("AI failure is an error and writes nothing to the MR", async () => {
  const writes = fakeApis({ review: () => null });
  await assert.rejects(review(), /AI review failed/);
  assert.deepEqual(writes, []);
});

test("malformed AI answer is a failure, not an all-clear", async () => {
  const writes = fakeApis({ review: () => ({ result: "fine" }) });
  await assert.rejects(review(), /AI review failed/);
  assert.deepEqual(writes, []);
});

test("review never changes the title or description", async () => {
  const writes = fakeApis({ review: () => ({ comments: [finding()] }) });
  await review();
  assert.equal(writes.some((w) => w.method === "put"), false);
});

test("clean review posts the all-clear", async () => {
  const writes = fakeApis({ review: () => ({ comments: [] }) });
  const result = await review();
  assert.equal(result.comments.status, "clean");
  assert.match(notes(writes)[0], /No major issues found/);
});

test("partly failed review says so and keeps its findings", async () => {
  const big = `@@ -0,0 +1,1 @@\n+${"x".repeat(26000)}`;
  const writes = fakeApis({
    diffs: [
      { old_path: "src/a.js", new_path: "src/a.js", diff: DIFF },
      { old_path: "src/big.js", new_path: "src/big.js", diff: big },
    ],
    review: (prompt) => (prompt.includes("### File: src/big.js") ? null : { comments: [finding()] }),
  });
  const { comments } = await review();
  assert.equal(comments.status, "partial");
  assert.equal(inline(writes).length, 1);
  assert.match(notes(writes)[0], /1 of 2 parts/);
});

test("a human comment on the file does not suppress findings", async () => {
  const human = { notes: [{ body: "nit: rename", position: { new_path: "src/a.js", new_line: 11 } }] };
  const writes = fakeApis({ review: () => ({ comments: [finding()] }), discussions: [[human]] });
  const { comments } = await review();
  assert.equal(comments.posted, 1);
  assert.equal(inline(writes)[0].body.position.new_line, 11);
});

test("the same finding is not posted twice, even from a later page", async () => {
  let writes = fakeApis({ review: () => ({ comments: [finding()] }) });
  await review();
  const posted = { notes: [{ body: inline(writes)[0].body.body }] };

  writes = fakeApis({
    review: () => ({ comments: [finding({ comment: "**Issue:** Reworded." })] }),
    discussions: [[], [posted]],
  });
  const { comments } = await review();
  assert.deepEqual(writes, []);
  assert.equal(comments.duplicates, 1);
  assert.equal(comments.status, "issues");
});

test("a finding without a confirmed line goes to the summary", async () => {
  const writes = fakeApis({ review: () => ({ comments: [finding({ code: "eval(input)" })] }) });
  const { comments } = await review();
  assert.equal(inline(writes).length, 0);
  assert.match(notes(writes)[0], /without a confirmed line[\s\S]*src\/a\.js/);
  assert.equal(comments.posted, 1);
});

test("create does not open an MR when the AI cannot write its content", async () => {
  const writes = fakeApis({ review: () => null, content: null });
  await assert.rejects(
    mrService.createAndReviewMR("token", 1, "mistral-large", { source_branch: "x", target_branch: "main" }, "key"),
  );
  assert.deepEqual(writes, []);
});

test("create reports a failed review on the MR it opened", async () => {
  const writes = fakeApis({ review: () => null });
  const result = await mrService.createAndReviewMR("token", 1, "mistral-large", { source_branch: "x", target_branch: "main" }, "key");
  assert.equal(result.comments.status, "failed");
  assert.match(notes(writes)[0], /has not been reviewed/);
});

test("no Gemini model that Google has shut down is offered", () => {
  const google = getAvailableModels().filter((m) => m.provider === "google").map((m) => m.config.model);
  assert.equal(google.some((m) => /gemini-(1\.5|2\.0)|3\.1-flash-lite-preview/.test(m)), false);
});
