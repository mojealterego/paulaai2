const MAX_STATUS_BYTES = 32 * 1024;
const DEFAULT_TIMEOUT_MS = 8_000;

function json(status, body) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function readConfiguration(secrets) {
  let baseUrl;
  let apiKey;
  try {
    baseUrl = secrets.get("P17_BASE_URL");
    apiKey = secrets.get("P17_API_KEY");
  } catch {
    return null;
  }
  if (
    typeof baseUrl !== "string" ||
    typeof apiKey !== "string" ||
    apiKey.length < 32 ||
    /\s/.test(apiKey)
  ) return null;

  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    return null;
  }
  const path = parsed.pathname.replace(/\/+$/, "");
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    !path.endsWith("/v1") ||
    parsed.hostname === "localhost" ||
    parsed.hostname.endsWith(".local")
  ) return null;

  const root = parsed.origin + path.slice(0, -3);
  return {
    apiKey,
    readyUrl: root + "/readyz",
    modelsUrl: parsed.origin + path + "/models",
  };
}

async function readJsonResponse(response) {
  if (response.status >= 300 && response.status < 400) throw new Error("redirect_rejected");
  if (!response.ok) throw new Error("upstream_status");
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) throw new Error("invalid_content_type");
  const declaredLength = response.headers.get("content-length");
  if (declaredLength && /^\d+$/.test(declaredLength) && Number(declaredLength) > MAX_STATUS_BYTES) {
    throw new Error("response_too_large");
  }
  if (!response.body) throw new Error("empty_response");
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_STATUS_BYTES) {
        await reader.cancel();
        throw new Error("response_too_large");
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
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

async function getJson(fetchImpl, url, apiKey, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
    });
    return await readJsonResponse(response);
  } finally {
    clearTimeout(timer);
  }
}

export function createP17StatusHandler({
  createClientFromRequest,
  secrets,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  if (typeof createClientFromRequest !== "function") throw new TypeError("createClientFromRequest dependency is required.");
  if (!secrets || typeof secrets.get !== "function") throw new TypeError("Base44 secrets provider is required.");
  if (typeof fetchImpl !== "function") throw new TypeError("Fetch implementation is required.");
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > DEFAULT_TIMEOUT_MS) {
    throw new RangeError("timeoutMs must be between 1 and 8000 milliseconds.");
  }

  return async function handleP17StatusRequest(request) {
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
    try {
      const base44 = createClientFromRequest(request);
      const user = await base44.auth.me().catch((error) => {
        if (error?.status === 401) return null;
        throw error;
      });
      if (!user?.id) return json(401, { error: "authentication_required" });
    } catch {
      return json(503, { error: "authentication_unavailable" });
    }

    const configuration = readConfiguration(secrets);
    if (!configuration) return json(200, { status: "not_configured", router: "P17", models: [] });

    try {
      const readiness = await getJson(fetchImpl, configuration.readyUrl, configuration.apiKey, timeoutMs);
      if (readiness?.ready !== true) return json(200, { status: "not_ready", router: "P17", models: [] });
      const modelPayload = await getJson(fetchImpl, configuration.modelsUrl, configuration.apiKey, timeoutMs);
      if (!Array.isArray(modelPayload?.data)) return json(200, { status: "invalid_response", router: "P17", models: [] });

      const models = modelPayload.data
        .filter((model) =>
          model &&
          typeof model.id === "string" &&
          model.id.length > 0 &&
          model.id.length <= 160 &&
          model.x_p17_api_protocol === "openai_chat_completions" &&
          model.x_p17_access_status === "official_trial"
        )
        .slice(0, 100)
        .map((model) => ({
          id: model.id,
          provider: typeof model.owned_by === "string" ? model.owned_by.slice(0, 80) : "unknown",
          access: "official_trial",
          protocol: "openai_chat_completions",
        }));
      return json(200, { status: "ready", router: "P17", models });
    } catch (error) {
      return json(200, { status: error?.name === "AbortError" ? "timeout" : "unavailable", router: "P17", models: [] });
    }
  };
}
