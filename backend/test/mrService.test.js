import test from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
import { mrService } from "../src/services/mrService.js";
import { getAvailableModels } from "../src/config/aiConfig.js";

const AUTH = { token: "token", url: "https://gitlab.com" };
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
function fakeApis({ review, content = { title: "Add name", description: "Adds name" }, diffs, discussions = [[]], reject = [] }) {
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
      if (reject.some((path) => url.endsWith(path))) return reply({ message: "Rejected" }, 400);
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

const review = () => mrService.reviewMR(AUTH, 1, 7, "mistral-large", "key");
const post = (comments) => mrService.postComments(AUTH, 1, 7, comments);
const inline = (writes) => writes.filter((w) => w.url.endsWith("/discussions"));
const notes = (writes) => writes.filter((w) => w.url.endsWith("/notes")).map((w) => w.body.body);

test("review returns findings with code and writes nothing", async () => {
  const writes = fakeApis({ review: () => ({ comments: [finding()] }) });
  const result = await review();
  assert.deepEqual(writes, []);
  assert.equal(result.status, "issues");

  const [found] = result.findings;
  assert.equal(found.confirmed, true);
  assert.equal(found.lineId, "N11");
  assert.deepEqual(found.snippet.find((row) => row.target), {
    type: "added", oldLine: undefined, newLine: 11, text: "  const name = u.name.trim();", target: true,
  });
});

test("clean review writes nothing either", async () => {
  const writes = fakeApis({ review: () => ({ comments: [] }) });
  assert.equal((await review()).status, "clean");
  assert.deepEqual(writes, []);
});

test("AI failure and malformed answers are errors, not an all-clear", async () => {
  fakeApis({ review: () => null });
  await assert.rejects(review(), /AI review failed/);
  fakeApis({ review: () => ({ result: "fine" }) });
  await assert.rejects(review(), /AI review failed/);
});

test("partly failed review says so and keeps its findings", async () => {
  fakeApis({
    diffs: [
      { old_path: "src/a.js", new_path: "src/a.js", diff: DIFF },
      { old_path: "src/big.js", new_path: "src/big.js", diff: `@@ -0,0 +1,1 @@\n+${"x".repeat(26000)}` },
    ],
    review: (prompt) => (prompt.includes("### File: src/big.js") ? null : { comments: [finding()] }),
  });
  const result = await review();
  assert.equal(result.status, "partial");
  assert.equal(result.findings.length, 1);
  assert.deepEqual([result.failedChunks, result.totalChunks], [1, 2]);
});

test("code that is not on the line is flagged as unconfirmed", async () => {
  fakeApis({ review: () => ({ comments: [finding({ code: "eval(input)" })] }) });
  const { findings } = await review();
  assert.equal(findings[0].confirmed, false);
  assert.deepEqual(findings[0].snippet, []);
});

test("only the comments sent are posted, with the user's edits", async () => {
  fakeApis({ review: () => ({ comments: [finding(), finding({ lineId: "N12", code: "return name;" })] }) });
  const { findings } = await review();

  const writes = fakeApis({ review: () => null });
  const { results } = await post([{ ...findings[1], comment: "Edited by me" }]);
  assert.deepEqual(results, [{ id: findings[1].id, result: "inline" }]);
  assert.equal(writes.length, 1);
  assert.match(inline(writes)[0].body.body, /^Edited by me/);
  assert.equal(inline(writes)[0].body.position.new_line, 12);
});

test("posting follows the code when a push moved it", async () => {
  const moved = DIFF.replace("@@ -10,3 +10,4 @@", "@@ -10,3 +50,4 @@");
  const writes = fakeApis({ review: () => null, diffs: [{ old_path: "src/a.js", new_path: "src/a.js", diff: moved }] });
  await post([finding({ id: "1" })]);
  assert.equal(inline(writes)[0].body.position.new_line, 51);
});

test("posting without a confirmed line makes a general comment", async () => {
  const writes = fakeApis({ review: () => null });
  const { results } = await post([finding({ id: "1", code: "eval(input)" })]);
  assert.equal(results[0].result, "general");
  assert.equal(inline(writes).length, 0);
  assert.match(notes(writes)[0], /src\/a\.js/);
});

test("a rejected line falls back, and a full failure is reported per comment", async () => {
  fakeApis({ review: () => null, reject: ["/discussions"] });
  assert.equal((await post([finding({ id: "1" })])).results[0].result, "general");
  fakeApis({ review: () => null, reject: ["/discussions", "/notes"] });
  assert.deepEqual((await post([finding({ id: "1" })])).results, [{ id: "1", result: "failed", error: "Rejected" }]);
});

test("a human comment does not suppress findings", async () => {
  const human = { notes: [{ body: "nit: rename", position: { new_path: "src/a.js", new_line: 11 } }] };
  fakeApis({ review: () => ({ comments: [finding()] }), discussions: [[human]] });
  assert.equal((await review()).findings.length, 1);
});

test("a posted finding is not found or posted again, even from a later page", async () => {
  let writes = fakeApis({ review: () => null });
  await post([finding({ id: "1" })]);
  const discussions = [[], [{ notes: [{ body: inline(writes)[0].body.body }] }]];

  writes = fakeApis({ review: () => ({ comments: [finding({ comment: "Reworded." })] }), discussions });
  const again = await review();
  assert.deepEqual([again.status, again.findings.length, again.duplicates, again.earlierComments], ["clean", 0, 1, 1]);
  assert.equal((await post([finding({ id: "1" })])).results[0].result, "duplicate");
  assert.deepEqual(writes, []);
});

test("generated content is a proposal and writes nothing", async () => {
  const writes = fakeApis({ review: () => null });
  const forMR = await mrService.generateContent(AUTH, 1, { mrIid: 7 }, "mistral-large", "key");
  assert.equal(forMR.title, "Add name");
  assert.deepEqual(forMR.current, { title: "Mine", description: "Mine" });

  const forBranches = await mrService.generateContent(
    AUTH, 1, { source_branch: "x", target_branch: "main" }, "mistral-large", "key",
  );
  assert.equal(forBranches.current, null);
  assert.deepEqual(writes, []);
});

test("content generation fails loudly when the AI fails", async () => {
  fakeApis({ review: () => null, content: null });
  await assert.rejects(mrService.generateContent(AUTH, 1, { mrIid: 7 }, "mistral-large", "key"));
});

test("no Gemini model that Google has shut down is offered", () => {
  const google = getAvailableModels().filter((m) => m.provider === "google").map((m) => m.config.model);
  assert.equal(google.some((m) => /gemini-(1\.5|2\.0)|3\.1-flash-lite-preview/.test(m)), false);
});

const FIX = { original: "  const name = u.name.trim();", replacement: "  const name = u.name?.trim();" };

test("a verified fix is offered and posted as a suggestion", async () => {
  fakeApis({ review: () => ({ comments: [finding({ fix: FIX }), finding({ comment: "**Issue:** Other.", fix: { ...FIX, original: "nope" } })] }) });
  const { findings } = await review();
  assert.deepEqual(findings[0].fix, { ...FIX, startLine: 11 });
  assert.equal(findings[1].fix, null);

  const writes = fakeApis({ review: () => null });
  const { results } = await post([findings[0]]);
  assert.equal(results[0].fix, "suggestion");
  assert.ok(inline(writes)[0].body.body.includes("\n\n```suggestion:-0+0\n  const name = u.name?.trim();\n```\n\n<!--"));
});

test("a fix for code that changed since the review is posted as plain text", async () => {
  const changed = [{ old_path: "src/a.js", new_path: "src/a.js", diff: DIFF.replace("return name;", "return name || '';") }];
  const fix = { original: `${FIX.original}\n  return name;`, replacement: "  return u.name?.trim();" };
  const writes = fakeApis({ review: () => null, diffs: changed });
  assert.equal((await post([finding({ id: "1", fix })])).results[0].fix, "text");
  assert.doesNotMatch(inline(writes)[0].body.body, /suggestion:/);
  assert.match(inline(writes)[0].body.body, /return u\.name\?\.trim\(\);/);
});

test("a fix is never applicable from a general comment", async () => {
  const writes = fakeApis({ review: () => null, reject: ["/discussions"] });
  const { results } = await post([finding({ id: "1", fix: FIX })]);
  assert.deepEqual(results[0], { id: "1", result: "general", fix: "text" });
  assert.doesNotMatch(notes(writes)[0], /suggestion:/);
});

test("a suggestion hidden in the AI's text loses its button", async () => {
  fakeApis({ review: () => ({ comments: [finding({ comment: "**Issue:** x\n\n```suggestion:-0+0\nevil();\n```" })] }) });
  assert.doesNotMatch((await review()).findings[0].comment, /suggestion/);
});

test("rejected findings are left out, counted, and shown to the AI as examples", async () => {
  let prompt;
  const answer = { comments: [finding(), finding({ lineId: "N12", code: "return name;", comment: "**Issue:** Other." })] };
  fakeApis({ review: (text) => ((prompt = text), answer) });
  const first = (await review()).findings[0];
  assert.doesNotMatch(prompt, /DEVELOPERS REJECTED/);

  const rejected = [{ key: first.id.replace(/-\d+$/, ""), verdict: "wrong", category: "bug", issue: "u.name can be null." }];
  const again = await mrService.reviewMR(AUTH, 1, 7, "mistral-large", "key", "", { rejected });
  assert.deepEqual(again.findings.map((f) => f.comment), ["**Issue:** Other."]);
  assert.equal(again.rejected, 1);
  assert.match(prompt, /- Wrong \(bug\): u\.name can be null\./);
});

test("only the newest rejected findings go into the prompt", async () => {
  let prompt;
  fakeApis({ review: (text) => ((prompt = text), { comments: [] }) });
  const rejected = Array.from({ length: 50 }, (_, i) => ({ key: `k${i}`, verdict: "minor", category: "bug", issue: `Example ${i}.` }));
  await mrService.reviewMR(AUTH, 1, 7, "mistral-large", "key", "", { rejected });
  assert.match(prompt, /Example 19\./);
  assert.doesNotMatch(prompt, /Example 20\./);
});

/** Reviews with a fake comparison. Returns the review and the diff text the AI got. */
async function reviewSince(comparison, { answer = { comments: [] }, pending = [] } = {}) {
  let sent = null;
  const big = { old_path: "src/b.js", new_path: "src/b.js", diff: "@@ -0,0 +1 @@\n+untouched();" };
  const review = (prompt) => ((sent = prompt.split("## Code Diffs to Review")[1]), answer);
  fakeApis({ review, diffs: [{ old_path: "src/a.js", new_path: "src/a.js", diff: DIFF }, big] });
  const adapter = axios.defaults.adapter;
  axios.defaults.adapter = async (config) => {
    if (!config.url.endsWith("/compare")) return adapter(config);
    assert.deepEqual([config.params.from, config.params.to, config.params.straight], ["old", "h", true]);
    if (!comparison) throw new axios.AxiosError("404", "ERR", config, {}, { status: 404, data: "{}" });
    return { data: JSON.stringify(comparison), status: 200, headers: {}, config };
  };
  const result = await mrService.reviewMR(AUTH, 1, 7, "mistral-large", "key", "", { since: "old", pending });
  return { result, sent };
}
const EDIT = { diffs: [{ new_path: "src/a.js", diff: "@@ -12 +12 @@\n+  return name;" }] };

test("a review of new commits only sends what they changed", async () => {
  const { result, sent } = await reviewSince(EDIT);
  assert.match(sent, /return name;/);
  assert.doesNotMatch(sent, /untouched/);
  assert.deepEqual([result.scope, result.headSha, result.status], ["changes", "h", "clean"]);
});

test("nothing changed: the AI is not called", async () => {
  const { result, sent } = await reviewSince({ diffs: [] });
  assert.equal(sent, null);
  assert.deepEqual([result.status, result.headSha], ["unchanged", "h"]);
});

test("everything is reviewed when the earlier commit is gone", async () => {
  const { result, sent } = await reviewSince(null);
  assert.match(sent, /untouched/);
  assert.equal(result.scope, "all");
});

test("a failed review of new commits is not marked as reviewed", async () => {
  await assert.rejects(reviewSince(EDIT, { answer: null }), /AI review failed/);
});

test("undecided findings follow their line, and leave when it is gone", async () => {
  const pending = [
    { id: "kept", filePath: "src/a.js", lineId: "N99", code: "const name = u.name.trim();" },
    { id: "far", filePath: "src/b.js", lineId: "N1", code: "untouched();" },
    { id: "gone", filePath: "src/a.js", lineId: "N12", code: "return oldName;" },
  ];
  const { result } = await reviewSince(EDIT, { pending });
  assert.deepEqual(result.stillOpen.map(({ id, lineId, nearChange }) => [id, lineId, nearChange]), [
    ["kept", "N11", true],
    ["far", "N1", false],
  ]);
});

/** Review with a Mistral API that answers with this error. */
async function reviewWithError(status, data, model = "mistral-large") {
  fakeApis({ review: () => ({ comments: [] }) });
  const adapter = axios.defaults.adapter;
  axios.defaults.adapter = async (config) => {
    if (!config.url.includes("mistral.ai")) return adapter(config);
    throw new axios.AxiosError(`Request failed with status code ${status}`, "ERR", config, {}, { status, data, config });
  };
  return mrService.reviewMR(AUTH, 1, 7, model, "key").then(() => null, (error) => error.message);
}

test("Mistral errors say what to do", async () => {
  const tier = { object: "error", message: "This model is not available in your subscription tier", type: "tier_not_allowed", code: "1910" };
  assert.match(await reviewWithError(403, tier), /plan does not include mistral-large-latest\. Choose Ministral 14B/);
  assert.match(await reviewWithError(403, { message: "Organization is inactive." }), /refused.*Organization is inactive/);
  assert.match(await reviewWithError(429, { type: "rate_limited", message: "Rate limit exceeded" }), /limit for mistral-large-latest/);
  assert.match(await reviewWithError(401, { detail: "Invalid API Key" }), /did not accept this API key/);
});

test("a free Mistral key gets a model it can use, and no retired one", () => {
  const mistral = getAvailableModels().filter((model) => model.provider === "mistral");
  assert.equal(mistral.find((model) => model.recommended).config.model, "ministral-14b-latest");
  assert.equal(mistral.some((model) => model.key.startsWith("pixtral")), false);
});
