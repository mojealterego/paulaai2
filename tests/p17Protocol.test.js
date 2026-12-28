import test from "node:test";
import assert from "node:assert/strict";
import {
  P17_MODEL_BY_TASK,
  P17_MAX_PROMPT_CHARS,
  buildP17Payload,
  extractP17Completion,
  resolveP17Endpoint,
} from "../base44/shared/p17Protocol.js";

const token = "p17-test-token-0123456789-abcdefghijklmnop";

test("only fixed server-owned P17 tasks map to allowlisted model IDs", () => {
  assert.equal(P17_MODEL_BY_TASK.fast, "nvidia/nemotron-3.5-lightning-30b-a3b");
  assert.equal(P17_MODEL_BY_TASK.deep, "nvidia/nemotron-3-ultra-550b-a55b");
  assert.throws(() => buildP17Payload("nvidia/arbitrary-model", "hello"), /Unsupported P17 task/);
});

test("builds a non-streaming P17 chat request with a bounded prompt", () => {
  const request = buildP17Payload("fast", "Odpowiedz krótko.");
  assert.equal(request.model, P17_MODEL_BY_TASK.fast);
  assert.equal(request.stream, false);
  assert.equal(request.messages[0].role, "user");
  assert.equal(request.messages[0].content, "Odpowiedz krótko.");
  assert.throws(() => buildP17Payload("fast", " "), /Prompt is empty/);
  assert.throws(() => buildP17Payload("fast", "x".repeat(P17_MAX_PROMPT_CHARS + 1)), /exceeds/);
});

test("endpoint requires HTTPS, a /v1 path, and a valid server token", () => {
  assert.equal(
    resolveP17Endpoint("https://p17.example.net/v1/", token).endpoint,
    "https://p17.example.net/v1/chat/completions",
  );
  assert.throws(() => resolveP17Endpoint("http://p17.example.net/v1", token), /HTTPS/);
  assert.throws(() => resolveP17Endpoint("https://p17.example.net/api", token), /\\/v1/);
  assert.throws(() => resolveP17Endpoint("https://user:pass@p17.example.net/v1", token), /credentials/);
  assert.throws(() => resolveP17Endpoint("https://p17.example.net/v1?redirect=1", token), /query/);
  assert.throws(() => resolveP17Endpoint("https://p17.example.net/v1", "short"), /malformed/);
});

test("extracts only completion text and numeric usage fields", () => {
  const result = extractP17Completion({
    model: "nvidia/nemotron-3.5-lightning-30b-a3b",
    choices: [{ message: { role: "assistant", content: "Gotowe." } }],
    usage: { prompt_tokens: 3, completion_tokens: 4, total_tokens: 7, private: "drop" },
    secret: "drop",
  });
  assert.deepEqual(result, {
    response: "Gotowe.",
    model: "nvidia/nemotron-3.5-lightning-30b-a3b",
    usage: { prompt_tokens: 3, completion_tokens: 4, total_tokens: 7 },
  });
});

test("rejects malformed or empty provider completion payloads", () => {
  assert.throws(() => extractP17Completion({ choices: [] }), /invalid completion/);
  assert.throws(() => extractP17Completion({ choices: [{ message: { content: "" } }] }), /invalid completion/);
  assert.throws(() => extractP17Completion({ choices: [{ message: { content: "x".repeat(100_001) } }] }), /invalid completion/);
});
