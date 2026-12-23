import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";

process.env.SESSION_SECRET = "test";
process.env.GEMINI_API_KEY = "server-google";
delete process.env.MISTRAL_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
const { default: app } = await import("../src/app.js");

let server;
let sent; // Every request that left, with its key
let lists;
let claude; // Its answer to a review request
const logs = [];
const refuse = (config, status, data) => {
  throw new axios.AxiosError(`status ${status}`, "ERR", config, {}, { status, data, headers: {}, config });
};

before(() => {
  for (const method of ["log", "warn", "error", "info"]) console[method] = (...args) => logs.push(args.map(String).join(" "));
  server = app.listen(0);
  axios.defaults.adapter = async (config) => {
    const url = config.url;
    const key = config.headers["x-goog-api-key"] || String(config.headers.Authorization || "").replace("Bearer ", "");
    sent.push({ url, key, body: config.data && JSON.parse(config.data) });
    const reply = (data) => ({ data: JSON.stringify(data), status: 200, headers: {}, config });
    if (url === "/user") return reply({ id: 1, username: "k" });
    if (url.endsWith("anthropic.com/v1/messages")) {
      sent.at(-1).config = config;
      return claude.status ? refuse(config, claude.status, claude.data) : reply(claude);
    }
    if (url.includes("chat/completions")) return reply({ choices: [{ message: { content: [{ type: "thinking", thinking: [] }, { type: "text", text: '{"comments":[]}' }] } }] });
    const company = ["mistral", "googleapis", "openai", "anthropic"].find((name) => url.includes(name));
    if (company) {
      const answer = lists[company];
      return answer.status ? refuse(config, answer.status, answer.data) : reply(answer);
    }
    if (url.endsWith("/changes")) return reply({ changes: [{ old_path: "a.js", new_path: "a.js", diff: "@@ -0,0 +1 @@\n+x();" }] });
    if (url.endsWith("/tree") || url.endsWith("/discussions")) return reply([]);
    return reply({ iid: 7, state: "opened", title: "x", diff_refs: { base_sha: "b", start_sha: "s", head_sha: "h" } });
  };
});
after(() => server.close());

const chat = { completion_chat: true };
beforeEach(() => {
  sent = [];
  claude = { stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: '{"comments":[]}' }] };
  lists = {
    mistral: { data: [
      { id: "mistral-large-latest", capabilities: chat, aliases: [] },
      { id: "ministral-14b-2512", capabilities: chat, aliases: ["ministral-14b-latest"] },
      { id: "ministral-14b-latest", capabilities: chat, aliases: ["ministral-14b-2512"] },
      { id: "brand-new", capabilities: chat, deprecation: "2099-01-01T00:00:00Z" },
      { id: "pixtral-large-latest", capabilities: chat, deprecation: "2026-02-27T00:00:00Z" },
      { id: "mistral-embed", capabilities: { completion_chat: false } },
      { id: "voxtral-small-latest", capabilities: chat },
      { id: "tiny", capabilities: chat, max_context_length: 8000 },
    ] },
    googleapis: { models: [
      { name: "models/gemini-9-flash", displayName: "Gemini 9 Flash", supportedGenerationMethods: ["generateContent"], inputTokenLimit: 1e6 },
      { name: "models/gemini-3.1-flash-lite", displayName: "Gemini 3.1 Flash Lite", supportedGenerationMethods: ["generateContent"], inputTokenLimit: 1e6 },
      { name: "models/gemini-9-flash-image", displayName: "Image", supportedGenerationMethods: ["generateContent"] },
      { name: "models/text-embedding-004", displayName: "Embed", supportedGenerationMethods: ["embedContent"] },
    ] },
    anthropic: { data: [
      { id: "claude-opus-5-6", display_name: "Claude Opus 5.6", lifecycle: "active", max_input_tokens: 1e6, capabilities: { structured_outputs: { supported: true } } },
      { id: "claude-sonnet-5-6", display_name: "Claude Sonnet 5.6", lifecycle: "active", max_input_tokens: 1e6, capabilities: { structured_outputs: { supported: true } } },
      { id: "claude-old", display_name: "Old", lifecycle: "deprecated" },
      { id: "claude-plain", display_name: "Plain", lifecycle: "active", capabilities: { structured_outputs: { supported: false } } },
    ] },
    openai: { data: ["gpt-4o", "gpt-4o-2024-08-06", "gpt-6-mini", "o4-mini", "gpt-4", "gpt-4o-audio-preview", "gpt-5-codex", "whisper-1"].map((id) => ({ id })) },
  };
});

const call = async (path, body, cookie) => {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, body: await response.json(), cookie: response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
};
const signIn = async (provider, apiKey) => (await call("/auth/login", { token: "t", provider, apiKey })).cookie;
const modelsOf = async (provider, apiKey) => call("/config/models", null, await signIn(provider, apiKey));
const keys = ({ body }) => body.map((model) => model.key);

test("lists the current text models of each company, without duplicates", async () => {
  const mistral = await modelsOf("mistral", "m1");
  assert.deepEqual(keys(mistral), ["mistral/ministral-14b-latest", "mistral/mistral-large-latest", "mistral/brand-new"]);
  assert.deepEqual([mistral.body[0].recommended, mistral.body[0].ownKey, mistral.body[0].provider], [true, true, "mistral"]);
  const google = await modelsOf("google", "g1");
  assert.deepEqual(google.body.map((m) => m.label), ["Gemini 3.1 Flash Lite - Recommended", "Gemini 9 Flash"]);
  const anthropic = await modelsOf("anthropic", "a1");
  assert.deepEqual(anthropic.body.map((m) => [m.key, m.label]), [
    ["anthropic/claude-sonnet-5-6", "Claude Sonnet 5.6 - Recommended"],
    ["anthropic/claude-opus-5-6", "Claude Opus 5.6"],
  ]);
  assert.deepEqual(keys(await modelsOf("openai", "o1")), ["openai/gpt-4o", "openai/gpt-6-mini", "openai/o4-mini"]);
});

test("each key only goes to its own company, never into a URL or the log", async () => {
  await modelsOf("google", "secret-google-key");
  const { url, key } = sent.at(-1);
  assert.match(url, /googleapis/);
  assert.equal(key, "secret-google-key");
  assert.equal(sent.some((request) => request.url.includes("secret-google-key")), false);

  const cookie = await signIn("mistral", "secret-mistral-key");
  sent = [];
  for (const model of ["google/gemini-9-flash", "gemini-3.1-flash-lite", "openai/gpt-4o"]) {
    assert.equal((await call("/review-mr", { projectId: 1, mrIid: 7, model }, cookie)).status, 400, model);
  }
  assert.deepEqual(sent, []);
  assert.equal(logs.join("\n").includes("secret-"), false);
});

test("a listed model can review, also when it answers with its reasoning", async () => {
  const cookie = await signIn("mistral", "m2");
  const { status, body } = await call("/review-mr", { projectId: 1, mrIid: 7, model: "mistral/brand-new" }, cookie);
  assert.deepEqual([status, body.status], [200, "clean"]);
  assert.equal(sent.find((request) => request.body?.messages).body.model, "brand-new");
});

test("a wrong key is explained, without signing the user out", async () => {
  lists.mistral = { status: 401, data: { detail: "Invalid API Key" } };
  const mistral = await modelsOf("mistral", "bad1");
  assert.equal(mistral.status, 422);
  assert.match(mistral.body.error, /Mistral did not accept your API key/);
  lists.googleapis = { status: 400, data: { error: { message: "API key not valid." } } };
  assert.equal((await modelsOf("google", "bad2")).status, 422);
});

test("an outage is not remembered, a good list is", async () => {
  lists.mistral = { status: 503, data: {} };
  assert.equal((await modelsOf("mistral", "m3")).status, 502);
  lists.mistral = { data: [{ id: "a", capabilities: chat }] };
  assert.deepEqual(keys(await modelsOf("mistral", "m3")), ["mistral/a"]);
  sent = [];
  await modelsOf("mistral", "m3");
  assert.equal(sent.some((request) => request.url.includes("mistral")), false);
});

test("the server's key offers only its owner's models, minus retired ones", async () => {
  const cookie = await signIn();
  const { body } = await call("/config/models", null, cookie);
  assert.deepEqual(body.map((m) => [m.key, m.ownKey]), [["gemini-3.1-flash-lite", false]]);
  assert.equal((await call("/review-mr", { projectId: 1, mrIid: 7, model: "google/gemini-9-flash" }, cookie)).status, 400);
});

test("model names cannot be used to reach other addresses", async () => {
  const cookie = await signIn("google", "g2");
  sent = [];
  for (const model of ["google/../files", "google/a/b", "google/a?x=1", "evil/gpt", "google/", "", null, { a: 1 }]) {
    assert.equal((await call("/review-mr", { projectId: 1, mrIid: 7, model }, cookie)).status, 400, String(model));
  }
  assert.deepEqual(sent, []);
});

test("Claude gets a request that its API accepts", async () => {
  const cookie = await signIn("anthropic", "a2");
  const ask = () => call("/review-mr", { projectId: 1, mrIid: 7, model: "anthropic/claude-sonnet-5-6" }, cookie);
  assert.equal((await ask()).body.status, "clean");

  const { body, key, config } = sent.find((request) => request.config);
  assert.deepEqual([body.model, key, config.headers["anthropic-version"]], ["claude-sonnet-5-6", "a2", "2026-10-21"]);
  assert.deepEqual(Object.keys(body).sort(), ["max_tokens", "messages", "model", "output_config"]); // temperature is refused
  const { items } = body.output_config.format.schema.properties.comments;
  assert.deepEqual([...items.required].sort(), Object.keys(items.properties).sort());
  assert.equal(items.required.at(-1), "severity"); // Otherwise the list can end after one finding
});

test("an unfinished Claude answer is never shown as a clean review", async () => {
  const cookie = await signIn("anthropic", "a3");
  const ask = async () => (await call("/review-mr", { projectId: 1, mrIid: 7, model: "claude-sonnet-5-6" }, cookie)).body.error;
  for (const [stop_reason, message] of [["refusal", /declined/], ["max_tokens", /ran out of space/], ["schema_enforcement_failed", /did not finish/]]) {
    claude.stop_reason = stop_reason;
    assert.match(await ask(), message, stop_reason);
  }
  claude = { status: 400, data: { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low" } } };
  assert.match(await ask(), /Anthropic said: Your credit balance is too low/);
  claude = { status: 401, data: {} };
  assert.match(await ask(), /did not accept this API key/);
});
