import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import axios from "axios";

process.env.SESSION_SECRET = "test-secret";
process.env.GITLAB_URL = "https://gitlab.com/, https://git.example.com/gitlab";
const { default: app } = await import("../src/app.js");

const TOKEN = "glpat-SECRETSECRETSECRET12";
const AI_KEY = "sk-very-secret-ai-key";
const COMPANY = "https://git.example.com/gitlab";
const logged = [];
let server;
let base;
let requests = [];
let gitlabStatus = 200;

before(() => {
  for (const method of ["log", "warn", "error", "info"]) console[method] = (...args) => logged.push(args);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
  axios.defaults.adapter = async (config) => {
    requests.push({ url: config.baseURL + config.url, auth: config.headers.Authorization });
    if (gitlabStatus === 0) throw new axios.AxiosError("connect ECONNREFUSED", "ECONNREFUSED", config);
    const response = { data: '{"id":1,"username":"k","name":"K"}', status: gitlabStatus, headers: {}, config };
    if (gitlabStatus >= 400) throw new axios.AxiosError("failed", "ERR", config, {}, response);
    return response;
  };
});
after(() => server.close());

const call = async (path, { body, cookie, headers } = {}) => {
  requests = [];
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(cookie && { cookie }), ...headers },
    body: body && JSON.stringify(body),
  });
  const cookies = response.headers.getSetCookie().map((c) => c.split(";")[0]);
  return { status: response.status, body: await response.json(), cookie: cookies.join("; ") };
};
const signIn = (extra) => call("/auth/login", { body: { token: TOKEN, apiKey: AI_KEY, provider: "google", ...extra } });

/** Everything a reader of the cookie can get without the key. */
const readable = (cookie) =>
  cookie + cookie.split(/[;=]\s*/).map((part) => Buffer.from(part, "base64").toString("latin1")).join(" ");

test("the cookie works but does not reveal the token or AI key", async () => {
  const { status, cookie } = await signIn();
  assert.equal(status, 200);
  const outer = JSON.parse(Buffer.from(cookie.match(/session=([^;]+)/)[1], "base64").toString());
  const text = readable(cookie) + Buffer.from(outer.data, "base64url").toString("latin1");
  for (const secret of [TOKEN, AI_KEY, "SECRETSECRET", "very-secret"]) assert.equal(text.includes(secret), false);

  assert.equal((await call("/auth/check", { cookie })).body.authenticated, true);
  await call("/projects/5", { cookie });
  assert.deepEqual(requests, [{ url: "https://gitlab.com/api/v4/projects/5", auth: `Bearer ${TOKEN}` }]);
});

test("nothing secret reaches the logs, also when things fail", async () => {
  const { cookie } = await signIn();
  gitlabStatus = 500;
  await call("/projects", { cookie });
  await signIn();
  gitlabStatus = 0;
  await call("/projects", { cookie });
  await signIn();
  gitlabStatus = 200;
  await call("/projects", { cookie: "session=broken; session.sig=broken" });
  const text = logged.flat().map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join("\n");
  assert.ok(text.includes("Signed in: user 1"));
  for (const secret of ["SECRETSECRET", "very-secret", "session=", cookie.slice(8, 60)]) {
    assert.equal(text.includes(secret), false, `logged ${secret}`);
  }
});

test("changed and old unencrypted cookies are treated as signed out", async () => {
  const { cookie } = await signIn();
  const changed = cookie.replace(/session=(.{30})./, (_, start) => `session=${start}${"A"}`);
  const old = `session=${Buffer.from(JSON.stringify({ token: TOKEN })).toString("base64")}`;
  for (const bad of [changed, old]) {
    assert.equal((await call("/auth/check", { cookie: bad })).body.authenticated, false);
    assert.equal((await call("/projects", { cookie: bad })).status, 401);
  }
});

test("a user of another GitLab server stays on that server", async () => {
  const { cookie, body } = await signIn({ gitlabUrl: COMPANY });
  assert.equal(body.gitlabUrl, COMPANY);
  assert.equal(requests[0].url, `${COMPANY}/api/v4/user`);
  await call("/projects/5/merge-requests/7", { cookie });
  assert.equal(requests[0].url, `${COMPANY}/api/v4/projects/5/merge_requests/7`);
  const check = (await call("/auth/check", { cookie })).body;
  assert.deepEqual(check, { authenticated: true, gitlabUrl: COMPANY, userId: 1, gitlabUrls: ["https://gitlab.com", COMPANY] });
});

test("only configured servers are contacted", async () => {
  for (const gitlabUrl of ["http://169.254.169.254", "http://localhost:6379", "https://gitlab.com.evil.com", "https://gitlab.com/"]) {
    const { status } = await signIn({ gitlabUrl });
    assert.equal(status, 400);
    assert.deepEqual(requests, []);
  }
});

test("sign-in errors say what is wrong", async () => {
  gitlabStatus = 401;
  assert.match((await signIn()).body.error, /did not accept this token/);
  gitlabStatus = 0;
  const unreachable = await signIn({ gitlabUrl: COMPANY });
  gitlabStatus = 200;
  assert.equal(unreachable.status, 502);
  assert.match(unreachable.body.error, /Could not reach https:\/\/git\.example\.com/);
});

test("scripts can send the token in a header, but not in the body", async () => {
  assert.equal((await call("/projects", { headers: { authorization: `Bearer ${TOKEN}` } })).status, 200);
  assert.equal((await call("/mrs", { body: { projectId: 1, token: TOKEN } })).status, 401);
});

const start = (env) =>
  spawnSync(process.execPath, ["-e", 'import("./config/envConfig.js").then((m) => console.log(m.default.sessionSecret))'], {
    cwd: new URL("..", import.meta.url),
    env: { PATH: process.env.PATH, ...env },
    encoding: "utf8",
  });

test("a reachable server does not start without its own secret", () => {
  for (const env of [{ NODE_ENV: "production" }, { CLIENT_URL: "https://app.example.com" }]) {
    const { status, stderr } = start(env);
    assert.notEqual(status, 0);
    assert.match(stderr, /SESSION_SECRET is not set/);
  }
  const secrets = [start({}), start({})].map((run) => run.stdout.trim().split("\n").at(-1));
  assert.match(secrets[0], /^[0-9a-f]{64}$/);
  assert.notEqual(secrets[0], secrets[1]);
  assert.match(start({ GITLAB_URL: "gitlab.example.com" }).stderr, /not a web address/);
});
