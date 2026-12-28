const PROVIDER = 'elevenlabs';
const RECORD_VERSION = 1;
const MAX_BODY_BYTES = 8 * 1024;
const MIN_API_KEY_LENGTH = 20;
const MAX_API_KEY_LENGTH = 256;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

function json(status, body) {
  return Response.json(body, { status });
}

function getSecret(secrets, name) {
  try {
    const value = secrets?.get?.(name);
    return typeof value === 'string' ? value : '';
  } catch {
    return '';
  }
}

async function deriveKey(masterSecret) {
  if (typeof masterSecret !== 'string' || masterSecret.length < 32) {
    throw new Error('credential_encryption_not_configured');
  }
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(masterSecret));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

function toBase64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length > 16_384) {
    throw new Error('invalid_ciphertext');
  }
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function associatedData(ownerId) {
  return encoder.encode(`${PROVIDER}:${ownerId}:v${RECORD_VERSION}`);
}

export async function encryptProviderCredential({ ownerId, apiKey, voiceId, masterSecret }) {
  if (typeof ownerId !== 'string' || !ownerId.trim()) throw new TypeError('ownerId is required.');
  if (typeof apiKey !== 'string' || apiKey.length < MIN_API_KEY_LENGTH || apiKey.length > MAX_API_KEY_LENGTH || /[\s\u0000-\u001f\u007f]/.test(apiKey)) {
    throw new TypeError('apiKey is malformed.');
  }
  if (typeof voiceId !== 'string' || !/^[a-zA-Z0-9_-]{8,128}$/.test(voiceId)) {
    throw new TypeError('voiceId is malformed.');
  }
  const key = await deriveKey(masterSecret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = encoder.encode(JSON.stringify({ apiKey }));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: associatedData(ownerId), tagLength: 128 },
    key,
    plaintext,
  );
  return {
    owner_id: ownerId,
    provider: PROVIDER,
    ciphertext: toBase64(new Uint8Array(ciphertext)),
    iv: toBase64(iv),
    version: RECORD_VERSION,
    voice_id: voiceId,
  };
}

export async function decryptProviderCredential({ record, ownerId, masterSecret }) {
  if (!record || record.owner_id !== ownerId || record.provider !== PROVIDER || record.version !== RECORD_VERSION) {
    throw new Error('credential_record_invalid');
  }
  const key = await deriveKey(masterSecret);
  const plaintext = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: fromBase64(record.iv),
      additionalData: associatedData(ownerId),
      tagLength: 128,
    },
    key,
    fromBase64(record.ciphertext),
  );
  const decoded = JSON.parse(decoder.decode(plaintext));
  if (typeof decoded?.apiKey !== 'string'
    || decoded.apiKey.length < MIN_API_KEY_LENGTH
    || decoded.apiKey.length > MAX_API_KEY_LENGTH
    || /[\s\u0000-\u001f\u007f]/.test(decoded.apiKey)) {
    throw new Error('credential_payload_invalid');
  }
  return decoded.apiKey;
}

export async function loadElevenLabsCredential({ base44, ownerId, secrets }) {
  const masterSecret = getSecret(secrets, 'PAULA_CREDENTIAL_ENCRYPTION_KEY');
  if (masterSecret.length < 32) return { error: 'encryption_not_configured' };
  try {
    const result = await base44.asServiceRole.entities.ProviderCredential.filter(
      { owner_id: ownerId, provider: PROVIDER },
      { limit: 1 },
    );
    const record = Array.isArray(result?.items) ? result.items[0] : null;
    if (!record) return { error: 'key_not_configured' };
    const apiKey = await decryptProviderCredential({ record, ownerId, masterSecret });
    if (typeof record.voice_id !== 'string' || !/^[a-zA-Z0-9_-]{8,128}$/.test(record.voice_id)) {
      return { error: 'voice_not_configured' };
    }
    return { apiKey, voiceId: record.voice_id, agentId: typeof record.agent_id === 'string' ? record.agent_id : null, record };
  } catch {
    return { error: 'credential_unavailable' };
  }
}

async function authenticate(createClientFromRequest, request) {
  try {
    const base44 = createClientFromRequest(request);
    const user = await base44.auth.me().catch((error) => {
      if (error?.status === 401) return null;
      throw error;
    });
    return user?.id ? { base44, user } : { error: json(401, { error: 'authentication_required' }) };
  } catch {
    return { error: json(503, { error: 'authentication_unavailable' }) };
  }
}

async function readJsonBody(request) {
  const contentType = (request.headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') return { error: json(415, { error: 'invalid_content_type' }) };
  const declared = request.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > MAX_BODY_BYTES)) {
    return { error: json(413, { error: 'request_too_large' }) };
  }
  if (!request.body) return { error: json(400, { error: 'invalid_json' }) };
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        return { error: json(413, { error: 'request_too_large' }) };
      }
      chunks.push(value);
    }
  } catch {
    return { error: json(400, { error: 'invalid_json' }) };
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
    return { body: JSON.parse(decoder.decode(bytes)) };
  } catch {
    return { error: json(400, { error: 'invalid_json' }) };
  }
}

export function createSaveElevenLabsCredentialHandler({
  createClientFromRequest,
  secrets,
  fetchImpl = globalThis.fetch,
  timeoutMs = 10_000,
}) {
  if (typeof createClientFromRequest !== 'function') throw new TypeError('createClientFromRequest is required.');
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl is required.');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30_000) {
    throw new RangeError('timeoutMs must be between 1000 and 30000.');
  }

  return async function handleSaveElevenLabsCredential(request) {
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
    const auth = await authenticate(createClientFromRequest, request);
    if (auth.error) return auth.error;

    const masterSecret = getSecret(secrets, 'PAULA_CREDENTIAL_ENCRYPTION_KEY');
    if (masterSecret.length < 32) return json(503, { error: 'encryption_not_configured' });

    const parsed = await readJsonBody(request);
    if (parsed.error) return parsed.error;
    const body = parsed.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)
      || Object.keys(body).some((key) => !['apiKey', 'voiceId'].includes(key))
      || typeof body.apiKey !== 'string'
      || body.apiKey.length < MIN_API_KEY_LENGTH
      || body.apiKey.length > MAX_API_KEY_LENGTH
      || /[\s\u0000-\u001f\u007f]/.test(body.apiKey)
      || typeof body.voiceId !== 'string'
      || !/^[a-zA-Z0-9_-]{8,128}$/.test(body.voiceId)) {
      return json(400, { error: 'invalid_credential_input' });
    }

    try {
      const entity = auth.base44.asServiceRole.entities.ProviderCredential;
      const existing = await entity.filter(
        { owner_id: auth.user.id, provider: PROVIDER },
        { limit: 1 },
      );
      const current = Array.isArray(existing?.items) ? existing.items[0] : null;
      let currentKey = null;
      if (current?.agent_id) {
        try {
          currentKey = await decryptProviderCredential({
            record: current,
            ownerId: auth.user.id,
            masterSecret,
          });
        } catch {
          return json(503, { error: 'previous_credential_unavailable' });
        }
      }

      const sameProviderConfiguration = currentKey === body.apiKey && current?.voice_id === body.voiceId;
      if (current?.agent_id && !sameProviderConfiguration) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const response = await fetchImpl(
            `https://api.elevenlabs.io/v1/convai/agents/${encodeURIComponent(current.agent_id)}`,
            {
              method: 'DELETE',
              headers: { 'xi-api-key': currentKey, accept: 'application/json' },
              signal: controller.signal,
              redirect: 'manual',
              cache: 'no-store',
            },
          );
          if (!(response.ok || response.status === 404)) {
            return json(response.status === 429 ? 429 : 503, { error: 'previous_agent_cleanup_failed' });
          }
        } catch {
          return json(controller.signal.aborted ? 504 : 503, {
            error: controller.signal.aborted ? 'previous_agent_cleanup_timeout' : 'previous_agent_cleanup_failed',
          });
        } finally {
          clearTimeout(timeout);
        }
      }

      const record = await encryptProviderCredential({
        ownerId: auth.user.id,
        apiKey: body.apiKey,
        voiceId: body.voiceId,
        masterSecret,
      });
      record.agent_id = sameProviderConfiguration && typeof current?.agent_id === 'string'
        ? current.agent_id
        : null;
      if (typeof entity.upsert !== 'function') throw new Error('provider_credential_upsert_unavailable');
      await entity.upsert([record], { key: ['owner_id', 'provider'] });
      return json(200, { saved: true, provider: PROVIDER, agentReady: Boolean(record.agent_id) });
    } catch {
      return json(503, { error: 'credential_save_failed' });
    }
  };
}

export function createDeleteElevenLabsCredentialHandler({
  createClientFromRequest,
  secrets,
  fetchImpl = globalThis.fetch,
  timeoutMs = 10_000,
}) {
  if (typeof createClientFromRequest !== 'function') throw new TypeError('createClientFromRequest is required.');
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl is required.');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30_000) {
    throw new RangeError('timeoutMs must be between 1000 and 30000.');
  }

  return async function handleDeleteElevenLabsCredential(request) {
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
    const auth = await authenticate(createClientFromRequest, request);
    if (auth.error) return auth.error;
    const entity = auth.base44.asServiceRole.entities.ProviderCredential;

    let current;
    try {
      const result = await entity.filter(
        { owner_id: auth.user.id, provider: PROVIDER },
        { limit: 1 },
      );
      current = Array.isArray(result?.items) ? result.items[0] : null;
    } catch {
      return json(503, { error: 'credential_lookup_failed' });
    }

    if (!current?.id) return json(200, { deleted: true, remoteAgentDeleted: false });

    let remoteAgentDeleted = false;
    if (current.agent_id) {
      const masterSecret = getSecret(secrets, 'PAULA_CREDENTIAL_ENCRYPTION_KEY');
      let apiKey = '';
      try {
        apiKey = await decryptProviderCredential({
          record: current,
          ownerId: auth.user.id,
          masterSecret,
        });
      } catch {
        apiKey = '';
      }

      if (apiKey) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const response = await fetchImpl(
            `https://api.elevenlabs.io/v1/convai/agents/${encodeURIComponent(current.agent_id)}`,
            {
              method: 'DELETE',
              headers: { 'xi-api-key': apiKey, accept: 'application/json' },
              signal: controller.signal,
              redirect: 'manual',
              cache: 'no-store',
            },
          );
          remoteAgentDeleted = response.ok || response.status === 404;
        } catch {
          remoteAgentDeleted = false;
        } finally {
          clearTimeout(timeout);
        }
      }
    }

    try {
      // Removing the local credential must remain possible if the remote key was revoked
      // or the provider is offline. In that case the user may remove the orphan agent in ElevenLabs.
      await entity.delete(current.id);
      return json(200, { deleted: true, remoteAgentDeleted });
    } catch {
      return json(503, { error: 'credential_delete_failed' });
    }
  };
}
