import test from 'node:test';
import assert from 'node:assert/strict';
import { createPaulaSpeechHandler, createPaulaVoiceStatusHandler } from '../base44/shared/elevenLabs.js';

function request(body = {}, method = 'POST') {
  return new Request('https://paula.example.test/functions/speech', {
    method,
    headers: { 'content-type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
}
function harness({ user = { id: 'user-1' }, secrets = { ELEVENLABS_API_KEY: 'test_api_key_123456789012345', ELEVENLABS_VOICE_ID: 'voice_id_123456' }, fetchImpl } = {}) {
  const calls = [];
  const fetcher = fetchImpl || (async (url, init) => {
    calls.push({ url, init });
    return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
  });
  const deps = { createClientFromRequest: () => ({ auth: { me: async () => user } }), secrets, fetchImpl: fetcher };
  return { calls, speech: createPaulaSpeechHandler(deps), status: createPaulaVoiceStatusHandler(deps) };
}

test('speech requires authentication before calling provider', async () => {
  const h = harness({ user: null });
  const r = await h.speech(request({ text: 'Cześć' }));
  assert.equal(r.status, 401);
  assert.equal(h.calls.length, 0);
});

test('speech refuses missing key and voice ID without contacting provider', async () => {
  for (const secrets of [{}, { ELEVENLABS_API_KEY: 'valid_api_key_123456789012', ELEVENLABS_VOICE_ID: '' }]) {
    const h = harness({ secrets });
    const r = await h.speech(request({ text: 'Cześć' }));
    assert.equal(r.status, 503);
    assert.equal(h.calls.length, 0);
  }
});

test('speech validates method, content, length and unknown fields', async () => {
  const h = harness();
  assert.equal((await h.speech(request({}, 'GET'))).status, 405);
  assert.equal((await h.speech(request({ text: '' }))).status, 400);
  assert.equal((await h.speech(request({ text: 'a'.repeat(1001) }))).status, 400);
  assert.equal((await h.speech(request({ text: 'Cześć', voice: 'arbitrary' }))).status, 400);
  assert.equal(h.calls.length, 0);
});

test('speech sends key only in server-side header and returns audio base64', async () => {
  const h = harness();
  const r = await h.speech(request({ text: 'Cześć Paula' }));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { audioBase64: 'AQID', mimeType: 'audio/mpeg' });
  assert.equal(h.calls[0].init.headers['xi-api-key'], 'test_api_key_123456789012345');
  assert.match(h.calls[0].url, /voice_id_123456/);
  assert.equal(h.calls[0].init.redirect, 'manual');
});

test('speech maps provider failures without leaking upstream response', async () => {
  const h = harness({ fetchImpl: async () => new Response('private provider response', { status: 401 }) });
  const r = await h.speech(request({ text: 'Cześć' }));
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { error: 'speech_provider_unavailable' });
});

test('speech rejects unexpected content types and oversized audio', async () => {
  const wrongType = harness({ fetchImpl: async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }) });
  assert.equal((await wrongType.speech(request({ text: 'Cześć' }))).status, 502);
  const large = harness({ fetchImpl: async () => new Response(new Uint8Array(8 * 1024 * 1024 + 1), { status: 200, headers: { 'content-type': 'audio/mpeg' } }) });
  assert.equal((await large.speech(request({ text: 'Cześć' }))).status, 502);
});

test('status checks voice using server-side credentials and returns no secret', async () => {
  const h = harness({ fetchImpl: async (url) => new Response(JSON.stringify({ voice_id: 'voice_id_123456', name: 'Paula Custom' }), { status: 200, headers: { 'content-type': 'application/json' } }) });
  const r = await h.status(request());
  assert.deepEqual(await r.json(), { status: 'connected', voiceName: 'Paula Custom' });
});

test('status distinguishes invalid credentials and missing voice', async () => {
  const unauthorized = harness({ fetchImpl: async () => new Response('', { status: 401 }) });
  assert.deepEqual(await (await unauthorized.status(request())).json(), { status: 'invalid_credentials' });
  const missing = harness({ fetchImpl: async () => new Response('', { status: 404 }) });
  assert.deepEqual(await (await missing.status(request())).json(), { status: 'voice_not_found' });
});

test('status is authenticated and safely handles provider timeout', async () => {
  const unauth = harness({ user: null });
  assert.equal((await unauth.status(request())).status, 401);
  const timeout = harness({ fetchImpl: async () => { const e = new Error('timeout'); e.name = 'AbortError'; throw e; } });
  assert.deepEqual(await (await timeout.status(request())).json(), { status: 'timeout' });
});
