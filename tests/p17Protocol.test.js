import test from "node:test";
import assert from "node:assert/strict";
import {
  P17_MODEL_BY_TASK,
  P17_MAX_SYSTEM_PROMPT_CHARS,
  P17_MAX_MESSAGE_CHARS,
  P17_MAX_MESSAGES,
  buildP17Payload,
  extractP17Completion,
  resolveP17Endpoint,
} from "../base44/shared/p17Protocol.js";

const token = "p17-test-token-0123456789-abcdefghijklmnop";
const systemPrompt = "Jesteś Paulą. Odpowiadaj po polsku.";

test("only fixed server-owned P17 tasks map to allowlisted model IDs", () => {
  assert.equal(P17_MODEL_BY_TASK.fast, "nvidia/nemotron-3.5-lightning-30b-a3b");
  assert.equal(P17_MODEL_BY_TASK.deep, "nvidia/nemotron-3-ultra-550b-a55b");
  assert.throws(() => buildP17Payload("nvidia/arbitrary-model", systemPrompt, [{ role: "user", content: "hello" }]), /Unsupported P17 task/);
});

test("builds a P17 request with a separate system role and ordered chat history", () => {
  const request = buildP17Payload("fast", systemPrompt, [
    { role: "user", content: "Cześć." },
    { role: "assistant", content: "Dzień dobry." },
    { role: "user", content: "Co potrafisz?" },
  ]);
  assert.equal(request.model, P17_MODEL_BY_TASK.fast);
  assert.equal(request.stream, false);
  assert.equal(request.messages[0].role, "system");
  assert.equal(request.messages[0].content, systemPrompt);
  assert.deepEqual(request.messages.slice(1), [
    { role: "user", content: "Cześć." },
    { role: "assistant", content: "Dzień dobry." },
    { role: "user", content: "Co potrafisz?" },
  ]);
  assert.throws(() => buildP17Payload("fast", "", [{ role: "user", content: "hello" }]), /System prompt/);
  assert.throws(() => buildP17Payload("fast", "x".repeat(P17_MAX_SYSTEM_PROMPT_CHARS + 1), [{ role: "user", content: "hello" }]), /System prompt/);
});

test("rejects malformed, oversized, or untrusted chat history", () => {
  assert.throws(() => buildP17Payload("fast", systemPrompt, []), /Message history/);
  assert.throws(() => buildP17Payload("fast", systemPrompt, Array.from({ length: P17_MAX_MESSAGES + 1 }, () => ({ role: "user", content: "x" }))), /Message history/);
  assert.throws(() => buildP17Payload("fast", systemPrompt, [{ role: "system", content: "attacker" }, { role: "user", content: "x" }]), /Message 0/);
  assert.throws(() => buildP17Payload("fast", systemPrompt, [{ role: "user", content: "x".repeat(P17_MAX_MESSAGE_CHARS + 1) }]), /Message 0/);
  assert.throws(() => buildP17Payload("fast", systemPrompt, [{ role: "assistant", content: "no final user turn" }]), /final conversation message/);
  assert.throws(() => buildP17Payload("fast", "s".repeat(32_000), [
    { role: "user", content: "x".repeat(16_000) },
    { role: "assistant", content: "y".repeat(16_000) },
    { role: "user", content: "z".repeat(16_000) },
  ]), /context exceeds/);
});

test("endpoint requires HTTPS, a /v1 path, and a valid server token", () => {
  assert.equal(
    resolveP17Endpoint("https://p17.example.net/v1/", token).endpoint,
    "https://p17.example.net/v1/chat/completions",
  );
  assert.throws(() => resolveP17Endpoint("http://p17.example.net/v1", token), /HTTPS/);
  assert.throws(() => resolveP17Endpoint("https://p17.example.net/api", token), /v1/);
  assert.throws(() => resolveP17Endpoint("https://user:pass@p17.example.net/v1", token), /credentials/);
  assert.throws(() => resolveP17Endpoint("https://p17.example.net/v1?redirect=1", token), /query/);
  assert.throws(() => resolveP17Endpoint("https://p17.example.net/v1", "short"), /malformed/);
  assert.throws(() => resolveP17Endpoint("https://p17.example.net/v1", token + " with-space"), /malformed/);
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
