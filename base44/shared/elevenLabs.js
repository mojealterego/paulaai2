const MAX_TEXT_LENGTH = 1000;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 20_000;

function json(status, body) {
  return Response.json(body, { status });
}

function readConfig(secrets) {
  const apiKey = secrets?.ELEVENLABS_API_KEY;
  const voiceId = secrets?.ELEVENLABS_VOICE_ID;
  if (typeof apiKey !== 'string' || apiKey.trim().length < 20 || /\s/.test(apiKey)) {
    return { error: 'not_configured' };
  }
  if (typeof voiceId !== 'string' || !/^[a-zA-Z0-9_-]{8,128}$/.test(voiceId)) {
    return { error: 'voice_not_configured' };
  }
  return { apiKey: apiKey.trim(), voiceId };
}

async function authenticate(createClientFromRequest, request) {
  try {
    const base44 = createClientFromRequest(request);
    const user = await base44.auth.me();
    return user?.id ? { user } : { error: json(401, { error: 'authentication_required' }) };
  } catch {
    return { error: json(503, { error: 'authentication_unavailable' }) };
  }
}

async function readRequest(request) {
  if ((request.headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return { error: json(415, { error: 'invalid_content_type' }) };
  }
  const length = request.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > 16_384)) {
    return { error: json(413, { error: 'request_too_large' }) };
  }
  let body;
  try {
    body = await request.json();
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
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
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

    const config = readConfig(secrets);
    if (config.error) return json(503, { error: config.error });

    const input = await readRequest(request);
    if (input.error) return input.error;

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
      if (upstream.status < 200 || upstream.status >= 300) {
        const status = upstream.status === 401 || upstream.status === 403 ? 502
          : upstream.status === 429 ? 429 : 503;
        return json(status, { error: 'speech_provider_unavailable' });
      }
      const contentType = (upstream.headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase();
      if (contentType !== 'audio/mpeg') return json(502, { error: 'invalid_speech_response' });
      const declaredLength = Number(upstream.headers.get('content-length') || 0);
      if (declaredLength > MAX_AUDIO_BYTES) return json(502, { error: 'speech_response_too_large' });
      const bytes = new Uint8Array(await upstream.arrayBuffer());
      if (!bytes.length || bytes.length > MAX_AUDIO_BYTES) return json(502, { error: 'invalid_speech_response' });
      return json(200, { audioBase64: encodeBase64(bytes), mimeType: 'audio/mpeg' });
    } catch (error) {
      return json(error?.name === 'AbortError' ? 504 : 503, {
        error: error?.name === 'AbortError' ? 'speech_provider_timeout' : 'speech_provider_unavailable',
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
    const config = readConfig(secrets);
    if (config.error) return json(200, { status: config.error });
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
      if (response.status === 401 || response.status === 403) return json(200, { status: 'invalid_credentials' });
      if (response.status === 404) return json(200, { status: 'voice_not_found' });
      if (response.status === 429) return json(200, { status: 'rate_limited' });
      if (!response.ok) return json(200, { status: 'provider_unavailable' });
      const payload = await response.json().catch(() => null);
      if (!payload || payload.voice_id !== config.voiceId) return json(200, { status: 'invalid_response' });
      return json(200, { status: 'connected', voiceName: typeof payload.name === 'string' ? payload.name.slice(0, 80) : 'Custom voice' });
    } catch (error) {
      return json(200, { status: error?.name === 'AbortError' ? 'timeout' : 'provider_unavailable' });
    } finally {
      clearTimeout(timeout);
    }
  };
}
