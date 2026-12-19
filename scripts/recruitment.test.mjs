import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { POST } from '../api/recruitment-invitations.mjs';
import {
  createRecruitmentHandlers,
  hasContactDetails,
  serveRecruitment,
} from '../server/recruitment.mjs';

// Fictional profiles only. "lan.data" opted in, "binh.dev" did not, and
// "linh.data" is a demo profile, which must never count as a real one.
const profiles = {
  'lan.data': { handle: 'lan.data', openToRecruiters: true },
  'hoa.design': { handle: 'hoa.design', openToRecruiters: true },
  'khang.backend': { handle: 'khang.backend', openToRecruiters: true },
  'binh.dev': { handle: 'binh.dev', openToRecruiters: false },
  'linh.data': { handle: 'linh.data', openToRecruiters: true, demo: true },
};
const member = (organization = 'org-a', extra = {}) => ({
  authenticated: true,
  authorized: true,
  originVerified: true,
  organizationVerified: true,
  subject: `member-of-${organization}`,
  organization,
  expiresAt: Date.now() + 3_600_000,
  sessionId: `session-of-${organization}`,
  ...extra,
});
// What the membership source holds for a session, read inside the store
// transaction (server/b2b-auth.d.mts). Fictional IDs only.
const snapshot = ({ sessionId, subjectId }, now, changes = {}) => {
  const organizationId = sessionId.replace(/^session-of-/, '');
  return {
    session: {
      sessionId,
      subjectId,
      organizationId,
      active: true,
      expiresAt: now + 3_600_000,
      ...changes.session,
    },
    organization: {
      id: organizationId,
      side: 'enterprise',
      verified: true,
      ...changes.organization,
    },
    membership: {
      organizationId,
      subjectId,
      active: true,
      canCoordinate: false,
      canInviteCandidates: true,
      ...changes.membership,
    },
    partners: [],
  };
};
const create = (candidate = 'lan.data', extra = {}) => ({
  action: 'create',
  candidate,
  position: 'Phân tích dữ liệu',
  message:
    'Chào bạn, Orbit Labs (dữ liệu giả) đang tuyển vị trí Phân tích dữ liệu. Bạn có muốn trao đổi thêm không?',
  ...extra,
});
const request = (body, headers = {}) =>
  new Request('https://origin.invalid/api/recruitment-invitations', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': '192.0.2.1',
      'x-user': 'admin',
      ...headers,
    },
  });

// A serializing in-memory store with its own clock, as the contract requires.
// It reads the access snapshot for the session key in the same serialized
// step as the record, so `store.access` stands for the membership source.
function memoryStore() {
  const records = new Map();
  let queue = Promise.resolve();
  const store = {
    now: Date.now(),
    calls: 0,
    keys: [],
    records,
    access: (key, now) => snapshot(key, now),
    atomic(scope, update, key) {
      store.calls++;
      store.keys.push(key);
      const run = queue.then(async () => {
        await new Promise((resolve) => setImmediate(resolve));
        const current = records.has(scope)
          ? structuredClone(records.get(scope))
          : null;
        const access = structuredClone(store.access(key, store.now));
        const { state, value } = update(current, store.now, access);
        records.set(scope, structuredClone(state));
        return structuredClone(value);
      });
      queue = run.catch(() => {});
      return run;
    },
  };
  return store;
}

function setup({
  identity = member(),
  limit = { max: 5, windowMs: 60_000 },
} = {}) {
  const store = memoryStore();
  const seen = { verify: [], lookups: [] };
  const state = { identity };
  const { handleRecruitmentRequest, serveRecruitment } =
    createRecruitmentHandlers({
      enabled: true,
      verify: (req, signal, bodySha256, context) => {
        seen.verify.push({ bodySha256, context });
        return state.identity;
      },
      candidates: {
        get: async (handle) => {
          seen.lookups.push(handle);
          return profiles[handle] ?? null;
        },
      },
      store,
      limit,
    });
  const send = async (body, headers) => {
    const response = await handleRecruitmentRequest(request(body, headers));
    return {
      status: response.status,
      headers: response.headers,
      json: await response.json(),
    };
  };
  return { store, seen, state, send, serveRecruitment };
}

function nodePair(payload) {
  const req = Object.assign(Readable.from([Buffer.from(payload)]), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  });
  const res = Object.assign(new EventEmitter(), {
    writeHead(status, headers) {
      this.status = status;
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

test('the shipped endpoint stays closed and reads nothing', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('no network');
  });
  for (const body of [create(), { action: 'list' }]) {
    const response = await POST(request(body));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'not_enabled' });
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  const { req, res } = nodePair(JSON.stringify(create()));
  await serveRecruitment(req, res);
  assert.equal(res.status, 503);
  assert.deepEqual(res.data, { error: 'not_enabled' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('any missing dependency or limit keeps the handlers closed', async () => {
  const store = memoryStore();
  const full = {
    enabled: true,
    verify: () => member(),
    candidates: { get: () => profiles['lan.data'] },
    store,
    limit: { max: 5, windowMs: 60_000 },
  };
  const variants = [
    { ...full, enabled: 'true' },
    { ...full, verify: undefined },
    { ...full, candidates: {} },
    { ...full, store: {} },
    { ...full, limit: undefined },
    { ...full, limit: { max: 0, windowMs: 60_000 } },
    { ...full, limit: { max: 5 } },
  ];
  for (const options of variants) {
    const { handleRecruitmentRequest } = createRecruitmentHandlers(options);
    const response = await handleRecruitmentRequest(request(create()));
    assert.equal(response.status, 503);
  }
  assert.equal(store.calls, 0);
});

test('only well-formed JSON requests with known fields are read', async () => {
  const { send, seen } = setup();
  assert.equal(
    (await send(create(), { 'content-type': 'text/plain' })).status,
    415,
  );
  assert.equal((await send('{"action":')).status, 400);
  const smuggled = await send(create('lan.data', { organization: 'org-b' }));
  assert.deepEqual(smuggled, {
    status: 400,
    headers: smuggled.headers,
    json: { error: 'invalid_request' },
  });
  assert.equal((await send(create('Lan Data'))).status, 400);
  assert.equal((await send('x'.repeat(9000))).status, 413);
  assert.equal(seen.verify.length, 0);
});

test('incomplete, expired or unverified identities are refused', async () => {
  const cases = [
    [null, 401],
    [member('org-a', { authenticated: false }), 401],
    [member('org-a', { expiresAt: Date.now() - 1 }), 401],
    [member('org-a', { authorized: false }), 403],
    [member('org-a', { originVerified: false }), 403],
    [member('org-a', { organizationVerified: false }), 403],
    [member('org-a', { organization: '' }), 403],
  ];
  for (const [identity, status] of cases) {
    const { send, store, seen } = setup({ identity });
    assert.equal((await send(create())).status, status);
    assert.equal((await send({ action: 'list' })).status, status);
    assert.equal(seen.lookups.length, 0);
    assert.equal(store.calls, 0);
  }
});

test('the session layer sees the body digest and the action', async () => {
  const { send, seen } = setup();
  const body = JSON.stringify(create());
  await send(body);
  assert.deepEqual(seen.verify, [
    {
      bodySha256: createHash('sha256').update(body).digest('hex'),
      context: { action: 'create' },
    },
  ]);
});

test('unknown, demo and not-opted-in candidates look the same', async () => {
  const { send, store } = setup();
  for (const handle of ['nobody.here', 'binh.dev', 'linh.data']) {
    const response = await send(create(handle));
    assert.equal(response.status, 404);
    assert.deepEqual(response.json, { error: 'candidate_unavailable' });
  }
  assert.equal(store.calls, 0);
});

test('contact details stay out, ordinary numbers do not trip the check', () => {
  for (const text of [
    'Gửi CV về hr@orbit.example nhé',
    'Gọi 0912 345 678 để trao đổi',
    'Số 091.234.5678',
    'Hotline (0912) 345 678',
    'Liên hệ +84 912 345 678',
    'Zalo ０９１２３４５６７８',
    'Email hr＠orbit.example',
  ])
    assert.equal(hasContactDetails(text), true, text);
  for (const text of [
    'Lương 15.000.000 - 20.000.000 đồng/tháng',
    'Bắt đầu 01.01.2027, làm 09h-18h',
    'Hạn ứng tuyển 19/12/2026, nhận 2 vị trí',
    'Theo dõi @orbit trên Hustly',
  ])
    assert.equal(hasContactDetails(text), false, text);
});

test('text rules are checked on the server', async () => {
  const { send, store } = setup();
  const rejects = [
    [{ message: 'Liên hệ 0912345678' }, 'contact_details_not_allowed'],
    [{ position: 'Data hr@orbit.example' }, 'contact_details_not_allowed'],
    [{ message: '   ' }, 'invalid_message'],
    [{ message: 'a'.repeat(501) }, 'invalid_message'],
    [{ message: 'Chào\u202Ebạn' }, 'invalid_message'],
    [{ position: 'Dòng một\nDòng hai' }, 'invalid_position'],
  ];
  for (const [extra, error] of rejects) {
    const response = await send(create('lan.data', extra));
    assert.equal(response.status, 400);
    assert.deepEqual(response.json, { error });
  }
  assert.equal(store.calls, 0);
  const longest = await send(create('lan.data', { message: 'ệ'.repeat(500) }));
  assert.equal(longest.status, 201);
});

test('an invitation is recorded, never sent, and replays safely', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('no network');
  });
  const { send, store } = setup();
  const first = await send(create());
  assert.equal(first.status, 201);
  const { invitation } = first.json;
  assert.match(invitation.id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(
    { ...invitation, id: undefined },
    {
      id: undefined,
      candidate: 'lan.data',
      position: 'Phân tích dữ liệu',
      message: create().message,
      createdAt: new Date(store.now).toISOString(),
      status: 'recorded',
      delivery: 'not-sent',
    },
  );
  const stored = store.records.get('org-a').invitations[0];
  assert.equal(
    stored.sender,
    createHash('sha256').update('member-of-org-a').digest('hex'),
  );

  const again = await send(create());
  assert.equal(again.status, 200);
  assert.equal(again.json.replayed, true);
  assert.equal(again.json.invitation.id, invitation.id);

  const changed = await send(
    create('lan.data', { message: 'Một lời mời khác' }),
  );
  assert.equal(changed.status, 409);
  assert.deepEqual(changed.json, {
    error: 'already_invited',
    invitation: { id: invitation.id },
  });
  assert.equal(store.records.get('org-a').invitations.length, 1);
  assert.equal(fetch.mock.callCount(), 0);
});

test('a double submit creates one record', async () => {
  const { send, store } = setup();
  const statuses = (await Promise.all([send(create()), send(create())])).map(
    (r) => r.status,
  );
  assert.deepEqual(statuses.sort(), [200, 201]);
  assert.equal(store.records.get('org-a').invitations.length, 1);
});

test('the configured limit holds per organization and window', async () => {
  const { send, store } = setup({ limit: { max: 2, windowMs: 60_000 } });
  assert.equal((await send(create('lan.data'))).status, 201);
  store.now += 10_000;
  assert.equal((await send(create('hoa.design'))).status, 201);
  const limited = await send(create('khang.backend'));
  assert.equal(limited.status, 429);
  assert.deepEqual(limited.json, { error: 'rate_limited' });
  assert.equal(limited.headers.get('retry-after'), '50');
  store.now += 50_000;
  assert.equal((await send(create('khang.backend'))).status, 201);
});

test('each organization lists only its own invitations', async () => {
  const { send, state } = setup();
  await send(create('lan.data'));
  await send(create('hoa.design'));
  const own = await send({ action: 'list' });
  assert.equal(own.status, 200);
  assert.equal(own.json.total, 2);
  assert.deepEqual(
    own.json.invitations.map((item) => item.candidate),
    ['hoa.design', 'lan.data'],
  );
  state.identity = member('org-b');
  const other = await send({ action: 'list' });
  assert.deepEqual(other.json, { invitations: [], total: 0 });
  // Another organization keeps its own record for the same candidate.
  assert.equal((await send(create('lan.data'))).status, 201);
});

test('store failures and unreadable records fail closed', async () => {
  const broken = setup();
  broken.store.atomic = async () => {
    throw new Error('database down');
  };
  const down = await broken.send(create());
  assert.deepEqual(down.json, { error: 'unavailable' });
  assert.equal(down.status, 503);

  const corrupt = setup();
  corrupt.store.records.set('org-a', { version: 2, invitations: [] });
  assert.equal((await corrupt.send({ action: 'list' })).status, 503);

  const backwards = setup();
  await backwards.send(create('lan.data'));
  backwards.store.now -= 1;
  assert.equal((await backwards.send(create('hoa.design'))).status, 503);

  const unconfirmed = setup();
  unconfirmed.store.atomic = async (scope, update, key) => {
    update(null, unconfirmed.store.now, snapshot(key, unconfirmed.store.now));
    return { kind: 'list', invitations: [], total: 0 };
  };
  assert.equal((await unconfirmed.send(create())).status, 503);
});

test('access is checked again inside the store transaction', async () => {
  // Revoked between the session check and the write: nothing is recorded.
  const revocations = [
    [{ membership: { canInviteCandidates: false } }, 403],
    [{ membership: { active: false } }, 403],
    [{ organization: { verified: false } }, 403],
    [{ organization: { side: 'organizer' } }, 403],
    [{ session: { organizationId: 'org-b' } }, 403],
    // A session moved to another organization, consistent in every record.
    [
      {
        session: { organizationId: 'org-b' },
        organization: { id: 'org-b' },
        membership: { organizationId: 'org-b' },
      },
      403,
    ],
    [{ session: { active: false } }, 401],
    [{ session: { expiresAt: 0 } }, 401],
  ];
  for (const [changes, status] of revocations) {
    for (const body of [create(), { action: 'list' }]) {
      const { send, store, seen } = setup();
      store.access = (key, now) => snapshot(key, now, changes);
      const response = await send(body);
      assert.equal(response.status, status, JSON.stringify(changes));
      assert.equal(seen.verify.length, 1);
      assert.equal(store.records.size, 0);
    }
  }

  const unknown = setup();
  unknown.store.access = () => null;
  assert.equal((await unknown.send(create())).status, 401);
  assert.equal(unknown.store.records.size, 0);

  // The store passes only the session reference, never a credential.
  const { send, store } = setup();
  assert.equal((await send(create())).status, 201);
  assert.deepEqual(store.keys, [
    { sessionId: 'session-of-org-a', subjectId: 'member-of-org-a' },
  ]);
  // A later revocation stops reading the organization's invitations too.
  store.access = (key, now) =>
    snapshot(key, now, { membership: { active: false } });
  assert.equal((await send({ action: 'list' })).status, 403);
  assert.equal((await send(create('hoa.design'))).status, 403);
  assert.equal(store.records.get('org-a').invitations.length, 1);
});

test('a store or session layer without the transaction check stays closed', async () => {
  // An older store that does not read access inside the transaction.
  const legacy = setup();
  legacy.store.access = () => undefined;
  assert.equal((await legacy.send(create())).status, 503);
  assert.equal((await legacy.send({ action: 'list' })).status, 503);
  assert.equal(legacy.store.records.size, 0);

  // A session layer that gives no session reference cannot be checked again.
  const noReference = member();
  delete noReference.sessionId;
  const bare = setup({ identity: noReference });
  assert.equal((await bare.send(create())).status, 503);
  assert.equal(bare.store.calls, 0);

  // A store that wraps the refusal still answers with the decision taken inside.
  const wrapped = setup();
  const atomic = wrapped.store.atomic;
  wrapped.store.access = (key, now) =>
    snapshot(key, now, { membership: { canInviteCandidates: false } });
  wrapped.store.atomic = (...args) =>
    atomic(...args).catch((error) => {
      throw new Error('transaction aborted', { cause: error });
    });
  assert.equal((await wrapped.send(create())).status, 403);
  assert.equal(wrapped.store.records.size, 0);
});

test('the Node handler answers like the Web handler', async () => {
  const { serveRecruitment, store } = setup();
  const { req, res } = nodePair(JSON.stringify(create()));
  await serveRecruitment(req, res);
  assert.equal(res.status, 201);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.data.invitation.delivery, 'not-sent');
  assert.equal(store.records.get('org-a').invitations.length, 1);
});
