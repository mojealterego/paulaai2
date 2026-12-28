import { createClientFromRequest } from "npm:@base44/sdk@0.8.68";
import { secrets } from "base44:runtime";
import {
  buildP17Payload,
  extractP17Completion,
  resolveP17Endpoint,
} from "../../shared/p17Protocol.js";

const MAX_REQUEST_BYTES = 256 * 1024;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 45_000;

function jsonError(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

async function readRequestJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new TypeError("invalid_content_type");
  }

  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader !== null) {
    if (!/^\\d+$/.test(lengthHeader)) throw new TypeError("invalid_content_length");
    if (Number(lengthHeader) > MAX_REQUEST_BYTES) throw new RangeError("request_too_large");
  }

  if (!request.body) throw new TypeError("invalid_json");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new RangeError("request_too_large");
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

  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  return JSON.parse(decoded);
}

async function readResponseText(response: Response): Promise<string> {
  const lengthHeader = response.headers.get("content-length");
  if (lengthHeader && /^\\d+$/.test(lengthHeader) && Number(lengthHeader) > MAX_RESPONSE_BYTES) {
    throw new RangeError("upstream_response_too_large");
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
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

export default async function(req: Request): Promise<Response> {
  if (req.method !== "POST") return jsonError(405, "method_not_allowed");

  let base44;
  let user;
  try {
    base44 = createClientFromRequest(req);
    user = await base44.auth.me().catch((error: unknown) => {
      if ((error as { status?: number })?.status === 401) return null;
      throw error;
    });
  } catch (error) {
    const status = (error as { status?: number })?.status;
    return jsonError(
      status === 401 ? 401 : 503,
      status === 401 ? "authentication_required" : "authentication_unavailable",
    );
  }
  if (!user?.id) return jsonError(401, "authentication_required");

  let input: unknown;
  try {
    input = await readRequestJson(req);
  } catch (error) {
    const code = error instanceof RangeError ? "request_too_large" : "invalid_json";
    return jsonError(code === "request_too_large" ? 413 : 400, code);
  }

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return jsonError(400, "invalid_request");
  }
  const body = input as Record<string, unknown>;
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

  let requestPayload: ReturnType<typeof buildP17Payload>;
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

  let endpoint: string;
  let apiKey: string;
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
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  let upstream: Response;
  try {
    upstream = await fetch(endpoint, {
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
  } catch (error) {
    clearTimeout(timeout);
    return jsonError(
      error instanceof DOMException && error.name === "AbortError" ? 504 : 503,
      error instanceof DOMException && error.name === "AbortError"
        ? "p17_timeout"
        : "p17_unavailable",
    );
  } finally {
    clearTimeout(timeout);
  }

  if (upstream.status >= 300 && upstream.status < 400) {
    return jsonError(502, "p17_redirect_rejected");
  }
  if (!upstream.ok) {
    if (upstream.status === 429) return jsonError(429, "p17_rate_limited");
    if (upstream.status === 401 || upstream.status === 403) {
      return jsonError(502, "p17_upstream_auth_error");
    }
    if (upstream.status >= 500) return jsonError(503, "p17_upstream_error");
    return jsonError(502, "p17_invalid_upstream_response");
  }

  let result: unknown;
  try {
    const text = await readResponseText(upstream);
    result = JSON.parse(text);
  } catch {
    return jsonError(502, "p17_invalid_upstream_response");
  }

  try {
    return Response.json(extractP17Completion(result));
  } catch {
    return jsonError(502, "p17_invalid_completion");
  }
}
