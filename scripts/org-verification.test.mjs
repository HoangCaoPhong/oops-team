import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';

import { POST } from '../api/organization-verification.mjs';
import { accessSnapshot } from './access-fixture.mjs';
import {
  createOrgVerificationHandlers,
  handleOrgVerificationRequest,
  hasPersonalData,
  serveOrgVerification,
} from '../server/org-verification.mjs';

// Test data only: fake organizations and members, a fixed store clock, an
// in-memory store and a hand-written decision source. Nothing is sent.
const ENDPOINT = 'http://localhost/api/organization-verification';
const T0 = Date.UTC(2026, 11, 19, 12, 0, 0);
const sha = (text) => createHash('sha256').update(text).digest('hex');

const submit = (overrides = {}) => ({
  action: 'submit',
  kind: 'club',
  name: 'CLB Lập trình Thử nghiệm',
  website: 'https://clb-thu-nghiem.example',
  ...overrides,
});
const status = { action: 'status' };

const member = (organization, overrides = {}) => ({
  authenticated: true,
  authorized: true,
  originVerified: true,
  organizationVerified: false,
  subject: `member-of-${organization}`,
  organization,
  side: 'organizer',
  expiresAt: Date.now() + 3_600_000,
  sessionId: `session-of-${organization}`,
  ...overrides,
});

function request(payload, init = {}) {
  return new Request(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
    ...init,
  });
}

async function call(handle, payload, init) {
  const response = await handle(request(payload, init));
  return {
    status: response.status,
    json: await response.json(),
    headers: response.headers,
  };
}

// Serializes every update like a transaction and keeps copies only. It reads
// the access snapshot for the session key in the same serialized step as the
// record, so `store.access` stands for the membership source.
function memoryStore(now = () => Date.now()) {
  let queue = Promise.resolve();
  const store = {
    records: new Map(),
    writes: 0,
    now,
    access: () => undefined,
    atomic(scope, update, session) {
      const run = queue.then(() => {
        const current = store.records.has(scope)
          ? structuredClone(store.records.get(scope))
          : null;
        const at = store.now();
        const access = structuredClone(store.access(session, at));
        const { state, value } = update(current, at, access);
        store.records.set(scope, structuredClone(state));
        store.writes += 1;
        return structuredClone(value);
      });
      queue = run.catch(() => {});
      return run;
    },
  };
  return store;
}

// Stands in for the reviewers' tool: an entry is a decision, an Error to
// throw or a function to call.
function decisionSource(entries = {}) {
  const source = {
    calls: [],
    async get(organization, signal) {
      assert.ok(signal instanceof AbortSignal);
      source.calls.push(organization);
      const entry = Object.hasOwn(entries, organization)
        ? entries[organization]
        : null;
      if (entry instanceof Error) throw entry;
      return typeof entry === 'function' ? entry() : entry;
    },
  };
  return source;
}

function setup({ identity = member('org-a'), entries = {}, now } = {}) {
  const state = { identity, seen: [] };
  const store = memoryStore(now);
  // Identities given as functions never reach the store in these tests.
  store.access = (session, at) =>
    typeof state.identity === 'function'
      ? null
      : accessSnapshot(state.identity, session, at, 'canRequestVerification');
  const decisions = decisionSource(entries);
  const handlers = createOrgVerificationHandlers({
    enabled: true,
    async verify(_request, signal, bodySha256, context) {
      assert.ok(signal instanceof AbortSignal);
      state.seen.push({ bodySha256, context });
      return typeof state.identity === 'function'
        ? state.identity()
        : state.identity;
    },
    store,
    decisions,
  });
  return {
    state,
    store,
    decisions,
    handle: handlers.handleOrgVerificationRequest,
    serve: handlers.serveOrgVerification,
  };
}

function nodePair(payload) {
  const req = Object.assign(Readable.from([Buffer.from(payload)]), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  });
  const res = Object.assign(new EventEmitter(), {
    writeHead(code, headers) {
      this.status = code;
      this.headers = headers;
      return this;
    },
    end(data) {
      this.data = JSON.parse(data);
      this.writableEnded = true;
    },
  });
  return { req, res };
}

test('the shipped endpoint stays closed and sends nothing', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('network is not allowed in this test');
  });
  for (const handle of [handleOrgVerificationRequest, POST]) {
    for (const payload of [submit(), status]) {
      const result = await call(handle, payload);
      assert.equal(result.status, 503);
      assert.deepEqual(result.json, { error: 'not_enabled' });
      assert.equal(result.headers.get('cache-control'), 'no-store');
    }
  }
  const { req, res } = nodePair(JSON.stringify(submit()));
  await serveOrgVerification(req, res);
  assert.equal(res.status, 503);
  assert.deepEqual(res.data, { error: 'not_enabled' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('it stays closed unless every dependency is given', async () => {
  const store = memoryStore();
  const decisions = decisionSource();
  let checked = 0;
  const verify = async () => {
    checked += 1;
    return member('org-a');
  };
  const full = { enabled: true, verify, store, decisions };
  for (const options of [
    undefined,
    {},
    { ...full, enabled: false },
    { ...full, enabled: 'true' },
    { ...full, verify: undefined },
    { ...full, store: undefined },
    { ...full, store: {} },
    { ...full, decisions: undefined },
    { ...full, decisions: {} },
  ]) {
    const { handleOrgVerificationRequest: handle } =
      createOrgVerificationHandlers(options);
    for (const payload of [submit(), status])
      assert.equal((await call(handle, payload)).status, 503);
  }
  assert.equal(checked, 0);
  assert.equal(store.writes, 0);
  assert.equal(decisions.calls.length, 0);
});

test('malformed requests are refused before the session check', async () => {
  const { handle, state, store } = setup();
  const get = await handle(new Request(ENDPOINT, { method: 'GET' }));
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  const text = await call(handle, submit(), {
    headers: { 'content-type': 'text/plain' },
  });
  assert.equal(text.status, 415);
  assert.equal((await call(handle, '{not json')).status, 400);
  const huge = await call(handle, submit({ name: 'x'.repeat(9000) }));
  assert.equal(huge.status, 413);
  for (const payload of [
    submit({ organizationVerified: true }),
    submit({ blueCheck: true }),
    submit({ note: 'Xin duyệt nhanh' }),
    submit({ side: 'enterprise' }),
    submit({ decision: 'verified' }),
    { action: 'status', organization: 'org-b' },
    { action: 'approve' },
    [],
    null,
  ]) {
    const result = await call(handle, payload);
    assert.equal(result.status, 400, JSON.stringify(payload));
    assert.deepEqual(result.json, { error: 'invalid_request' });
  }
  assert.equal(state.seen.length, 0);
  assert.equal(store.writes, 0);
});

test('missing, expired or out-of-scope sessions are refused', async () => {
  for (const [identity, expected] of [
    [null, 401],
    [member('org-a', { authenticated: false }), 401],
    [member('org-a', { expiresAt: Date.now() - 1 }), 401],
    [member('org-a', { subject: 'has space' }), 401],
    [member('org-a', { authorized: false }), 403],
    [member('org-a', { originVerified: false }), 403],
    [member('org-a', { side: 'candidate' }), 403],
    [member(''), 403],
  ]) {
    const { handle, store, decisions } = setup({ identity });
    for (const payload of [submit(), status]) {
      const result = await call(handle, payload);
      assert.equal(result.status, expected, JSON.stringify(identity));
    }
    assert.equal(store.writes, 0);
    assert.equal(decisions.calls.length, 0);
  }
});

test('a member of an unverified organization files a request', async () => {
  const { handle, state, store } = setup({ now: () => T0 });
  const body = JSON.stringify(
    submit({ website: 'https://clb-thu-nghiem.example/' }),
  );
  const result = await call(handle, body);
  assert.equal(result.status, 201);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Object.keys(result.json), ['request']);
  const { id, ...rest } = result.json.request;
  assert.match(id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(rest, {
    kind: 'club',
    name: 'CLB Lập trình Thử nghiệm',
    website: 'https://clb-thu-nghiem.example',
    side: 'organizer',
    submittedAt: new Date(T0).toISOString(),
    review: 'human-required',
    evidence: 'not-collected',
    notifications: 'not-sent',
  });
  assert.deepEqual(state.seen, [
    { bodySha256: sha(body), context: { action: 'submit' } },
  ]);
  const stored = store.records.get('org-a');
  assert.equal(stored.request.requester, sha('member-of-org-a'));
  assert.ok(!JSON.stringify(stored).includes('member-of-org-a'));
});

test('kind, name and website are checked; contact and ID numbers are refused', async () => {
  const { handle, state, store } = setup();
  const refused = async (overrides, error) => {
    const result = await call(handle, submit(overrides));
    assert.equal(result.status, 400, JSON.stringify(overrides));
    assert.deepEqual(result.json, { error }, JSON.stringify(overrides));
  };
  for (const kind of ['household', undefined, 'COMPANY'])
    await refused({ kind }, 'invalid_kind');
  for (const name of [
    '',
    '   ',
    '!!!',
    'CLB\u200BThử',
    'CLB\nThử',
    'x'.repeat(121),
    42,
  ])
    await refused({ name }, 'invalid_name');
  for (const website of [
    'http://clb.example',
    'https://clb.example:8443',
    'https://clb.example/thanh-vien',
    'https://clb.example/?ref=1',
    'https://ai:mk@clb.example',
    'https://192.168.1.10',
    'https://localhost',
    'https://[::1]',
    'clb.example',
    null,
  ])
    await refused({ website }, 'invalid_website');
  for (const name of [
    'CLB 0912 345 678',
    'Liên hệ lienhe@clb.example',
    'Mã số 1234567890',
    'CLB ０９１２３４５６７８',
  ])
    await refused({ name }, 'personal_data_not_allowed');
  await refused(
    { website: 'https://lan.0912345678.example' },
    'personal_data_not_allowed',
  );
  assert.equal(state.seen.length, 0);
  assert.equal(store.writes, 0);
  assert.equal(hasPersonalData('+84 912 345 678'), true);
  assert.equal(hasPersonalData('CLB Lập trình 2026'), false);
  const plain = await call(
    handle,
    submit({ name: 'Hackathon Sinh viên 2026', website: undefined }),
  );
  assert.equal(plain.status, 201);
  assert.equal(plain.json.request.website, null);
});

test('one request per organization: a repeat replays, a change conflicts', async () => {
  const { handle, state, store } = setup();
  const first = await call(handle, submit());
  assert.equal(first.status, 201);
  const again = await call(handle, submit());
  assert.equal(again.status, 200);
  assert.deepEqual(again.json, { request: first.json.request, replayed: true });
  const changed = await call(handle, submit({ name: 'CLB Đổi tên' }));
  assert.equal(changed.status, 409);
  assert.deepEqual(changed.json, {
    error: 'request_exists',
    request: { id: first.json.request.id },
  });
  state.identity = member('org-a', { side: 'enterprise' });
  assert.equal((await call(handle, submit())).status, 409);
  assert.equal(store.records.get('org-a').request.id, first.json.request.id);
});

test('two first requests at once store only one', async () => {
  const { handle, store } = setup();
  const results = await Promise.all([
    call(handle, submit()),
    call(handle, submit({ name: 'CLB Thứ hai' })),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.equal(store.records.size, 1);
});

test('status shows not-submitted, pending or the reviewers’ decision', async () => {
  const entries = {};
  const { handle, state, store, decisions } = setup({
    entries,
    now: () => T0,
  });
  assert.deepEqual((await call(handle, status)).json, {
    status: 'not-submitted',
    request: null,
    decision: null,
  });
  assert.equal(decisions.calls.length, 0);
  const filed = (await call(handle, submit())).json.request;
  assert.deepEqual((await call(handle, status)).json, {
    status: 'pending-review',
    request: filed,
    decision: null,
  });
  const before = structuredClone(store.records.get('org-a'));
  const decidedAt = T0 + 60_000;
  for (const outcome of ['verified', 'rejected']) {
    entries['org-a'] = { outcome, decidedAt, requestId: filed.id };
    const result = await call(handle, status);
    assert.deepEqual(result.json, {
      status: outcome,
      request: filed,
      decision: { outcome, decidedAt: new Date(decidedAt).toISOString() },
    });
    assert.doesNotMatch(
      JSON.stringify(result.json),
      /badge|blueCheck|organizationVerified|requester/i,
    );
  }
  entries['org-a'] = {
    outcome: 'verified',
    decidedAt,
    requestId: randomUUID(),
  };
  assert.equal((await call(handle, status)).json.status, 'pending-review');
  assert.deepEqual(store.records.get('org-a'), before);
  assert.deepEqual(state.seen.at(-1).context, { action: 'status' });
});

test('organizations never see each other’s request or decision', async () => {
  const entries = {};
  const { handle, state } = setup({ entries });
  const a = (await call(handle, submit())).json.request;
  entries['org-a'] = {
    outcome: 'verified',
    decidedAt: Date.now() + 1000,
    requestId: a.id,
  };
  state.identity = member('org-b', { side: 'enterprise' });
  assert.equal((await call(handle, status)).json.status, 'not-submitted');
  const b = await call(
    handle,
    submit({ kind: 'company', name: 'Công ty Thử nghiệm' }),
  );
  assert.equal(b.status, 201);
  assert.notEqual(b.json.request.id, a.id);
  // A faulty source that answers org-a's decision for org-b changes nothing.
  entries['org-b'] = entries['org-a'];
  assert.equal((await call(handle, status)).json.status, 'pending-review');
});

test('store, session and decision failures answer 503 without detail', async () => {
  const unavailable = async (handle, payload) => {
    const result = await call(handle, payload);
    assert.equal(result.status, 503, JSON.stringify(payload));
    assert.deepEqual(result.json, { error: 'unavailable' });
  };
  {
    const { handle } = setup({
      identity: () => {
        throw new Error('session store down');
      },
    });
    await unavailable(handle, submit());
  }
  {
    const { handle, store } = setup();
    store.atomic = async () => {
      throw new Error('database down');
    };
    await unavailable(handle, submit());
    await unavailable(handle, status);
  }
  {
    const { handle, store } = setup();
    store.records.set('org-a', { version: 1, request: { id: 'not-a-record' } });
    await unavailable(handle, submit());
    await unavailable(handle, status);
  }
  {
    const { handle, store } = setup();
    const atomic = store.atomic;
    store.atomic = async (...args) => {
      await atomic(...args);
      return { kind: 'created', request: null };
    };
    await unavailable(handle, submit());
  }
  for (const now of [() => -1, () => 1.5, () => Number.NaN]) {
    const { handle, store } = setup({ now });
    await unavailable(handle, submit());
    assert.equal(store.records.size, 0);
  }
  const entries = {};
  const { handle } = setup({ entries, now: () => T0 });
  const filed = (await call(handle, submit())).json.request;
  for (const entry of [
    { outcome: 'approved', decidedAt: T0, requestId: filed.id },
    { outcome: 'verified', decidedAt: T0, requestId: filed.id, by: 'admin' },
    { outcome: 'verified', decidedAt: T0 - 1, requestId: filed.id },
    { outcome: 'verified', decidedAt: '2026-12-19', requestId: filed.id },
    'verified',
    new Error('review tool down'),
  ]) {
    entries['org-a'] = entry;
    await unavailable(handle, status);
  }
});

test('a request cancelled during the session check ends with 408', async () => {
  const controller = new AbortController();
  const { handle, store } = setup({
    identity: () => {
      controller.abort();
      return new Promise(() => {});
    },
  });
  const result = await call(handle, submit(), { signal: controller.signal });
  assert.equal(result.status, 408);
  assert.deepEqual(result.json, { error: 'interrupted' });
  assert.equal(store.writes, 0);
});

test('the Node handler answers like the web handler', async () => {
  const { serve } = setup();
  const created = nodePair(JSON.stringify(submit()));
  await serve(created.req, created.res);
  assert.equal(created.res.status, 201);
  assert.equal(created.res.headers['cache-control'], 'no-store');
  assert.equal(created.res.headers['content-type'], 'application/json');
  assert.equal(created.res.data.request.notifications, 'not-sent');
  const pending = nodePair(JSON.stringify(status));
  await serve(pending.req, pending.res);
  assert.equal(pending.res.data.status, 'pending-review');
  const get = nodePair('');
  get.req.method = 'GET';
  await serve(get.req, get.res);
  assert.equal(get.res.status, 405);
  assert.equal(get.res.headers.allow, 'POST');
});

test('access is checked again inside the store transaction', async () => {
  // Asking works before approval: the flag, not verification, decides.
  {
    const { handle, store } = setup();
    assert.equal((await call(handle, submit())).status, 201);
    assert.equal(store.records.size, 1);
  }
  // Revoked between the session check and the write: nothing is recorded.
  const revocations = [
    [{ membership: { canRequestVerification: false } }, 403],
    [{ membership: { active: false } }, 403],
    // The organization's side changed: the identity's side no longer holds.
    [{ organization: { side: 'enterprise' } }, 403],
    [{ session: { organizationId: 'org-b' } }, 403],
    [{ session: { active: false } }, 401],
    [{ session: { expiresAt: 0 } }, 401],
  ];
  for (const [changes, expected] of revocations) {
    for (const payload of [submit(), status]) {
      const { handle, store, state } = setup();
      store.access = (session, at) =>
        accessSnapshot(
          state.identity,
          session,
          at,
          'canRequestVerification',
          changes,
        );
      const result = await call(handle, payload);
      assert.equal(result.status, expected, JSON.stringify(changes));
      assert.equal(store.records.size, 0);
      assert.equal(state.seen.length, 1);
    }
  }
  // An older store that reads no access snapshot, or a session layer that
  // gives no session reference, keeps the API closed.
  const legacy = setup();
  legacy.store.access = () => undefined;
  assert.equal((await call(legacy.handle, submit())).status, 503);
  assert.equal(legacy.store.records.size, 0);
  const bare = setup({ identity: member('org-a', { sessionId: null }) });
  assert.equal((await call(bare.handle, submit())).status, 503);
  assert.equal(bare.store.writes, 0);
});
