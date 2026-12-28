import { loadElevenLabsCredential } from './credentialVault.js';

const MAX_TEXT_LENGTH = 1000;
const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 20_000;

function json(status, body) {
  return Response.json(body, { status });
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

async function readRequest(request) {
  if ((request.headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return { error: json(415, { error: 'invalid_content_type' }) };
  }
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_REQUEST_BYTES)) {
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
      if (total > MAX_REQUEST_BYTES) {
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
  let body;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { error: json(400, { error: 'invalid_json' }) };
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => key !== 'text')
    || typeof body.text !== 'string' || !body.text.trim() || body.text.length > MAX_TEXT_LENGTH) {
    return { error: json(400, { error: 'invalid_text' }) };
  }
  return { text: body.text.trim() };
}

function encodeBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function readAudioBody(response) {
  const declaredLength = Number(response.headers.get('content-length') || 0);
  if (declaredLength > MAX_AUDIO_BYTES) throw new RangeError('audio_response_too_large');
  if (!response.body) throw new TypeError('missing_audio_body');
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_AUDIO_BYTES) {
        await reader.cancel();
        throw new RangeError('audio_response_too_large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!total) throw new TypeError('empty_audio_body');
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function resolveConfig({ base44, userId, secrets }) {
  const credential = await loadElevenLabsCredential({ base44, ownerId: userId, secrets });
  if (credential.error) return credential;
  return {
    apiKey: credential.apiKey,
    voiceId: credential.voiceId,
    agentId: credential.agentId,
    credentialRecord: credential.record,
  };
}

export function createPaulaSpeechHandler({
  createClientFromRequest,
  secrets,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  if (typeof createClientFromRequest !== 'function') throw new TypeError('createClientFromRequest is required.');
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl is required.');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 60_000) throw new RangeError('timeoutMs must be between 1000 and 60000.');

  return async function handlePaulaSpeech(request) {
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
    const auth = await authenticate(createClientFromRequest, request);
    if (auth.error) return auth.error;

    if (auth.user.paula_settings?.elevenlabs_external_processing_consent !== true) {
      return json(403, { error: 'elevenlabs_consent_required' });
    }

    const input = await readRequest(request);
    if (input.error) return input.error;
    const config = await resolveConfig({ base44: auth.base44, userId: auth.user.id, secrets });
    if (config.error) return json(503, { error: config.error });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const upstream = await fetchImpl(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.voiceId)}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': config.apiKey,
            'content-type': 'application/json',
            accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text: input.text,
            model_id: 'eleven_multilingual_v2',
            language_code: 'pl',
            voice_settings: { stability: 0.55, similarity_boost: 0.85, style: 0.15, use_speaker_boost: true },
          }),
          signal: controller.signal,
          redirect: 'manual',
          cache: 'no-store',
        },
      );
      if (upstream.status >= 300 && upstream.status < 400) return json(502, { error: 'speech_redirect_rejected' });
      if (!upstream.ok) {
        const status = upstream.status === 401 || upstream.status === 403 ? 502
          : upstream.status === 429 ? 429 : 503;
        return json(status, { error: 'speech_provider_unavailable' });
      }
      const contentType = (upstream.headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase();
      if (contentType !== 'audio/mpeg') return json(502, { error: 'invalid_speech_response' });
      const bytes = await readAudioBody(upstream);
      return json(200, { audioBase64: encodeBase64(bytes), mimeType: 'audio/mpeg' });
    } catch (error) {
      if (error instanceof RangeError) return json(502, { error: 'speech_response_too_large' });
      const timedOut = controller.signal.aborted || error?.name === 'AbortError';
      return json(timedOut ? 504 : 503, {
        error: timedOut ? 'speech_provider_timeout' : 'speech_provider_unavailable',
      });
    } finally {
      clearTimeout(timeout);
    }
  };
}

export function createPaulaVoiceStatusHandler({ createClientFromRequest, secrets, fetchImpl = globalThis.fetch, timeoutMs = 8000 }) {
  if (typeof createClientFromRequest !== 'function') throw new TypeError('createClientFromRequest is required.');
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl is required.');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30_000) throw new RangeError('timeoutMs must be between 1000 and 30000.');

  return async function handlePaulaVoiceStatus(request) {
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
    const auth = await authenticate(createClientFromRequest, request);
    if (auth.error) return auth.error;
    const config = await resolveConfig({ base44: auth.base44, userId: auth.user.id, secrets });
    if (config.error) {
      const status = config.error === 'key_not_configured' ? 'key_not_configured'
        : config.error === 'encryption_not_configured' ? 'encryption_not_configured'
          : config.error === 'voice_not_configured' ? 'voice_not_configured' : 'credential_unavailable';
      return json(200, { status });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(config.voiceId)}`, {
        method: 'GET',
        headers: { 'xi-api-key': config.apiKey, accept: 'application/json' },
        signal: controller.signal,
        redirect: 'manual',
        cache: 'no-store',
      });
      if (response.status < 200 || response.status >= 300) {
        if (response.status === 401 || response.status === 403) return json(200, { status: 'invalid_credentials' });
        if (response.status === 404) return json(200, { status: 'voice_not_found' });
        if (response.status === 429) return json(200, { status: 'rate_limited' });
        return json(200, { status: 'provider_unavailable' });
      }
      const payload = await response.json().catch(() => null);
      if (!payload || payload.voice_id !== config.voiceId) return json(200, { status: 'invalid_response' });
      return json(200, {
        status: 'connected',
        voiceName: typeof payload.name === 'string' ? payload.name.slice(0, 80) : 'Custom voice',
        agentReady: Boolean(config.agentId),
      });
    } catch (error) {
      return json(200, { status: error?.name === 'AbortError' ? 'timeout' : 'provider_unavailable' });
    } finally {
      clearTimeout(timeout);
    }
  };
}
