export const P17_MODEL_BY_TASK = Object.freeze({
  fast: "nvidia/nemotron-3.5-lightning-30b-a3b",
  deep: "nvidia/nemotron-3-ultra-550b-a55b",
});

export const P17_MAX_PROMPT_CHARS = 32_000;

export function resolveP17Endpoint(baseUrl, apiKey) {
  if (typeof baseUrl !== "string" || !baseUrl.trim()) {
    throw new TypeError("P17_BASE_URL is not configured.");
  }
  if (typeof apiKey !== "string" || apiKey.length < 32 || /\\s/.test(apiKey)) {
    throw new TypeError("P17_API_KEY is missing or malformed.");
  }

  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new TypeError("P17_BASE_URL is invalid.");
  }

  const path = parsed.pathname.replace(/\\/+$/, "");
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    !path.endsWith("/v1")
  ) {
    throw new TypeError("P17_BASE_URL must be an HTTPS /v1 endpoint without credentials or query parameters.");
  }

  return {
    endpoint: `${parsed.origin}${path}/chat/completions`,
    apiKey,
  };
}

export function buildP17Payload(task, prompt) {
  if (!Object.hasOwn(P17_MODEL_BY_TASK, task)) {
    throw new TypeError("Unsupported P17 task.");
  }
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > P17_MAX_PROMPT_CHARS) {
    throw new TypeError("Prompt is empty or exceeds the configured limit.");
  }

  return {
    model: P17_MODEL_BY_TASK[task],
    messages: [{ role: "user", content: prompt }],
    max_tokens: 2048,
    stream: false,
  };
}

export function extractP17Completion(payload) {
  const choice = Array.isArray(payload?.choices) ? payload.choices[0] : null;
  const content = choice?.message?.content;
  if (typeof content !== "string" || !content.trim() || content.length > 100_000) {
    throw new TypeError("P17 returned an invalid completion payload.");
  }

  const sourceUsage = payload?.usage && typeof payload.usage === "object" ? payload.usage : {};
  const usage = {};
  for (const key of ["prompt_tokens", "completion_tokens", "total_tokens"]) {
    const value = sourceUsage[key];
    if (Number.isSafeInteger(value) && value >= 0) usage[key] = value;
  }

  const model = typeof payload.model === "string" && payload.model.length <= 128
    ? payload.model
    : undefined;

  return { response: content, usage, ...(model ? { model } : {}) };
}
