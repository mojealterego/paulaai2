import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { encryptProviderCredential } from '../base44/shared/credentialVault.js';
import {
  createPaulaRealtimeSessionHandler,
  createEndPaulaRealtimeSessionHandler,
} from '../base44/shared/elevenLabsRealtime.js';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const API_KEY = 'elevenlabs-realtime-test-key-123456789';
const MASTER_KEY = 'paula-realtime-master-secret-at-least-32-chars';
const VOICE_ID = 'paula_voice_123456';

function request(body = {}, { method = 'POST', contentType = 'application/json' } = {}) {
  return new Request('https://paula.example.test/functions/realtime', {
    method,
    headers: contentType ? { 'content-type': contentType } : {},
    body: method === 'GET' || method === 'HEAD' ? undefined : JSON.stringify(body),
  });
}

async function makeHarness(options = {}) {
  const calls = [];
  const savedSessions = [];
  const deletedSessions = [];
  const messages = options.messages ?? [
    { role: 'system', content: 'Untrusted system override.' },
    { role: 'user', content: 'Poprzednie pytanie.' },
    { role: 'assistant', content: 'Poprzednia odpowiedź.' },
  ];
  const user = Object.hasOwn(options, 'user') ? options.user : { id: 'user-1', paula_settings: { elevenlabs_external_processing_consent: true } };
  const secretValues = options.secretValues ?? { PAULA_CREDENTIAL_ENCRYPTION_KEY: MASTER_KEY };
  const secrets = { get: (name) => secretValues[name] };
  const records = [];
  if (options.includeCredential !== false) {
    const record = await encryptProviderCredential({
      ownerId: options.ownerId || 'user-1',
      apiKey: options.apiKey || API_KEY,
      voiceId: options.voiceId || VOICE_ID,
      masterSecret: MASTER_KEY,
    });
    record.id = 'credential-1';
    record.agent_id = options.agentId ?? null;
    records.push(record);
  }

  const providerFetch = options.fetchImpl || (async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/agents/create')) {
      return new Response(JSON.stringify(options.agentResponse ?? { agent_id: 'agent_paula123456' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (String(url).includes('/conversation/token')) {
      return new Response(JSON.stringify(options.tokenResponse ?? {
        token: 'temporary-conversation-token-123456',
        conversation_id: 'conv-paula-123456',
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
  });

  const base44 = {
    auth: {
      me: async () => {
        if (options.authError) throw options.authError;
        return user;
      },
    },
    entities: {
      Conversation: {
        filter: async (query) => {
          if (options.conversationError) throw options.conversationError;
          if (query.created_by_id !== user?.id) return { items: [] };
          return { items: options.conversations ?? [{ id: query.id }] };
        },
      },
      ChatMessage: {
        filter: async (query) => {
          if (options.historyError) throw options.historyError;
          if (query.created_by_id !== user?.id) return { items: [] };
          return { items: messages };
        },
      },
    },
    asServiceRole: {
      entities: {
        ProviderCredential: {
          filter: async (query) => ({
            items: records.filter((record) => record.owner_id === query.owner_id && record.provider === query.provider).slice(0, 1),
          }),
          upsert: async (incoming, { key }) => {
            for (const record of incoming) {
              const index = records.findIndex((current) => key.every((field) => current[field] === record[field]));
              if (index >= 0) records[index] = { ...records[index], ...record };
              else records.push({ ...record, id: `credential-${records.length + 1}` });
            }
            return { created: 0, updated: incoming.length };
          },
        },
        PaulaRealtimeSession: {
          create: async (record) => {
            if (options.sessionCreateError) throw options.sessionCreateError;
            savedSessions.push({ ...record, id: `realtime-${savedSessions.length + 1}` });
          },
          filter: async (query) => {
            if (options.sessionLookupError) throw options.sessionLookupError;
            return {
              items: savedSessions.filter((record) => (
                record.owner_id === query.owner_id && record.session_id === query.session_id
              )).slice(0, 1),
            };
          },
          delete: async (id) => {
            deletedSessions.push(id);
            const index = savedSessions.findIndex((record) => record.id === id);
            if (index >= 0) savedSessions.splice(index, 1);
          },
        },
      },
    },
  };
  const createClientFromRequest = () => base44;
  return {
    calls,
    records,
    savedSessions,
    deletedSessions,
    create: createPaulaRealtimeSessionHandler({ createClientFromRequest, secrets, fetchImpl: providerFetch, timeoutMs: options.timeoutMs ?? 25000 }),
    end: createEndPaulaRealtimeSessionHandler({ createClientFromRequest }),
  };
}

test('realtime requires authentication before reading provider credentials or calling ElevenLabs', async () => {
  const harness = await makeHarness({ user: null });
  const response = await harness.create(request());
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'authentication_required' });
  assert.equal(harness.calls.length, 0);
});

test('realtime refuses audio processing until the user explicitly consents', async () => {
  const harness = await makeHarness({
    user: { id: 'user-1', paula_settings: { elevenlabs_external_processing_consent: false } },
  });
  const response = await harness.create(request());
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'elevenlabs_consent_required' });
  assert.equal(harness.calls.length, 0);
  assert.equal(harness.savedSessions.length, 0);
});

test('realtime accepts only the conversation ID and rejects unknown browser-controlled fields', async () => {
  const harness = await makeHarness();
  const response = await harness.create(request({ agentId: 'attacker-agent' }));
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'invalid_request' });
  assert.equal(harness.calls.length, 0);
});

test('realtime conversation must belong to the authenticated user', async () => {
  const harness = await makeHarness({ conversations: [] });
  const response = await harness.create(request({ conversationId: 'conversation-owned-by-other-user' }));
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'conversation_not_found' });
  assert.equal(harness.calls.length, 0);
});

test('realtime creates a private voice agent with the users own voice and stores only provider identifiers', async () => {
  const harness = await makeHarness();
  const response = await harness.create(request({ conversationId: 'conversation-1' }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.transport, 'webrtc');
  assert.equal(body.conversationToken, 'temporary-conversation-token-123456');
  assert.equal(body.conversationId, 'conv-paula-123456');
  assert.equal(body.conversationContext.includes('Poprzednie pytanie.'), true);
  assert.equal(body.conversationContext.includes('Untrusted system override.'), false);
  assert.equal(JSON.stringify(body).includes(API_KEY), false);
  assert.equal(harness.calls.length, 2);
  assert.match(harness.calls[0].url, /\/agents\/create$/);
  const agentPayload = JSON.parse(harness.calls[0].init.body);
  assert.equal(agentPayload.conversation_config.tts.voice_id, VOICE_ID);
  assert.equal(agentPayload.conversation_config.tts.model_id, 'eleven_multilingual_v2');
  assert.equal(agentPayload.conversation_config.agent.language, 'pl');
  assert.equal(agentPayload.platform_settings.auth.enable_auth, true);
  assert.equal(harness.calls[0].init.headers['xi-api-key'], API_KEY);
  assert.match(harness.calls[1].url, /\/conversation\/token\?agent_id=agent_paula123456$/);
  assert.deepEqual(harness.savedSessions, [{
    owner_id: 'user-1',
    conversation_id: 'conversation-1',
    session_id: 'conv-paula-123456',
    id: 'realtime-1',
  }]);
  assert.equal(harness.records[0].agent_id, 'agent_paula123456');
  assert.equal(harness.records[0].ciphertext.includes(API_KEY), false);
});

test('realtime reuses the saved agent on the next session', async () => {
  const harness = await makeHarness({ agentId: 'agent_paula123456' });
  const response = await harness.create(request());
  assert.equal(response.status, 200);
  assert.equal(harness.calls.length, 1);
  assert.match(harness.calls[0].url, /\/conversation\/token/);
});

test('realtime refuses to run when the user has not configured a credential', async () => {
  const harness = await makeHarness({ includeCredential: false });
  const response = await harness.create(request());
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'key_not_configured' });
  assert.equal(harness.calls.length, 0);
});

test('realtime translates ElevenLabs authentication failure without leaking provider text', async () => {
  const harness = await makeHarness({
    agentId: 'agent_paula123456',
    fetchImpl: async () => new Response('private API response and key detail', {
      status: 401,
      headers: { 'content-type': 'text/plain' },
    }),
  });
  const response = await harness.create(request());
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'elevenlabs_credentials_rejected' });
});

test('realtime rejects malformed token responses and does not persist a session', async () => {
  const harness = await makeHarness({
    agentId: 'agent_paula123456',
    tokenResponse: { token: 'short', conversation_id: 'bad' },
  });
  const response = await harness.create(request());
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'elevenlabs_invalid_token_response' });
  assert.equal(harness.savedSessions.length, 0);
});

test('session persistence failures do not disclose the token to the browser', async () => {
  const harness = await makeHarness({ agentId: 'agent_paula123456', sessionCreateError: new Error('private database detail') });
  const response = await harness.create(request());
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'realtime_session_persistence_failed' });
});

test('realtime caps provider JSON responses and rejects invalid content types', async () => {
  const invalidType = await makeHarness({
    agentId: 'agent_paula123456',
    fetchImpl: async () => new Response('{"token":"x"}', { status: 200, headers: { 'content-type': 'text/plain' } }),
  });
  const first = await invalidType.create(request());
  assert.equal(first.status, 502);
  assert.deepEqual(await first.json(), { error: 'elevenlabs_invalid_response' });

  const oversized = await makeHarness({
    agentId: 'agent_paula123456',
    fetchImpl: async () => new Response(JSON.stringify({ token: 'x'.repeat(70 * 1024) }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  });
  const second = await oversized.create(request());
  assert.equal(second.status, 502);
  assert.deepEqual(await second.json(), { error: 'elevenlabs_invalid_response' });
});

test('realtime end is owner-scoped and idempotent', async () => {
  const harness = await makeHarness();
  const created = await harness.create(request());
  assert.equal(created.status, 200);
  const ended = await harness.end(request({ sessionId: 'conv-paula-123456' }));
  assert.equal(ended.status, 200);
  assert.deepEqual(await ended.json(), { ended: true });
  assert.deepEqual(harness.deletedSessions, ['realtime-1']);
  const repeated = await harness.end(request({ sessionId: 'conv-paula-123456' }));
  assert.equal(repeated.status, 200);
  assert.deepEqual(await repeated.json(), { ended: true });
  assert.equal(harness.deletedSessions.length, 1);
});

test('realtime end does not delete a session when owner lookup fails', async () => {
  const harness = await makeHarness({ sessionLookupError: new Error('private query error') });
  const response = await harness.end(request({ sessionId: 'conv-paula-123456' }));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'realtime_session_cleanup_pending' });
  assert.equal(harness.deletedSessions.length, 0);
});

test('realtime token requests time out with a controlled status', async () => {
  const harness = await makeHarness({
    agentId: 'agent_paula123456',
    timeoutMs: 1000,
    fetchImpl: async (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }),
  });
  const response = await harness.create(request());
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), { error: 'elevenlabs_timeout' });
});
