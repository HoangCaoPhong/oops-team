import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { POST } from '../api/contest-promotions.mjs';
import { accessSnapshot } from './access-fixture.mjs';
import {
  LIST_MAX,
  createPromotionHandlers,
  hasContactDetails,
  hasLink,
  servePromotions,
} from '../server/promotions.mjs';

// Fictional organizers and contests only, as in the Organizer demo page.
const organizer = (organization = 'clb-sao-mai', extra = {}) => ({
  authenticated: true,
  authorized: true,
  originVerified: true,
  organizationVerified: true,
  side: 'organizer',
  subject: `member-of-${organization}`,
  organization,
  expiresAt: Date.now() + 3_600_000,
  sessionId: `session-of-${organization}`,
  ...extra,
});
let submissions = 0;
const nextSubmission = () =>
  `00000000-0000-4000-8000-${String(++submissions).padStart(12, '0')}`;
const create = (extra = {}) => ({
  action: 'create',
  submissionId: '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60',
  contest: 'Hackathon Năng lượng xanh (dữ liệu giả)',
  title: 'Mở đơn dự thi',
  message:
    'Lập đội và trình bày giải pháp tiết kiệm năng lượng cho trường học. Hạn đăng ký 15/01/2027.',
  ...extra,
});
const request = (body, headers = {}) =>
  new Request('https://origin.invalid/api/contest-promotions', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': '192.0.2.1',
      'x-user': 'admin',
      ...headers,
    },
  });
const scope = (organization = 'clb-sao-mai') =>
  `contest-promotions:${organization}`;

// A serializing in-memory store with its own clock, as the contract requires.
// It reads the access snapshot for the session key in the same serialized
// step as the record, so `store.access` stands for the membership source.
function memoryStore() {
  const records = new Map();
  let queue = Promise.resolve();
  const store = {
    now: Date.now(),
    calls: 0,
    records,
    access: () => undefined,
    atomic(key, update, session) {
      store.calls++;
      const run = queue.then(async () => {
        await new Promise((resolve) => setImmediate(resolve));
        const current = records.has(key)
          ? structuredClone(records.get(key))
          : null;
        const access = structuredClone(store.access(session, store.now));
        const { state, value } = update(current, store.now, access);
        records.set(key, structuredClone(state));
        return structuredClone(value);
      });
      queue = run.catch(() => {});
      return run;
    },
  };
  return store;
}

function setup({
  identity = organizer(),
  limit = { max: 5, windowMs: 60_000 },
} = {}) {
  const store = memoryStore();
  const seen = { verify: [] };
  const state = { identity };
  store.access = (session, now) =>
    accessSnapshot(state.identity, session, now, 'canPromoteContests');
  const { handlePromotionRequest, servePromotions } = createPromotionHandlers({
    enabled: true,
    verify: (req, signal, bodySha256, context) => {
      seen.verify.push({ bodySha256, context });
      return state.identity;
    },
    store,
    limit,
  });
  const send = async (body, headers) => {
    const response = await handlePromotionRequest(request(body, headers));
    return {
      status: response.status,
      headers: response.headers,
      json: await response.json(),
    };
  };
  return { store, seen, state, send, servePromotions };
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
  await servePromotions(req, res);
  assert.equal(res.status, 503);
  assert.deepEqual(res.data, { error: 'not_enabled' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('any missing dependency or limit keeps the handlers closed', async () => {
  const store = memoryStore();
  let verified = 0;
  const full = {
    enabled: true,
    verify: () => {
      verified++;
      return organizer();
    },
    store,
    limit: { max: 5, windowMs: 60_000 },
  };
  const variants = [
    { ...full, enabled: 'true' },
    { ...full, verify: undefined },
    { ...full, store: {} },
    { ...full, limit: undefined },
    { ...full, limit: { max: 0, windowMs: 60_000 } },
    { ...full, limit: { max: 5 } },
  ];
  for (const options of variants) {
    const { handlePromotionRequest } = createPromotionHandlers(options);
    const response = await handlePromotionRequest(request(create()));
    assert.equal(response.status, 503);
  }
  assert.equal(verified, 0);
  assert.equal(store.calls, 0);
});

test('only known fields are read, so nobody can be targeted', async () => {
  const { send, seen } = setup();
  assert.equal(
    (await send(create(), { 'content-type': 'text/plain' })).status,
    415,
  );
  assert.equal((await send('{"action":')).status, 400);
  assert.equal((await send('x'.repeat(9000))).status, 413);
  for (const extra of [
    { organization: 'hiep-hoi-sang-tao' },
    { audience: 'contestants' },
    { segments: ['sinh viên năm nhất'] },
    { location: 'Hà Nội' },
    { age: '18-22' },
    { school: 'Trường Sao Bắc' },
    { userIds: ['u-1', 'u-2'] },
    { status: 'approved' },
  ]) {
    const response = await send(create(extra));
    assert.equal(response.status, 400, Object.keys(extra)[0]);
    assert.deepEqual(response.json, { error: 'invalid_request' });
  }
  const badId = await send(create({ submissionId: 'abc' }));
  assert.deepEqual(badId.json, { error: 'invalid_submission' });
  assert.equal(seen.verify.length, 0);
});

test('incomplete, expired, unverified or non-organizer identities are refused', async () => {
  const cases = [
    [null, 401],
    [organizer('clb-sao-mai', { authenticated: false }), 401],
    [organizer('clb-sao-mai', { expiresAt: Date.now() - 1 }), 401],
    [organizer('clb-sao-mai', { subject: '' }), 401],
    [organizer('clb-sao-mai', { authorized: false }), 403],
    [organizer('clb-sao-mai', { originVerified: false }), 403],
    [organizer('clb-sao-mai', { organizationVerified: false }), 403],
    [organizer('clb-sao-mai', { side: 'enterprise' }), 403],
    [organizer('clb-sao-mai', { side: undefined }), 403],
    [organizer('clb-sao-mai', { organization: '' }), 403],
  ];
  for (const [identity, status] of cases) {
    const { send, store } = setup({ identity });
    assert.equal((await send(create())).status, status);
    assert.equal((await send({ action: 'list' })).status, status);
    assert.equal(store.calls, 0);
  }
});

test('the session layer sees the body digest and the action', async () => {
  const { send, seen } = setup();
  const body = JSON.stringify(create());
  await send(body);
  await send({ action: 'list' });
  assert.deepEqual(seen.verify, [
    {
      bodySha256: createHash('sha256').update(body).digest('hex'),
      context: { action: 'create' },
    },
    {
      bodySha256: createHash('sha256')
        .update(JSON.stringify({ action: 'list' }))
        .digest('hex'),
      context: { action: 'list' },
    },
  ]);
});

test('contact details and links stay out, ordinary text passes', () => {
  for (const text of [
    'Hỏi đáp qua btc@saomai.example',
    'Gọi 0912 345 678 để đăng ký',
    'Hotline (0912) 345 678',
    'Zalo ０９１２３４５６７８',
  ])
    assert.equal(hasContactDetails(text), true, text);
  for (const text of [
    'Đăng ký tại https://saomai.example/dang-ky',
    'Xem thể lệ: http://saomai.example',
    'Trang www.saomai.example',
    'Đăng ký ｈｔｔｐｓ：／／saomai.example',
  ])
    assert.equal(hasLink(text), true, text);
  for (const text of [
    'Giải nhất 30.000.000 đồng, hạn 15/01/2027',
    'Vòng loại 09h-11h ngày 20.01.2027, 3 thành viên mỗi đội',
    'Dùng Node.js, Socket.io hoặc ASP.NET đều được',
    'Theo dõi @saomai trên Hustly',
  ]) {
    assert.equal(hasContactDetails(text), false, text);
    assert.equal(hasLink(text), false, text);
  }
});

test('text rules are checked on the server', async () => {
  const { send, store } = setup();
  const rejects = [
    [{ message: 'Liên hệ 0912345678' }, 'contact_details_not_allowed'],
    [{ contest: 'Cuộc thi btc@saomai.example' }, 'contact_details_not_allowed'],
    [{ title: 'Đăng ký www.saomai.example' }, 'links_not_allowed'],
    [{ message: 'Thể lệ: https://saomai.example' }, 'links_not_allowed'],
    [{ contest: ' ' }, 'invalid_contest'],
    [{ contest: 'c'.repeat(121) }, 'invalid_contest'],
    [{ title: 't'.repeat(71) }, 'invalid_title'],
    [{ title: 'Dòng một\nDòng hai' }, 'invalid_title'],
    [{ message: '   ' }, 'invalid_message'],
    [{ message: 'm'.repeat(281) }, 'invalid_message'],
    [{ message: 'Mở\u202Eđơn' }, 'invalid_message'],
  ];
  for (const [extra, error] of rejects) {
    const response = await send(create(extra));
    assert.equal(response.status, 400, error);
    assert.deepEqual(response.json, { error });
  }
  assert.equal(store.calls, 0);
  const longest = await send(
    create({
      contest: 'ệ'.repeat(120),
      title: 'ệ'.repeat(70),
      message: 'Dòng một\n' + 'ệ'.repeat(271),
    }),
  );
  assert.equal(longest.status, 201);
});

test('a draft waits for review and is never shown, sent or charged', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('no network');
  });
  const { send, store } = setup();
  const first = await send(create());
  assert.equal(first.status, 201);
  const { draft } = first.json;
  assert.match(draft.id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(
    { ...draft, id: undefined },
    {
      id: undefined,
      submissionId: create().submissionId,
      contest: create().contest,
      title: create().title,
      message: create().message,
      audience: 'contestants',
      createdAt: new Date(store.now).toISOString(),
      status: 'pending-review',
      display: 'not-displayed',
      delivery: 'not-sent',
      billing: 'not-charged',
    },
  );
  const stored = store.records.get(scope()).drafts;
  assert.equal(stored.length, 1);
  assert.equal(
    stored[0].sender,
    createHash('sha256').update('member-of-clb-sao-mai').digest('hex'),
  );
  assert.equal(JSON.stringify(stored).includes('member-of'), false);

  const again = await send(create());
  assert.equal(again.status, 200);
  assert.equal(again.json.replayed, true);
  assert.equal(again.json.draft.id, draft.id);

  const changed = await send(create({ title: 'Một tiêu đề khác' }));
  assert.equal(changed.status, 409);
  assert.deepEqual(changed.json, {
    error: 'submission_conflict',
    draft: { id: draft.id },
  });
  assert.equal(store.records.get(scope()).drafts.length, 1);
  assert.equal(fetch.mock.callCount(), 0);
});

test('a double submit records one draft', async () => {
  const { send, store } = setup();
  const statuses = (await Promise.all([send(create()), send(create())])).map(
    (r) => r.status,
  );
  assert.deepEqual(statuses.sort(), [200, 201]);
  assert.equal(store.records.get(scope()).drafts.length, 1);
});

test('the configured limit holds per organization and window', async () => {
  const { send, store, state } = setup({ limit: { max: 2, windowMs: 60_000 } });
  const fresh = () => create({ submissionId: nextSubmission() });
  assert.equal((await send(fresh())).status, 201);
  store.now += 10_000;
  assert.equal((await send(fresh())).status, 201);
  const limited = await send(fresh());
  assert.equal(limited.status, 429);
  assert.deepEqual(limited.json, { error: 'rate_limited' });
  assert.equal(limited.headers.get('retry-after'), '50');
  state.identity = organizer('hiep-hoi-sang-tao');
  assert.equal((await send(fresh())).status, 201);
  state.identity = organizer();
  store.now += 50_000;
  assert.equal((await send(fresh())).status, 201);
});

test('each organization lists only its own drafts, newest first', async () => {
  const { send, state, store } = setup({
    limit: { max: 1000, windowMs: 60_000 },
  });
  const ids = [];
  for (let i = 0; i <= LIST_MAX; i++) {
    const response = await send(
      create({ submissionId: nextSubmission(), title: `Thông báo ${i}` }),
    );
    assert.equal(response.status, 201);
    ids.push(response.json.draft.id);
    store.now += 1;
  }
  const own = await send({ action: 'list' });
  assert.equal(own.status, 200);
  assert.equal(own.json.total, LIST_MAX + 1);
  assert.equal(own.json.drafts.length, LIST_MAX);
  assert.deepEqual(
    own.json.drafts.map((item) => item.id),
    ids.slice(-LIST_MAX).reverse(),
  );
  assert.ok(own.json.drafts.every((item) => item.status === 'pending-review'));

  state.identity = organizer('hiep-hoi-sang-tao');
  const other = await send({ action: 'list' });
  assert.deepEqual(other.json, { drafts: [], total: 0 });
  assert.deepEqual(
    [...store.records.keys()].sort(),
    [scope(), scope('hiep-hoi-sang-tao')].sort(),
  );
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
  corrupt.store.records.set(scope(), { version: 1, invitations: [] });
  assert.equal((await corrupt.send({ action: 'list' })).status, 503);

  const backwards = setup();
  await backwards.send(create());
  backwards.store.now -= 1;
  assert.equal(
    (await backwards.send(create({ submissionId: nextSubmission() }))).status,
    503,
  );

  const unconfirmed = setup();
  unconfirmed.store.atomic = async (key, update, session) => {
    const { now } = unconfirmed.store;
    update(null, now, unconfirmed.store.access(session, now));
    return { kind: 'list', drafts: [], total: 0 };
  };
  assert.equal((await unconfirmed.send(create())).status, 503);

  const failingVerify = createPromotionHandlers({
    enabled: true,
    verify: async () => {
      throw new Error('session store down');
    },
    store: memoryStore(),
    limit: { max: 5, windowMs: 60_000 },
  });
  const response = await failingVerify.handlePromotionRequest(
    request(create()),
  );
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'unavailable' });
});

test('the Node handler answers like the Web handler', async () => {
  const { servePromotions, store } = setup();
  const { req, res } = nodePair(JSON.stringify(create()));
  await servePromotions(req, res);
  assert.equal(res.status, 201);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.data.draft.display, 'not-displayed');
  assert.equal(res.data.draft.delivery, 'not-sent');
  assert.equal(store.records.get(scope()).drafts.length, 1);
});

test('access is checked again inside the store transaction', async () => {
  // Revoked between the session check and the write: nothing is recorded.
  const revocations = [
    [{ membership: { canPromoteContests: false } }, 403],
    [{ membership: { active: false } }, 403],
    [{ organization: { verified: false } }, 403],
    [{ organization: { side: 'enterprise' } }, 403],
    [{ session: { active: false } }, 401],
    [{ session: { expiresAt: 0 } }, 401],
  ];
  for (const [changes, status] of revocations) {
    for (const body of [create(), { action: 'list' }]) {
      const { send, store, state, seen } = setup();
      store.access = (session, now) =>
        accessSnapshot(
          state.identity,
          session,
          now,
          'canPromoteContests',
          changes,
        );
      assert.equal((await send(body)).status, status, JSON.stringify(changes));
      assert.equal(seen.verify.length, 1);
      assert.equal(store.records.size, 0);
    }
  }
  // An older store that reads no access snapshot, or a session layer that
  // gives no session reference, keeps the API closed.
  const legacy = setup();
  legacy.store.access = () => undefined;
  assert.equal((await legacy.send(create())).status, 503);
  assert.equal(legacy.store.records.size, 0);
  const bare = setup({ identity: organizer('clb-sao-mai', { sessionId: 7 }) });
  assert.equal((await bare.send(create())).status, 503);
  assert.equal(bare.store.calls, 0);
});
