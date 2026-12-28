import {
  buildP17Payload,
  extractP17Completion,
  resolveP17Endpoint,
} from "./p17Protocol.js";

const MAX_REQUEST_BYTES = 256 * 1024;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 45_000;
const ALLOWED_INPUT_KEYS = new Set(["conversationId", "task", "systemPrompt", "messages"]);

function jsonError(status, error) {
  return Response.json({ error }, { status });
}

class GatewayInputError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

async function readRequestJson(request) {
  const contentType = request.headers.get("content-type") || "";
  const mediaType = contentType.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    throw new GatewayInputError("invalid_content_type");
  }

  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader !== null) {
    if (!/^\d+$/.test(lengthHeader)) throw new GatewayInputError("invalid_content_length");
    if (Number(lengthHeader) > MAX_REQUEST_BYTES) {
      throw new GatewayInputError("request_too_large", 413);
    }
  }

  if (!request.body) throw new GatewayInputError("invalid_json");
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new GatewayInputError("request_too_large", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new GatewayInputError("invalid_json");
  }
}

async function readResponseText(response) {
  const lengthHeader = response.headers.get("content-length");
  if (lengthHeader && /^\d+$/.test(lengthHeader) && Number(lengthHeader) > MAX_RESPONSE_BYTES) {
    throw new RangeError("upstream_response_too_large");
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new RangeError("upstream_response_too_large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function createP17GatewayHandler({
  createClientFromRequest,
  secrets,
  fetchImpl = globalThis.fetch,
  timeoutMs = UPSTREAM_TIMEOUT_MS,
}) {
  if (typeof createClientFromRequest !== "function") {
    throw new TypeError("createClientFromRequest dependency is required.");
  }
  if (!secrets || typeof secrets.get !== "function") {
    throw new TypeError("Base44 secrets provider is required.");
  }
  if (typeof fetchImpl !== "function") {
    throw new TypeError("Fetch implementation is required.");
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > UPSTREAM_TIMEOUT_MS) {
    throw new RangeError("timeoutMs must be between 1 and 45000 milliseconds.");
  }

  return async function handleP17ChatRequest(request) {
    if (request.method !== "POST") return jsonError(405, "method_not_allowed");

    let base44;
    let user;
    try {
      base44 = createClientFromRequest(request);
      user = await base44.auth.me().catch((error) => {
        if (error?.status === 401) return null;
        throw error;
      });
    } catch (error) {
      const status = error?.status;
      return jsonError(
        status === 401 ? 401 : 503,
        status === 401 ? "authentication_required" : "authentication_unavailable",
      );
    }
    if (!user?.id) return jsonError(401, "authentication_required");
    if (user.paula_settings?.p17_external_processing_consent !== true) {
      return jsonError(403, "p17_consent_required");
    }

    let input;
    try {
      input = await readRequestJson(request);
    } catch (error) {
      return jsonError(error.status || 400, error.code || "invalid_json");
    }

    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return jsonError(400, "invalid_request");
    }
    const body = input;
    if (Object.keys(body).some((key) => !ALLOWED_INPUT_KEYS.has(key))) {
      return jsonError(400, "unsupported_parameter");
    }
    if (
      typeof body.conversationId !== "string" ||
      body.conversationId.length < 1 ||
      body.conversationId.length > 256 ||
      typeof body.task !== "string" ||
      typeof body.systemPrompt !== "string" ||
      !Array.isArray(body.messages)
    ) {
      return jsonError(400, "invalid_request");
    }

    let requestPayload;
    try {
      requestPayload = buildP17Payload(body.task, body.systemPrompt, body.messages);
    } catch {
      return jsonError(400, "invalid_task_or_prompt");
    }

    try {
      const conversations = await base44.entities.Conversation.filter(
        { id: body.conversationId, created_by_id: user.id },
        { limit: 1 },
      );
      if (!conversations.items?.length) return jsonError(404, "conversation_not_found");
    } catch {
      return jsonError(503, "conversation_authorization_unavailable");
    }

    let endpoint;
    let apiKey;
    try {
      const configuration = resolveP17Endpoint(
        secrets.get("P17_BASE_URL"),
        secrets.get("P17_API_KEY"),
      );
      endpoint = configuration.endpoint;
      apiKey = configuration.apiKey;
    } catch {
      return jsonError(503, "p17_not_configured");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let upstream;
    try {
      upstream = await fetchImpl(endpoint, {
        method: "POST",
        redirect: "manual",
        cache: "no-store",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(requestPayload),
      });
    } catch {
      clearTimeout(timeout);
      return jsonError(controller.signal.aborted ? 504 : 503, controller.signal.aborted ? "p17_timeout" : "p17_unavailable");
    }

    if (upstream.status >= 300 && upstream.status < 400) {
      clearTimeout(timeout);
      return jsonError(502, "p17_redirect_rejected");
    }
    if (!upstream.ok) {
      clearTimeout(timeout);
      if (upstream.status === 429) return jsonError(429, "p17_rate_limited");
      if (upstream.status === 401 || upstream.status === 403) {
        return jsonError(502, "p17_upstream_auth_error");
      }
      if (upstream.status >= 500) return jsonError(503, "p17_upstream_error");
      return jsonError(502, "p17_invalid_upstream_response");
    }

    try {
      const result = JSON.parse(await readResponseText(upstream));
      try {
        return Response.json(extractP17Completion(result));
      } catch {
        return jsonError(502, "p17_invalid_completion");
      }
    } catch {
      return jsonError(controller.signal.aborted ? 504 : 502, controller.signal.aborted ? "p17_timeout" : "p17_invalid_upstream_response");
    } finally {
      clearTimeout(timeout);
    }
  };
}
