import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import axios from "axios";

process.env.SESSION_SECRET = "test";
process.env.AI_BLOCKED_PROJECTS = "99, /Acme/Secret/ ,widgets";
const { default: app } = await import("../src/app.js");
const { isPrivateFile, redactSecrets, withoutPrivateFiles } = await import("../src/review/privacy.js");
const { mrService } = await import("../src/services/mrService.js");

const SECRET = "hunter2hunter2";
const AUTH = { token: "t", url: "https://gitlab.com" };
let state;
let server;
const logs = [];

before(() => {
  for (const method of ["log", "warn", "error", "info"]) console[method] = (...args) => logs.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
  server = app.listen(0);
  axios.defaults.adapter = async (config) => {
    const url = decodeURIComponent(config.url);
    const reply = (data) => ({ data: typeof data === "string" ? data : JSON.stringify(data), status: 200, headers: {}, config });
    state.urls.push(url);
    if (url.includes("mistral.ai")) {
      state.prompts.push(JSON.parse(config.data).messages[0].content);
      return reply({ choices: [{ message: { content: state.answer } }] });
    }
    if (/^\/projects\/\d+$/.test(url)) return reply({ id: 5, path_with_namespace: state.path });
    if (url.endsWith("/changes")) return reply({ changes: state.diffs });
    if (url.endsWith("/compare")) return reply({ diffs: state.diffs });
    if (url.endsWith("/tree")) return reply(state.files.map((path) => ({ path, name: path.split("/").pop(), type: "blob" })));
    if (url.endsWith("/raw")) return reply(state.content(url));
    if (url.endsWith("/discussions")) return reply(state.discussions);
    return reply({ iid: 7, state: "opened", title: "x", description: "", source_branch: "x", diff_refs: { base_sha: "b", start_sha: "s", head_sha: "h" } });
  };
});
after(() => server.close());

const setup = (extra = {}) => {
  state = { urls: [], prompts: [], answer: '{"comments":[]}', path: "me/app", diffs: [], files: [], discussions: [], content: () => "", ...extra };
};
const diff = (path, line, old_path = path) => ({ old_path, new_path: path, diff: `@@ -0,0 +1 @@\n+${line}` });
const review = () => mrService.reviewMR(AUTH, 5, 7, "mistral-large", "key");

test("recognizes files that hold secrets, and leaves code alone", () => {
  for (const path of [".env", "app/.env.production", ".env.example", ".envrc", "config/prod.env", "certs/server.key", "a.pem", "id_rsa", ".npmrc", "config/secrets.yml", "credentials.json", "service-account-prod.json", "infra/prod.tfvars", ".aws/config", ".ENV"]) {
    assert.equal(isPrivateFile(path), true, path);
  }
  for (const path of ["src/env.js", "src/environment.prod.ts", "envConfig.js", "src/keys.js", "secretsService.js", "tokenBudget.js", "README.md", "src/credentials.js"]) {
    assert.equal(isPrivateFile(path), false, path);
  }
  assert.deepEqual(withoutPrivateFiles([diff("notes.txt", "x", ".env")]).withheld, ["notes.txt"]);
});

test("removes secret values", () => {
  for (const text of [
    `const password = "${SECRET}";`, `DB_PASSWORD=${SECRET}`, `password: ${SECRET}`, `"apiKey": "${SECRET}"`,
    `spring.datasource.password=${SECRET}`, `{\\"client_secret\\":\\"${SECRET}\\"}`, `postgres://app:${SECRET}@db/x`,
    `N12 +  - API_TOKEN: ${SECRET}`, `-----BEGIN RSA PRIVATE KEY-----\n${SECRET}\n-----END RSA PRIVATE KEY-----`,
    `N1 +-----BEGIN PRIVATE KEY-----\nN2 +${SECRET}`,
  ]) {
    const result = redactSecrets(text);
    assert.equal(result.includes(SECRET), false, text);
    assert.match(result, /\[secret removed\]/, text);
  }
  const tokens = [`glpat-${"a1".repeat(10)}`, `ghp_${"a1".repeat(18)}`, `AKIA${"A1".repeat(8)}`, `AIza${"a1".repeat(17)}`, `sk-proj-${"a1".repeat(12)}`, `N3 +${"Ab1/".repeat(16)}`];
  for (const token of tokens) assert.match(redactSecrets(token), /secret removed/, token);
});

test("leaves ordinary code as it is", () => {
  const code = [
    "const token = getToken1(user);", "token: config.token1,", "const password = req.body.password2;", "MAX_TOKENS = 100000000",
    "if (!token) return null;", "const token = `${prefix}1234567`;", 'fetch("https://example.com:8080/a@b")', "headers.authorization?.match(/^Bearer/)",
    "import { tokenBudget } from './tokenBudget.js';", "password.length >= 12345",
  ].join("\n");
  assert.equal(redactSecrets(code), code);
});

test("an .env file never reaches the AI, whichever way it comes up", async () => {
  setup({
    diffs: [diff(".env", `KEY=${SECRET}`), diff("src/a.js", 'import x from "./.env.js";')],
    files: [".env", "src/.env.js", "src/a.js", "README.md"],
    content: (url) => (url.includes("a.js/raw") ? 'import x from "./.env.js";' : url.includes("README") ? "docs" : SECRET),
    discussions: [{ notes: [{ body: `leaked ${SECRET}`, position: { new_path: ".env", new_line: 1 } }] }],
  });
  const result = await review();
  assert.equal(state.prompts.length, 1);
  assert.equal(state.prompts[0].includes(SECRET), false);
  assert.doesNotMatch(state.prompts[0], /- \.env|File: \.env/);
  assert.equal(state.urls.some((url) => url.includes("/files/") && url.includes(".env")), false, "not even read");
  assert.deepEqual(result.withheld, [".env"]);
});

test("nothing is sent when only private files changed", async () => {
  setup({ diffs: [diff(".env", `KEY=${SECRET}`)] });
  const result = await review();
  assert.deepEqual([result.status, result.withheld, state.prompts.length], ["skipped", [".env"], 0]);
  await assert.rejects(mrService.generateContent(AUTH, 5, { mrIid: 7 }, "mistral-large", "key"), /never sent to the AI/);
  await assert.rejects(mrService.generateContent(AUTH, 5, { source_branch: "a", target_branch: "b" }, "mistral-large", "key"), /never sent/);
  assert.equal(state.prompts.length, 0);
});

test("a removed secret can still be reported and fixed on its line", async () => {
  const line = `const password = "${SECRET}";`;
  const seen = 'const password = "[secret removed]";';
  const finding = (replacement) => ({ filePath: "src/a.js", lineId: "N1", code: seen, category: "security", severity: "critical", comment: "**Issue:** Hardcoded.", fix: { original: seen, replacement } });
  setup({ diffs: [diff("src/a.js", line)], answer: JSON.stringify({ comments: [finding("const password = process.env.PASSWORD;")] }) });
  const [found] = (await review()).findings;
  assert.ok(state.prompts[0].includes(`N1 +${seen}`));
  assert.deepEqual([found.confirmed, found.code, found.fix.original], [true, line, line]);

  setup({ diffs: [diff("src/a.js", line)], answer: JSON.stringify({ comments: [finding(`${seen} // same`)] }) });
  assert.equal((await review()).findings[0].fix, null);
});

test("the prompt itself has nothing that looks like a secret", async () => {
  setup({ diffs: [diff("src/a.js", "x();")] });
  await review();
  assert.equal(state.prompts[0].split("[secret removed]").length, 2, "only the sentence that explains it");
});

test("an unreadable AI answer is not written to the log", async () => {
  setup({ diffs: [diff("src/a.js", "x();")], answer: "{ broken secretBusinessLogic()" });
  await assert.rejects(review());
  assert.equal(logs.join("\n").includes("secretBusinessLogic"), false);
});

const call = async (path, body) => {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: "Bearer t", "content-type": "application/json", "x-ai-api-key": "key" },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
};
const ask = (projectId, extra) => call("/review-mr", { projectId, mrIid: 7, model: "mistral-large", ...extra });

test("blocked projects cannot be sent, by ID or by path", async () => {
  setup({ diffs: [diff("src/a.js", "x();")] });
  assert.equal((await ask(99)).status, 403);
  assert.deepEqual(state.urls, [], "GitLab is not even asked");
  for (const path of ["acme/secret", "Acme/Secret/api", "widgets/app"]) {
    setup({ path });
    assert.equal((await ask(5)).status, 403, path);
    assert.equal((await call("/generate-content", { projectId: 5, mrIid: 7, model: "mistral-large" })).status, 403);
    assert.equal(state.prompts.length, 0);
    assert.equal((await call("/projects/5")).body.ai_blocked, true);
  }
  setup({ path: "widgets-2/app", diffs: [diff("src/a.js", "x();")] });
  assert.equal((await ask(5)).status, 200);
  assert.equal((await call("/projects/5")).body.ai_blocked, false);
});

test("review requests say which projects are blocked", async () => {
  setup();
  const adapter = axios.defaults.adapter;
  const mr = (id, full) => ({ id, iid: 1, project_id: id, references: { full } });
  axios.defaults.adapter = async (config) =>
    config.url === "/merge_requests" ? { data: JSON.stringify([mr(1, "acme/secret/api!1"), mr(2, "me/app!1"), mr(99, "x/y!1")]), status: 200, headers: {}, config } : adapter(config);
  const { body } = await call("/review-requests");
  axios.defaults.adapter = adapter;
  assert.deepEqual(body.map((item) => item.project.ai_blocked), [true, false, true]);
});

test("the block cannot be avoided with another way to write the ID", async () => {
  setup({ diffs: [diff("src/a.js", "x();")] });
  for (const id of ["099", "99 ", "acme%2Fsecret", "5/../99"]) assert.equal((await ask(id)).status, 400, id);
  assert.equal((await ask(5, { mrIid: "7/../../../99/merge_requests/7" })).status, 400);
  assert.deepEqual(state.urls, []);
});

test("the server starts without a block list", () => {
  const { stdout } = spawnSync(process.execPath, ["-e", 'import("./config/envConfig.js").then((m) => console.log(JSON.stringify(m.default.blockedProjects)))'], {
    cwd: new URL("..", import.meta.url), env: { PATH: process.env.PATH, SESSION_SECRET: "x" }, encoding: "utf8",
  });
  assert.equal(stdout.trim().split("\n").at(-1), "[]");
});
