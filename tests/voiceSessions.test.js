import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createVoiceSessionHandler,
  createEndVoiceSessionHandler,
} from '../base44/shared/voiceSessions.js';

const SDP_OFFER = [
  'v=0',
  'o=- 123 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'm=audio 9 UDP/TLS/RTP/SAVPF 111',
  'a=mid:0',
].join('\r\n') + '\r\n';
const SDP_ANSWER = SDP_OFFER.replace('123 2', '456 2');
const PROFILE = 'voice-profile-test';

function makeRequest(body, { method = 'POST', contentType = 'application/json', headers = {} } = {}) {
  return new Request('https://paula.example.test/functions/voice', {
    method,
    headers: { ...(contentType ? { 'content-type': contentType } : {}), ...headers },
    body: method === 'GET' || method === 'HEAD' ? undefined : body === undefined ? undefined : JSON.stringify(body),
  });
}

function makeHarness(options = {}) {
  const calls = { conversationFilters: [], messageFilters: [], creates: [], ends: [], persisted: [], deletes: [], sessionFilters: [] };
  const user = Object.hasOwn(options, 'user') ? options.user : { id: 'user-1' };
  const conversationItems = options.conversations ?? [{ id: 'conversation-1' }];
  const messageItems = options.messages ?? [
    { role: 'assistant', content: 'Odpowiedź.' },
    { role: 'user', content: 'Poprzednie pytanie.' },
  ];
  const base44 = {
    auth: { me: async () => {
      if (options.authError) throw options.authError;
      return user;
    } },
    entities: {
      Conversation: { filter: async (...args) => {
        calls.conversationFilters.push(args);
        if (options.conversationError) throw options.conversationError;
        return { items: conversationItems };
      } },
      ChatMessage: { filter: async (...args) => {
        calls.messageFilters.push(args);
        if (options.messageError) throw options.messageError;
        return { items: messageItems };
      } },
    },
    asServiceRole: {
      liveSessions: {
        create: async (args) => {
          calls.creates.push(args);
          if (options.createError) throw options.createError;
          return options.session ?? { sessionId: 'live-1', sdp: SDP_ANSWER, expiresAt: '2026-12-28T15:00:00Z' };
        },
        end: async (id) => {
          calls.ends.push(id);
          if (options.endError) throw options.endError;
        },
      },
      entities: {
        VoiceSession: {
          create: async (record) => {
            calls.persisted.push(record);
            if (options.persistError) throw options.persistError;
          },
          filter: async (...args) => {
            calls.sessionFilters.push(args);
            if (options.lookupError) throw options.lookupError;
            return { items: options.sessionRecords ?? [{ id: 'record-1', owner_id: 'user-1', session_id: 'live-1' }] };
          },
          delete: async (id) => {
            calls.deletes.push(id);
            if (options.deleteError) throw options.deleteError;
          },
        },
      },
    },
  };
  const createHandler = createVoiceSessionHandler({
    createClientFromRequest: () => base44,
    profileId: PROFILE,
    voiceInstructions: 'Paula voice instructions.',
    agentInstructions: 'Paula agent instructions.',
  });
  const endHandler = createEndVoiceSessionHandler({ createClientFromRequest: () => base44 });
  return { calls, createHandler, endHandler };
}

const createBody = { sdp: SDP_OFFER, conversationId: 'conversation-1' };
async function jsonOf(response) { return response.json(); }

test('creates a voice session only after user auth and conversation ownership checks', async () => {
  const h = makeHarness();
  const response = await h.createHandler(makeRequest(createBody));
  assert.equal(response.status, 200);
  assert.deepEqual(await jsonOf(response), {
    sessionId: 'live-1', sdp: SDP_ANSWER, expiresAt: '2026-12-28T15:00:00Z',
  });
  assert.deepEqual(h.calls.conversationFilters[0][0], { id: 'conversation-1', created_by_id: 'user-1' });
  assert.deepEqual(h.calls.messageFilters[0][0], { conversation_id: 'conversation-1', created_by_id: 'user-1' });
  assert.deepEqual(h.calls.persisted, [{ owner_id: 'user-1', session_id: 'live-1' }]);
  assert.deepEqual(h.calls.creates[0].initialMessages, [
    { role: 'user', text: 'Poprzednie pytanie.' },
    { role: 'assistant', text: 'Odpowiedź.' },
  ]);
  assert.equal(h.calls.creates[0].mcpProfileId, PROFILE);
});

test('rejects unauthenticated requests before reading conversations or creating sessions', async () => {
  const h = makeHarness({ user: null });
  const response = await h.createHandler(makeRequest(createBody));
  assert.equal(response.status, 401);
  assert.deepEqual(await jsonOf(response), { error: 'authentication_required' });
  assert.equal(h.calls.conversationFilters.length, 0);
  assert.equal(h.calls.creates.length, 0);
});

test('fails closed when the authentication provider is unavailable', async () => {
  const h = makeHarness({ authError: new Error('private auth details') });
  const response = await h.createHandler(makeRequest(createBody));
  assert.equal(response.status, 503);
  assert.deepEqual(await jsonOf(response), { error: 'authentication_unavailable' });
});

test('rejects methods other than POST', async () => {
  const h = makeHarness();
  const response = await h.createHandler(makeRequest(undefined, { method: 'GET' }));
  assert.equal(response.status, 405);
  assert.deepEqual(await jsonOf(response), { error: 'method_not_allowed' });
});

test('rejects invalid content types and malformed JSON', async () => {
  const h = makeHarness();
  const wrongType = await h.createHandler(makeRequest(createBody, { contentType: 'text/plain' }));
  assert.equal(wrongType.status, 415);
  const malformed = new Request('https://paula.example.test/functions/voice', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad json',
  });
  const badJson = await h.createHandler(malformed);
  assert.equal(badJson.status, 400);
  assert.equal(h.calls.creates.length, 0);
});

test('rejects unknown properties and malformed SDP', async () => {
  const h = makeHarness();
  const extra = await h.createHandler(makeRequest({ ...createBody, provider: 'attacker-model' }));
  assert.equal(extra.status, 400);
  const badSdp = await h.createHandler(makeRequest({ sdp: 'not sdp' }));
  assert.equal(badSdp.status, 400);
  assert.deepEqual(await jsonOf(badSdp), { error: 'invalid_sdp' });
  assert.equal(h.calls.creates.length, 0);
});

test('enforces bounded request size', async () => {
  const h = makeHarness();
  const response = await h.createHandler(makeRequest(createBody, { headers: { 'content-length': String(128 * 1024 + 1) } }));
  assert.equal(response.status, 413);
  assert.deepEqual(await jsonOf(response), { error: 'request_too_large' });
  assert.equal(h.calls.creates.length, 0);
});

test('rejects a conversation that does not belong to the authenticated user', async () => {
  const h = makeHarness({ conversations: [] });
  const response = await h.createHandler(makeRequest(createBody));
  assert.equal(response.status, 404);
  assert.deepEqual(await jsonOf(response), { error: 'conversation_not_found' });
  assert.equal(h.calls.creates.length, 0);
});

test('conversation lookup failures fail closed', async () => {
  const h = makeHarness({ conversationError: new Error('database details') });
  const response = await h.createHandler(makeRequest(createBody));
  assert.equal(response.status, 503);
  assert.deepEqual(await jsonOf(response), { error: 'conversation_unavailable' });
  assert.equal(h.calls.creates.length, 0);
});

test('provider errors are mapped to a safe response without leaking provider details', async () => {
  const h = makeHarness({ createError: Object.assign(new Error('secret upstream response'), { status: 429 }) });
  const response = await h.createHandler(makeRequest(createBody));
  assert.equal(response.status, 429);
  assert.deepEqual(await jsonOf(response), { error: 'voice_provider_unavailable' });
});

test('invalid provider response is rejected and any returned remote session is ended', async () => {
  const h = makeHarness({ session: { sessionId: 'remote-1', sdp: 'invalid answer' } });
  const response = await h.createHandler(makeRequest(createBody));
  assert.equal(response.status, 502);
  assert.deepEqual(await jsonOf(response), { error: 'invalid_voice_provider_response' });
  assert.deepEqual(h.calls.ends, ['remote-1']);
  assert.equal(h.calls.persisted.length, 0);
});

test('persistence failure triggers remote session cleanup', async () => {
  const h = makeHarness({ persistError: new Error('database failure') });
  const response = await h.createHandler(makeRequest(createBody));
  assert.equal(response.status, 503);
  assert.deepEqual(await jsonOf(response), { error: 'voice_session_persistence_failed' });
  assert.deepEqual(h.calls.ends, ['live-1']);
});

test('creates a session without conversation history when conversationId is omitted', async () => {
  const h = makeHarness();
  const response = await h.createHandler(makeRequest({ sdp: SDP_OFFER }));
  assert.equal(response.status, 200);
  assert.equal(h.calls.conversationFilters.length, 0);
  assert.equal(Object.hasOwn(h.calls.creates[0], 'initialMessages'), false);
});

test('end endpoint is idempotent when the session record is already absent', async () => {
  const h = makeHarness({ sessionRecords: [] });
  const response = await h.endHandler(makeRequest({ sessionId: 'live-1' }));
  assert.equal(response.status, 200);
  assert.deepEqual(await jsonOf(response), { ended: true });
  assert.equal(h.calls.ends.length, 0);
  assert.equal(h.calls.deletes.length, 0);
});

test('end endpoint scopes lookup to the authenticated owner and deletes after remote end', async () => {
  const h = makeHarness();
  const response = await h.endHandler(makeRequest({ sessionId: 'live-1' }));
  assert.equal(response.status, 200);
  assert.deepEqual(await jsonOf(response), { ended: true });
  assert.deepEqual(h.calls.sessionFilters[0][0], { owner_id: 'user-1', session_id: 'live-1' });
  assert.deepEqual(h.calls.ends, ['live-1']);
  assert.deepEqual(h.calls.deletes, ['record-1']);
});

test('end endpoint does not stop or delete a session when owner lookup fails', async () => {
  const h = makeHarness({ lookupError: new Error('private storage detail') });
  const response = await h.endHandler(makeRequest({ sessionId: 'live-1' }));
  assert.equal(response.status, 503);
  assert.deepEqual(await jsonOf(response), { error: 'voice_session_lookup_unavailable' });
  assert.equal(h.calls.ends.length, 0);
});

test('end endpoint retains cleanup record when remote end or deletion fails', async () => {
  const remoteFailure = makeHarness({ endError: new Error('provider private error') });
  const first = await remoteFailure.endHandler(makeRequest({ sessionId: 'live-1' }));
  assert.equal(first.status, 503);
  assert.equal(remoteFailure.calls.deletes.length, 0);

  const deleteFailure = makeHarness({ deleteError: new Error('database private error') });
  const second = await deleteFailure.endHandler(makeRequest({ sessionId: 'live-1' }));
  assert.equal(second.status, 503);
  assert.deepEqual(deleteFailure.calls.ends, ['live-1']);
  assert.deepEqual(deleteFailure.calls.deletes, ['record-1']);
});

test('end endpoint validates method and session identifier', async () => {
  const h = makeHarness();
  const wrongMethod = await h.endHandler(makeRequest(undefined, { method: 'GET' }));
  assert.equal(wrongMethod.status, 405);
  const badInput = await h.endHandler(makeRequest({ sessionId: '  ' }));
  assert.equal(badInput.status, 400);
  assert.equal(h.calls.ends.length, 0);
});

test('factories reject missing dependencies and instructions', () => {
  assert.throws(() => createVoiceSessionHandler({}), /createClientFromRequest/);
  assert.throws(() => createVoiceSessionHandler({
    createClientFromRequest: () => ({}), profileId: PROFILE,
    voiceInstructions: '', agentInstructions: 'instructions',
  }), /voiceInstructions/);
  assert.throws(() => createEndVoiceSessionHandler({}), /createClientFromRequest/);
});
