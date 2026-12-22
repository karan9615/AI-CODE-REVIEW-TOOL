import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";

process.env.SESSION_SECRET = "test";
const { default: app } = await import("../src/app.js");

let server;
let base;
let gitlab; // (config) => data, or { status, data }
const requests = [];

before(async () => {
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
  axios.defaults.adapter = async (config) => {
    requests.push(config);
    const { status = 200, data } = gitlab(config);
    const response = { data: JSON.stringify(data), status, headers: { "x-next-page": "" }, config };
    if (status >= 400) throw new axios.AxiosError(`status ${status}`, "ERR", config, {}, response);
    return response;
  };
});
after(() => server.close());

const call = async (path, body, method = body ? "POST" : "GET") => {
  requests.length = 0;
  const response = await fetch(base + path, {
    method,
    headers: { authorization: "Bearer token", "content-type": "application/json", origin: "http://localhost:5173" },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, body: await response.json().catch(() => null) };
};

test("loads one project and one merge request by ID", async () => {
  gitlab = ({ url }) => ({ data: { url } });
  assert.equal((await call("/projects/12")).body.url, "/projects/12");
  assert.equal((await call("/projects/12/merge-requests/7")).body.url, "/projects/12/merge_requests/7");
});

test("rejects IDs that are not numbers before calling GitLab", async () => {
  const { status } = await call("/projects/12%2F..%2Fuser");
  assert.equal(status, 400);
  assert.equal(requests.length, 0);
});

test("merge request search also finds a request by its number", async () => {
  gitlab = ({ params }) => ({ data: params.iids ? [{ iid: 42 }] : [{ iid: 7 }, { iid: 42 }] });
  const found = async (search) => (await call("/mrs", { projectId: 1, search })).body.data.map((mr) => mr.iid);
  assert.deepEqual(await found(" 42 "), [42, 7]);
  assert.deepEqual(await found("!42"), [42]);
  await call("/mrs", { projectId: 1, search: "fix login" });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].params.search, "fix login");
});

test("passes on GitLab's status, with a clear message for an expired token", async () => {
  gitlab = () => ({ status: 401, data: { message: "401 Unauthorized" } });
  const expired = await call("/projects");
  assert.equal(expired.status, 401);
  assert.match(expired.body.error, /Sign in again/);

  gitlab = () => ({ status: 404, data: { message: "404 Project Not Found" } });
  const missing = await call("/projects/99");
  assert.deepEqual([missing.status, missing.body.error], [404, "404 Project Not Found"]);
});

test("preflight requests do not use up the rate limit", async () => {
  gitlab = () => ({ data: [] });
  const before = Number((await call("/projects")).headers.get("ratelimit-remaining"));
  for (let i = 0; i < 5; i++) {
    await fetch(`${base}/projects`, {
      method: "OPTIONS",
      headers: { origin: "http://localhost:5173", "access-control-request-method": "GET" },
    });
  }
  const after = await call("/projects");
  assert.equal(before - Number(after.headers.get("ratelimit-remaining")), 1);
  assert.ok(after.headers.get("access-control-allow-origin"));
});

test("lists merge requests that wait for this user's review, with their project", async () => {
  const mr = { id: 9, iid: 3, project_id: 5, title: "T", sha: "abc", draft: true, references: { full: "acme/team/app!3" }, author: { name: "A", email: "private@x" }, description: "long" };
  gitlab = ({ url }) => ({ data: url === "/user" ? { id: 77 } : [mr] });
  const { body } = await call("/review-requests");
  const { params } = requests.at(-1);
  assert.deepEqual([params.reviewer_id, params.state, params.scope], [77, "opened", "all"]);
  assert.deepEqual(body[0].project, { id: 5, name: "app", path_with_namespace: "acme/team/app", ai_blocked: false });
  assert.deepEqual([body[0].draft, body[0].sha, body[0].description, body[0].author.email], [true, "abc", undefined, undefined]);
});
