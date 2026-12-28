import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import {
  createSaveElevenLabsCredentialHandler,
  createDeleteElevenLabsCredentialHandler,
  encryptProviderCredential,
  decryptProviderCredential,
  loadElevenLabsCredential,
} from '../base44/shared/credentialVault.js';
import { createPaulaSpeechHandler, createPaulaVoiceStatusHandler } from '../base44/shared/elevenLabs.js';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const API_KEY = 'elevenlabs-test-api-key-0123456789';
const MASTER_KEY = 'paula-test-encryption-secret-32-characters-minimum';
const VOICE_ID = 'paula_voice_123456';

function makeRequest(body = {}, { method = 'POST', contentType = 'application/json' } = {}) {
  return new Request('https://paula.example.test/functions/elevenlabs', {
    method,
    headers: contentType ? { 'content-type': contentType } : {},
    body: method === 'GET' || method === 'HEAD' ? undefined : JSON.stringify(body),
  });
}

function createHarness(options = {}) {
  const calls = [];
  const records = [];
  let nextId = 0;
  const user = Object.hasOwn(options, 'user') ? options.user : { id: 'user-1', paula_settings: { elevenlabs_external_processing_consent: true } };
  const secretValues = options.secretValues || {
    PAULA_CREDENTIAL_ENCRYPTION_KEY: MASTER_KEY,
    ELEVENLABS_VOICE_ID: VOICE_ID,
  };
  const secrets = { get: (name) => secretValues[name] };
  const entity = {
    filter: async (query) => ({ items: records.filter((r) => r.owner_id === query.owner_id && r.provider === query.provider).slice(0, 1) }),
    upsert: async (incoming, { key }) => {
      for (const record of incoming) {
        const index = records.findIndex((existing) => key.every((field) => existing[field] === record[field]));
        if (index >= 0) records[index] = { ...records[index], ...record };
        else records.push({ ...record, id: `credential-${++nextId}` });
      }
      return { created: 0, updated: incoming.length };
    },
    delete: async (id) => {
      const index = records.findIndex((r) => r.id === id);
      if (index >= 0) records.splice(index, 1);
    },
  };
  const base44 = {
    auth: { me: async () => {
      if (options.authError) throw options.authError;
      return user;
    } },
    asServiceRole: { entities: { ProviderCredential: entity } },
  };
  const fetchImpl = options.fetchImpl || (async (url, init) => {
    calls.push({ url, init });
    if (url.includes('/text-to-speech/')) {
      return new Response(new Uint8Array([0x49, 0x44, 0x33]), {
        status: 200, headers: { 'content-type': 'audio/mpeg' },
      });
    }
    return new Response(JSON.stringify({ voice_id: VOICE_ID, name: 'Paula Custom Voice' }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  });
  const createClientFromRequest = () => base44;
  return {
    calls,
    records,
    secrets,
    save: createSaveElevenLabsCredentialHandler({ createClientFromRequest, secrets, fetchImpl, timeoutMs: 2000 }),
    remove: createDeleteElevenLabsCredentialHandler({ createClientFromRequest, secrets, fetchImpl }),
    speech: createPaulaSpeechHandler({ createClientFromRequest, secrets, fetchImpl, timeoutMs: 2000 }),
    status: createPaulaVoiceStatusHandler({ createClientFromRequest, secrets, fetchImpl, timeoutMs: 2000 }),
  };
}

test('AES-GCM encrypts the key and never stores its plaintext', async () => {
  const record = await encryptProviderCredential({ ownerId: 'user-1', apiKey: API_KEY, voiceId: VOICE_ID, masterSecret: MASTER_KEY });
  assert.equal(record.owner_id, 'user-1');
  assert.equal(record.provider, 'elevenlabs');
  assert.equal(record.version, 1);
  assert.notEqual(record.ciphertext, API_KEY);
  assert.equal(record.ciphertext.includes(API_KEY), false);
  assert.equal(await decryptProviderCredential({ record, ownerId: 'user-1', masterSecret: MASTER_KEY }), API_KEY);
});

test('AES-GCM rejects a different owner or wrong master key', async () => {
  const record = await encryptProviderCredential({ ownerId: 'user-1', apiKey: API_KEY, voiceId: VOICE_ID, masterSecret: MASTER_KEY });
  await assert.rejects(() => decryptProviderCredential({ record, ownerId: 'user-2', masterSecret: MASTER_KEY }));
  await assert.rejects(() => decryptProviderCredential({ record, ownerId: 'user-1', masterSecret: 'different-master-key-that-is-at-least-32-chars' }));
});

test('credential encryption rejects weak master secrets and malformed API keys', async () => {
  await assert.rejects(() => encryptProviderCredential({ ownerId: 'user-1', apiKey: API_KEY, voiceId: VOICE_ID, masterSecret: 'short' }));
  await assert.rejects(() => encryptProviderCredential({ ownerId: 'user-1', apiKey: 'short', voiceId: VOICE_ID, masterSecret: MASTER_KEY }));
  await assert.rejects(() => encryptProviderCredential({ ownerId: 'user-1', apiKey: 'bad key with spaces long enough', voiceId: VOICE_ID, masterSecret: MASTER_KEY }));
});

test('save endpoint requires auth and encryption secret', async () => {
  const unauth = createHarness({ user: null });
  assert.equal((await unauth.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }))).status, 401);
  assert.equal(unauth.records.length, 0);

  const unconfigured = createHarness({ secretValues: {} });
  const response = await unconfigured.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'encryption_not_configured' });
  assert.equal(unconfigured.records.length, 0);
});

test('save endpoint validates method, content type, request shape and key bounds', async () => {
  const h = createHarness();
  assert.equal((await h.save(makeRequest({}, { method: 'GET' }))).status, 405);
  assert.equal((await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }, { contentType: 'text/plain' }))).status, 415);
  assert.equal((await h.save(makeRequest({ apiKey: 'too-short', voiceId: VOICE_ID }))).status, 400);
  assert.equal((await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID, extra: true }))).status, 400);
  assert.equal(h.records.length, 0);
});

test('save endpoint persists only encrypted credential fields and returns no secret', async () => {
  const h = createHarness();
  const response = await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  assert.equal(response.status, 200);
  const responseBody = await response.json();
  assert.deepEqual(responseBody, { saved: true, provider: 'elevenlabs', agentReady: false, previousAgentDeleted: true });
  assert.equal(h.records.length, 1);
  assert.equal(h.records[0].ciphertext.includes(API_KEY), false);
  assert.deepEqual(Object.keys(h.records[0]).sort(), ['agent_id', 'ciphertext', 'id', 'iv', 'owner_id', 'provider', 'version', 'voice_id'].sort());
  assert.equal(JSON.stringify(responseBody).includes(API_KEY), false);
});

test('saving the key twice updates the existing account record instead of duplicating it', async () => {
  const h = createHarness();
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  const firstId = h.records[0].id;
  await h.save(makeRequest({ apiKey: 'elevenlabs-replacement-api-key-987654321', voiceId: VOICE_ID }));
  assert.equal(h.records.length, 1);
  assert.equal(h.records[0].id, firstId);
  assert.equal(await decryptProviderCredential({ record: h.records[0], ownerId: 'user-1', masterSecret: MASTER_KEY }), 'elevenlabs-replacement-api-key-987654321');
});

test('changing a configured voice deletes its previous remote agent before replacing its ID', async () => {
  const h = createHarness();
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  h.records[0].agent_id = 'agent_previous123';
  const response = await h.save(makeRequest({ apiKey: API_KEY, voiceId: 'paula_voice_654321' }));
  assert.equal(response.status, 200);
  assert.deepEqual(h.calls.map((call) => call.init.method), ['DELETE']);
  assert.match(h.calls[0].url, /agent_previous123$/);
  assert.equal(h.records[0].voice_id, 'paula_voice_654321');
  assert.equal(h.records[0].agent_id, null);
});

test('credential rotation completes if remote agent cleanup fails and reports the orphan', async () => {
  const h = createHarness({
    fetchImpl: async () => new Response('provider private error', { status: 401 }),
  });
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  h.records[0].agent_id = 'agent_previous123';
  const replacementKey = 'elevenlabs-replacement-api-key-987654321';
  const response = await h.save(makeRequest({ apiKey: replacementKey, voiceId: 'paula_voice_654321' }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    saved: true,
    provider: 'elevenlabs',
    agentReady: false,
    previousAgentDeleted: false,
  });
  assert.equal(h.records[0].voice_id, 'paula_voice_654321');
  assert.equal(h.records[0].agent_id, null);
  assert.equal(await decryptProviderCredential({ record: h.records[0], ownerId: 'user-1', masterSecret: MASTER_KEY }), replacementKey);
});

test('users cannot read another users encrypted credential through the owner-scoped lookup', async () => {
  const h = createHarness();
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  const otherClient = {
    asServiceRole: h.records ? {
      entities: {
        ProviderCredential: {
          filter: async (query) => ({ items: h.records.filter((r) => r.owner_id === query.owner_id) }),
        },
      },
    } : undefined,
  };
  const result = await loadElevenLabsCredential({ base44: otherClient, ownerId: 'user-2', secrets: h.secrets });
  assert.deepEqual(result, { error: 'key_not_configured' });
});

test('delete endpoint removes only the authenticated users credential', async () => {
  const h = createHarness();
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  const response = await h.remove(makeRequest());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: true, remoteAgentDeleted: false });
  assert.equal(h.records.length, 0);
  assert.deepEqual(await (await h.remove(makeRequest())).json(), { deleted: true, remoteAgentDeleted: false });
});

test('delete endpoint deletes a private remote agent before deleting the encrypted credential', async () => {
  const h = createHarness();
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  h.records[0].agent_id = 'agent_paula123456';
  const response = await h.remove(makeRequest());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: true, remoteAgentDeleted: true });
  assert.equal(h.calls[0].init.method, 'DELETE');
  assert.match(h.calls[0].url, /agent_paula123456$/);
  assert.equal(h.calls[0].init.headers['xi-api-key'], API_KEY);
  assert.equal(h.records.length, 0);
});

test('delete endpoint still removes local credentials if remote agent deletion fails', async () => {
  const h = createHarness({
    fetchImpl: async () => new Response('private provider details', { status: 401 }),
  });
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  h.records[0].agent_id = 'agent_paula123456';
  const response = await h.remove(makeRequest());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: true, remoteAgentDeleted: false });
  assert.equal(h.records.length, 0);
});

test('speech endpoint decrypts the saved key server-side and returns audio only', async () => {
  const h = createHarness();
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  const response = await h.speech(makeRequest({ text: 'Witaj.' }));
  assert.equal(response.status, 200);
  const responseBody = await response.json();
  assert.deepEqual(responseBody, { audioBase64: 'SUQz', mimeType: 'audio/mpeg' });
  assert.equal(h.calls[0].init.headers['xi-api-key'], API_KEY);
  assert.equal(JSON.stringify(responseBody).includes(API_KEY), false);
});

test('speech endpoint refuses to send text to ElevenLabs without explicit user consent', async () => {
  const h = createHarness({ user: { id: 'user-1', paula_settings: { elevenlabs_external_processing_consent: false } } });
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  const response = await h.speech(makeRequest({ text: 'Poufna odpowiedź.' }));
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'elevenlabs_consent_required' });
  assert.equal(h.calls.length, 0);
});

test('speech endpoint refuses to call ElevenLabs when key or voice ID is missing', async () => {
  const noKey = createHarness();
  assert.deepEqual(await (await noKey.speech(makeRequest({ text: 'Witaj.' }))).json(), { error: 'key_not_configured' });
  assert.equal(noKey.calls.length, 0);

  const invalidVoice = createHarness();
  const invalidVoiceResponse = await invalidVoice.save(makeRequest({ apiKey: API_KEY, voiceId: 'bad voice id' }));
  assert.equal(invalidVoiceResponse.status, 400);
  assert.equal(invalidVoice.records.length, 0);
});

test('voice status resolves the per-user key and never returns it', async () => {
  const h = createHarness();
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  const response = await h.status(makeRequest());
  const responseBody = await response.json();
  assert.deepEqual(responseBody, { status: 'connected', voiceName: 'Paula Custom Voice', agentReady: false });
  assert.equal(JSON.stringify(responseBody).includes(API_KEY), false);
});

test('voice status distinguishes an unsaved key and an invalid provider key', async () => {
  const unsaved = createHarness();
  assert.deepEqual(await (await unsaved.status(makeRequest())).json(), { status: 'key_not_configured' });

  const invalid = createHarness({
    fetchImpl: async () => new Response('denied', { status: 401 }),
  });
  await invalid.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  assert.deepEqual(await (await invalid.status(makeRequest())).json(), { status: 'invalid_credentials' });
});

test('speech maps provider errors without leaking upstream response content', async () => {
  const h = createHarness({
    fetchImpl: async () => new Response('private provider details', { status: 401 }),
  });
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  const response = await h.speech(makeRequest({ text: 'Witaj.' }));
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'speech_provider_unavailable' });
});

test('speech handles timeouts and rejects oversized and malformed audio', async () => {
  const timeout = createHarness({
    fetchImpl: async () => { const error = new Error('timeout'); error.name = 'AbortError'; throw error; },
  });
  await timeout.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  assert.equal((await timeout.speech(makeRequest({ text: 'Witaj.' }))).status, 504);

  const wrongContent = createHarness({
    fetchImpl: async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
  });
  await wrongContent.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  assert.equal((await wrongContent.speech(makeRequest({ text: 'Witaj.' }))).status, 502);

  const oversized = createHarness({
    fetchImpl: async () => new Response(new Uint8Array(8 * 1024 * 1024 + 1), { status: 200, headers: { 'content-type': 'audio/mpeg' } }),
  });
  await oversized.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  assert.equal((await oversized.speech(makeRequest({ text: 'Witaj.' }))).status, 502);
});

test('speech validates body length and rejects unknown input keys', async () => {
  const h = createHarness();
  await h.save(makeRequest({ apiKey: API_KEY, voiceId: VOICE_ID }));
  assert.equal((await h.speech(makeRequest({ text: 'x'.repeat(1001) }))).status, 400);
  assert.equal((await h.speech(makeRequest({ text: 'Witaj.', role: 'system' }))).status, 400);
  assert.equal(h.calls.length, 0);
});
