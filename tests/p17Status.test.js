import test from "node:test";
import assert from "node:assert/strict";
import { createP17StatusHandler } from "../base44/shared/p17Status.js";

const TOKEN = "p17-status-secret-0123456789-abcdefghijkl";
const BASE = "https://p17.example.net/v1";

function request(method = "POST") {
  return new Request("https://paula.example.test/functions/getP17Status", { method });
}

function harness({ user = { id: "user-1" }, secrets = { P17_BASE_URL: BASE, P17_API_KEY: TOKEN }, fetchImpl } = {}) {
  const calls = [];
  const handler = createP17StatusHandler({
    createClientFromRequest: () => ({ auth: { me: async () => user } }),
    secrets: { get: (name) => secrets[name] },
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return fetchImpl ? fetchImpl(url, init) : new Response(JSON.stringify(
        url.endsWith("/readyz")
          ? { ready: true, router: "P17" }
          : { object: "list", data: [
              { id: "nvidia/chat", owned_by: "NVIDIA", x_p17_api_protocol: "openai_chat_completions", x_p17_access_status: "official_trial", secret: "drop" },
              { id: "nvidia/decision", owned_by: "NVIDIA", x_p17_api_protocol: "other", x_p17_access_status: "official_trial" },
              { id: "paid/model", owned_by: "vendor", x_p17_api_protocol: "openai_chat_completions", x_p17_access_status: "paid" }
            ] }
      ), { status: 200, headers: { "content-type": "application/json" } });
    },
  });
  return { handler, calls };
}

test("requires authenticated app user before contacting P17", async () => {
  const h = harness({ user: null });
  const response = await h.handler(request());
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "authentication_required" });
  assert.equal(h.calls.length, 0);
});

test("rejects non-POST method", async () => {
  const h = harness();
  const response = await h.handler(request("GET"));
  assert.equal(response.status, 405);
  assert.equal(h.calls.length, 0);
});

test("returns only active official-trial chat models and strips unknown provider fields", async () => {
  const h = harness();
  const response = await h.handler(request());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: "ready", router: "P17",
    models: [{ id: "nvidia/chat", provider: "NVIDIA", access: "official_trial", protocol: "openai_chat_completions" }],
  });
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[0].url, "https://p17.example.net/readyz");
  assert.equal(h.calls[1].url, "https://p17.example.net/v1/models");
  assert.equal(h.calls[1].init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(h.calls[0].init.redirect, "manual");
});

test("missing secrets return a safe not-configured status", async () => {
  const h = harness({ secrets: {} });
  assert.deepEqual(await (await h.handler(request())).json(), { status: "not_configured", router: "P17", models: [] });
  assert.equal(h.calls.length, 0);
});

test("rejects non-HTTPS and malformed P17 endpoint configuration", async () => {
  const h = harness({ secrets: { P17_BASE_URL: "http://127.0.0.1/v1", P17_API_KEY: TOKEN } });
  const response = await h.handler(request());
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "not_configured");
  assert.equal(h.calls.length, 0);
});

test("does not query model list when P17 readiness is false", async () => {
  const h = harness({ fetchImpl: async () => new Response(JSON.stringify({ ready: false }), { status: 200, headers: { "content-type": "application/json" } }) });
  assert.equal((await (await h.handler(request())).json()).status, "not_ready");
  assert.equal(h.calls.length, 1);
});

test("rejects redirects instead of following them", async () => {
  const h = harness({ fetchImpl: async () => new Response(null, { status: 302, headers: { location: "https://attacker.example/" } }) });
  assert.equal((await (await h.handler(request())).json()).status, "unavailable");
  assert.equal(h.calls.length, 1);
});

test("maps upstream timeout and failures to safe statuses", async () => {
  const h = harness({ fetchImpl: async () => { throw new DOMException("aborted", "AbortError"); } });
  assert.equal((await (await h.handler(request())).json()).status, "timeout");
});

test("rejects oversized readiness responses", async () => {
  const h = harness({ fetchImpl: async () => new Response("x".repeat(33_000), { status: 200, headers: { "content-type": "application/json" } }) });
  assert.equal((await (await h.handler(request())).json()).status, "unavailable");
});

test("factory validates dependencies and timeout bounds", () => {
  assert.throws(() => createP17StatusHandler({ secrets: { get() {} } }), /createClientFromRequest/);
  assert.throws(() => createP17StatusHandler({ createClientFromRequest() {}, secrets: null }), /secrets provider/);
  assert.throws(() => createP17StatusHandler({ createClientFromRequest() {}, secrets: { get() {} }, timeoutMs: 9000 }), /timeoutMs/);
});
