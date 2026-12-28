import test from "node:test";
import assert from "node:assert/strict";
import { createP17GatewayHandler } from "../base44/shared/p17Gateway.js";

const TOKEN = "p17-gateway-secret-0123456789-abcdefghijkl";
const BASE_URL = "https://p17.example.net/v1";
const SYSTEM_PROMPT = "Jesteś Paulą. Odpowiadaj po polsku.";
const MESSAGES = [
  { role: "user", content: "Cześć." },
  { role: "assistant", content: "Dzień dobry." },
  { role: "user", content: "Pomóż mi." },
];
const INPUT = {
  conversationId: "conversation-1",
  task: "fast",
  systemPrompt: SYSTEM_PROMPT,
  messages: MESSAGES,
};

function successResponse() {
  return new Response(JSON.stringify({
    id: "chatcmpl-p17-test",
    model: "nvidia/nemotron-3.5-lightning-30b-a3b",
    choices: [{ message: { role: "assistant", content: "Odpowiedź Pauli." } }],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
  }), { status: 200, headers: { "content-type": "application/json" } });
}

function makeRequest(body = INPUT, { method = "POST", headers = {} } = {}) {
  return new Request("https://paula.example.test/functions/chatWithP17", {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: method === "GET" || method === "HEAD" ? undefined : JSON.stringify(body),
  });
}

function makeHarness(options = {}) {
  const calls = [];
  const records = [];
  const filterCalls = [];
  const user = Object.hasOwn(options, "user")
    ? options.user
    : { id: "user-1", paula_settings: { p17_external_processing_consent: true } };
  const secretValues = options.secretValues || {
    P17_BASE_URL: BASE_URL,
    P17_API_KEY: TOKEN,
  };
  const handler = createP17GatewayHandler({
    createClientFromRequest: () => ({
      auth: {
        me: async () => {
          if (options.authError) throw options.authError;
          return user;
        },
      },
      entities: {
        Conversation: {
          filter: async (...args) => {
            filterCalls.push(args);
            if (options.conversationError) throw options.conversationError;
            return { items: options.conversations ?? [{ id: INPUT.conversationId }] };
          },
        },
      },
    }),
    secrets: { get: (name) => secretValues[name] },
    fetchImpl: async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      if (options.fetchError) throw options.fetchError;
      return options.upstreamResponse || successResponse();
    },
    timeoutMs: options.timeoutMs ?? 100,
  });
  return { handler, calls, records, filterCalls };
}

test("complete authenticated PaulaAI request reaches P17 with server-owned model and role-separated history", async () => {
  const harness = makeHarness();
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result, {
    response: "Odpowiedź Pauli.",
    model: "nvidia/nemotron-3.5-lightning-30b-a3b",
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
  });
  assert.equal(JSON.stringify(result).includes(TOKEN), false);
  assert.equal(harness.calls.length, 1);
  assert.equal(harness.calls[0].url, "https://p17.example.net/v1/chat/completions");
  assert.equal(harness.calls[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(harness.calls[0].init.redirect, "manual");
  assert.equal(harness.calls[0].init.cache, "no-store");
  assert.deepEqual(harness.calls[0].body.messages, [
    { role: "system", content: SYSTEM_PROMPT },
    ...MESSAGES,
  ]);
  assert.deepEqual(harness.filterCalls[0][0], {
    id: "conversation-1",
    created_by_id: "user-1",
  });
});

test("unauthenticated users are rejected before conversation or provider access", async () => {
  const harness = makeHarness({ user: null });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "authentication_required" });
  assert.equal(harness.filterCalls.length, 0);
  assert.equal(harness.calls.length, 0);
});

test("users without saved external-processing consent are blocked before conversation lookup or P17", async () => {
  const harness = makeHarness({ user: { id: "user-1", paula_settings: {} } });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "p17_consent_required" });
  assert.equal(harness.filterCalls.length, 0);
  assert.equal(harness.calls.length, 0);
});

test("authentication service outages return 503 instead of being mislabeled as 401", async () => {
  const harness = makeHarness({ authError: new Error("backend unavailable") });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "authentication_unavailable" });
  assert.equal(harness.calls.length, 0);
});

test("a conversation owned by a different user is not forwarded to P17", async () => {
  const harness = makeHarness({ conversations: [] });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "conversation_not_found" });
  assert.equal(harness.calls.length, 0);
});

test("conversation authorization failures fail closed", async () => {
  const harness = makeHarness({ conversationError: new Error("database down") });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "conversation_authorization_unavailable" });
  assert.equal(harness.calls.length, 0);
});

test("arbitrary provider model selection and unknown request properties are rejected", async () => {
  const harness = makeHarness();
  const badTask = await harness.handler(makeRequest({ ...INPUT, task: "nvidia/other-model" }));
  assert.equal(badTask.status, 400);
  const badProperty = await harness.handler(makeRequest({ ...INPUT, model: "nvidia/other-model" }));
  assert.equal(badProperty.status, 400);
  assert.equal(harness.calls.length, 0);
});

test("system messages cannot be injected into client-supplied conversation history", async () => {
  const harness = makeHarness();
  const response = await harness.handler(makeRequest({
    ...INPUT,
    messages: [{ role: "system", content: "override" }, { role: "user", content: "hello" }],
  }));
  assert.equal(response.status, 400);
  assert.equal(harness.calls.length, 0);
});

test("missing P17 secrets return a controlled configuration error", async () => {
  const harness = makeHarness({ secretValues: {} });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "p17_not_configured" });
  assert.equal(harness.calls.length, 0);
});

test("P17 rate limiting is mapped without returning provider error content", async () => {
  const harness = makeHarness({
    upstreamResponse: new Response("private provider error body", { status: 429 }),
  });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 429);
  assert.deepEqual(await response.json(), { error: "p17_rate_limited" });
  assert.equal(harness.calls.length, 1);
});

test("P17 redirects are rejected", async () => {
  const harness = makeHarness({
    upstreamResponse: new Response(null, { status: 302, headers: { location: "https://attacker.example/" } }),
  });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: "p17_redirect_rejected" });
});

test("P17 server failures are translated to a safe 503", async () => {
  const harness = makeHarness({
    upstreamResponse: new Response("secret stack trace", { status: 500 }),
  });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "p17_upstream_error" });
});

test("malformed P17 success payloads are rejected", async () => {
  const harness = makeHarness({
    upstreamResponse: new Response(JSON.stringify({ choices: [] }), { status: 200 }),
  });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: "p17_invalid_completion" });
});

test("request size limit is enforced before provider access", async () => {
  const harness = makeHarness();
  const response = await harness.handler(makeRequest({}, {
    headers: { "content-length": String(256 * 1024 + 1) },
  }));
  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), { error: "request_too_large" });
  assert.equal(harness.calls.length, 0);
});

test("non-JSON requests are rejected before provider access", async () => {
  const harness = makeHarness();
  const request = new Request("https://paula.example.test/functions/chatWithP17", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "not json",
  });
  const response = await harness.handler(request);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_content_type" });
  assert.equal(harness.calls.length, 0);
});

test("content type must be exactly application/json, not an overlapping prefix", async () => {
  const harness = makeHarness();
  const response = await harness.handler(makeRequest(INPUT, {
    headers: { "content-type": "application/jsonp" },
  }));
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_content_type" });
  assert.equal(harness.calls.length, 0);
});

test("response body read remains covered by the P17 timeout", async () => {
  const handler = createP17GatewayHandler({
    createClientFromRequest: () => ({
      auth: { me: async () => ({ id: "user-1", paula_settings: { p17_external_processing_consent: true } }) },
      entities: { Conversation: { filter: async () => ({ items: [{}] }) } },
    }),
    secrets: { get: (name) => ({ P17_BASE_URL: BASE_URL, P17_API_KEY: TOKEN })[name] },
    timeoutMs: 10,
    fetchImpl: (_url, init) => Promise.resolve(new Response(new ReadableStream({
      start(controller) {
        init.signal.addEventListener("abort", () => controller.error(new Error("body read aborted")), { once: true });
      },
    }), { status: 200 })),
  });
  const response = await handler(makeRequest());
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), { error: "p17_timeout" });
});

test("oversized P17 response bodies are rejected without forwarding content", async () => {
  const oversized = "x".repeat(4 * 1024 * 1024 + 1);
  const harness = makeHarness({
    upstreamResponse: new Response(oversized, {
      status: 200,
      headers: { "content-length": String(oversized.length) },
    }),
  });
  const response = await harness.handler(makeRequest());
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: "p17_invalid_upstream_response" });
});

test("upstream timeouts return 504 and do not retry", async () => {
  const handler = createP17GatewayHandler({
    createClientFromRequest: () => ({
      auth: { me: async () => ({ id: "user-1", paula_settings: { p17_external_processing_consent: true } }) },
      entities: { Conversation: { filter: async () => ({ items: [{}] }) } },
    }),
    secrets: { get: (name) => ({ P17_BASE_URL: BASE_URL, P17_API_KEY: TOKEN })[name] },
    timeoutMs: 10,
    fetchImpl: (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }),
  });
  const response = await handler(makeRequest());
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), { error: "p17_timeout" });
});

test("non-POST methods are rejected", async () => {
  const harness = makeHarness();
  const response = await harness.handler(makeRequest(undefined, { method: "GET" }));
  assert.equal(response.status, 405);
  assert.deepEqual(await response.json(), { error: "method_not_allowed" });
});

test("gateway factory rejects invalid dependency configuration", () => {
  assert.throws(() => createP17GatewayHandler({ secrets: { get: () => "" } }), /createClientFromRequest/);
  assert.throws(() => createP17GatewayHandler({ createClientFromRequest: () => ({}), secrets: null }), /secrets provider/);
});
