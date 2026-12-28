const MAX_CREATE_BODY_BYTES = 128 * 1024;
const MAX_END_BODY_BYTES = 8 * 1024;
const MAX_SDP_CHARS = 100_000;
const MAX_SESSION_ID_CHARS = 256;

function json(status, body) {
  return Response.json(body, { status });
}

class RequestError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

async function readJson(request, maxBytes) {
  const contentType = request.headers.get('content-type') || '';
  if (contentType.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError('invalid_content_type', 415);
  }

  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) throw new RequestError('invalid_content_length');
    if (Number(contentLength) > maxBytes) throw new RequestError('request_too_large', 413);
  }

  if (!request.body) throw new RequestError('invalid_json');
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new RequestError('request_too_large', 413);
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
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new RequestError('invalid_json');
  }
}

function isSdp(value) {
  return typeof value === 'string'
    && value.length > 0
    && value.length <= MAX_SDP_CHARS
    && /(^|\r?\n)v=0(\r?\n|$)/.test(value)
    && /(^|\r?\n)o=/.test(value)
    && /(^|\r?\n)m=audio\s/.test(value);
}

function safeUpstreamStatus(error) {
  const status = Number(error?.status);
  return [402, 403, 429, 502, 503].includes(status) ? status : 503;
}

async function authenticate(createClientFromRequest, request) {
  let base44;
  try {
    base44 = createClientFromRequest(request);
    const user = await base44.auth.me().catch((error) => {
      if (error?.status === 401) return null;
      throw error;
    });
    return { base44, user };
  } catch {
    return { error: json(503, { error: 'authentication_unavailable' }) };
  }
}

function requireObjectWithKeys(value, allowedKeys) {
  return value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && Object.keys(value).every((key) => allowedKeys.has(key));
}

async function cleanupRemoteSession(base44, sessionId) {
  if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > MAX_SESSION_ID_CHARS) return;
  try {
    await base44.asServiceRole.liveSessions.end(sessionId);
  } catch {
    // Never expose provider details. The create endpoint returns a controlled failure.
  }
}

export function createVoiceSessionHandler({
  createClientFromRequest,
  profileId,
  voiceInstructions,
  agentInstructions,
}) {
  if (typeof createClientFromRequest !== 'function') throw new TypeError('createClientFromRequest is required.');
  if (typeof profileId !== 'string' || !profileId.trim()) throw new TypeError('profileId is required.');
  if (typeof voiceInstructions !== 'string' || !voiceInstructions.trim()) throw new TypeError('voiceInstructions are required.');
  if (typeof agentInstructions !== 'string' || !agentInstructions.trim()) throw new TypeError('agentInstructions are required.');

  return async function handleCreateVoiceSession(request) {
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });

    const auth = await authenticate(createClientFromRequest, request);
    if (auth.error) return auth.error;
    const { base44, user } = auth;
    if (!user?.id) return json(401, { error: 'authentication_required' });

    let body;
    try {
      body = await readJson(request, MAX_CREATE_BODY_BYTES);
    } catch (error) {
      return json(error.status || 400, { error: error.code || 'invalid_json' });
    }

    if (!requireObjectWithKeys(body, new Set(['sdp', 'conversationId']))) {
      return json(400, { error: 'invalid_request' });
    }
    if (!isSdp(body.sdp)) return json(400, { error: 'invalid_sdp' });
    if (body.conversationId !== undefined && (
      typeof body.conversationId !== 'string'
      || !body.conversationId.trim()
      || body.conversationId.length > MAX_SESSION_ID_CHARS
    )) return json(400, { error: 'invalid_conversation_id' });

    let initialMessages;
    if (body.conversationId !== undefined) {
      try {
        const conversations = await base44.entities.Conversation.filter(
          { id: body.conversationId.trim(), created_by_id: user.id },
          { limit: 1 },
        );
        if (!Array.isArray(conversations?.items) || conversations.items.length === 0) {
          return json(404, { error: 'conversation_not_found' });
        }
        const history = await base44.entities.ChatMessage.filter(
          { conversation_id: body.conversationId.trim(), created_by_id: user.id },
          { sort: '-created_date', limit: 12 },
        );
        initialMessages = (Array.isArray(history?.items) ? history.items : [])
          .reverse()
          .filter((message) => ['user', 'assistant'].includes(message.role)
            && typeof message.content === 'string'
            && message.content.trim())
          .map((message) => ({ role: message.role, text: message.content.slice(0, 1500) }));
      } catch {
        return json(503, { error: 'conversation_unavailable' });
      }
    }

    let session;
    try {
      session = await base44.asServiceRole.liveSessions.create({
        sdp: body.sdp,
        mcpProfileId: profileId,
        voice: 'marin',
        voiceInstructions,
        agentInstructions,
        ...(initialMessages?.length ? { initialMessages } : {}),
      });
    } catch (error) {
      return json(safeUpstreamStatus(error), { error: 'voice_provider_unavailable' });
    }

    const sessionId = session?.sessionId;
    if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > MAX_SESSION_ID_CHARS || !isSdp(session?.sdp)) {
      await cleanupRemoteSession(base44, sessionId);
      return json(502, { error: 'invalid_voice_provider_response' });
    }

    try {
      await base44.asServiceRole.entities.VoiceSession.create({ owner_id: user.id, session_id: sessionId });
    } catch {
      await cleanupRemoteSession(base44, sessionId);
      return json(503, { error: 'voice_session_persistence_failed' });
    }

    const result = { sessionId, sdp: session.sdp };
    if (typeof session.expiresAt === 'string' || typeof session.expiresAt === 'number') {
      result.expiresAt = session.expiresAt;
    }
    return json(200, result);
  };
}

export function createEndVoiceSessionHandler({ createClientFromRequest }) {
  if (typeof createClientFromRequest !== 'function') throw new TypeError('createClientFromRequest is required.');

  return async function handleEndVoiceSession(request) {
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });

    const auth = await authenticate(createClientFromRequest, request);
    if (auth.error) return auth.error;
    const { base44, user } = auth;
    if (!user?.id) return json(401, { error: 'authentication_required' });

    let body;
    try {
      body = await readJson(request, MAX_END_BODY_BYTES);
    } catch (error) {
      return json(error.status || 400, { error: error.code || 'invalid_json' });
    }
    if (!requireObjectWithKeys(body, new Set(['sessionId']))
      || typeof body.sessionId !== 'string'
      || !body.sessionId.trim()
      || body.sessionId.length > MAX_SESSION_ID_CHARS) {
      return json(400, { error: 'invalid_request' });
    }

    const sessionId = body.sessionId.trim();
    let records;
    try {
      records = await base44.asServiceRole.entities.VoiceSession.filter(
        { owner_id: user.id, session_id: sessionId },
        { limit: 1 },
      );
    } catch {
      return json(503, { error: 'voice_session_lookup_unavailable' });
    }
    const record = Array.isArray(records?.items) ? records.items[0] : null;
    if (!record) return json(200, { ended: true });
    if (typeof record.id !== 'string' || !record.id.trim()) {
      return json(503, { error: 'voice_session_cleanup_pending' });
    }

    try {
      await base44.asServiceRole.liveSessions.end(sessionId);
      await base44.asServiceRole.entities.VoiceSession.delete(record.id);
      return json(200, { ended: true });
    } catch {
      return json(503, { error: 'voice_session_cleanup_pending' });
    }
  };
}
