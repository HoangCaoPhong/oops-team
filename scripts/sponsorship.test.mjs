import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { POST } from '../api/sponsorship-requests.mjs';
import { accessSnapshot } from './access-fixture.mjs';
import {
  createSponsorshipHandlers,
  hasContactDetails,
  serveSponsorship,
} from '../server/sponsorship.mjs';

// Fictional organizations and competitions only. org-a and org-c are
// businesses, org-b and org-other organize competitions. The rest are the
// cases a request must never reach: unverified, demo, not opted in, and a
// directory entry whose id does not match the one asked for.
const organizations = {
  'org-a': { side: 'enterprise', verified: true, accepts: true },
  'org-c': { side: 'enterprise', verified: true, accepts: true },
  'org-b': { side: 'organizer', verified: true, accepts: true },
  'org-other': { side: 'organizer', verified: true, accepts: true },
  'org-unverified': { side: 'organizer', verified: false, accepts: true },
  'org-demo': { side: 'organizer', verified: true, accepts: true, demo: 'yes' },
  'org-closed': { side: 'organizer', verified: true, accepts: false },
};
const directoryEntry = (id) => {
  if (id === 'org-mismatch')
    return {
      id: 'org-elsewhere',
      side: 'organizer',
      verified: true,
      acceptsSponsorshipRequests: true,
    };
  const entry = organizations[id];
  if (!entry) return null;
  const { accepts, ...rest } = entry;
  return { id, ...rest, acceptsSponsorshipRequests: accepts };
};
const competitions = {
  'cuoc-thi-gia': { id: 'cuoc-thi-gia', organizer: 'org-b' },
  'cuoc-thi-hai': { id: 'cuoc-thi-hai', organizer: 'org-b' },
  'cuoc-thi-ba': { id: 'cuoc-thi-ba', organizer: 'org-b' },
  'cuoc-thi-khac': { id: 'cuoc-thi-khac', organizer: 'org-other' },
  'cuoc-thi-demo': { id: 'cuoc-thi-demo', organizer: 'org-b', demo: true },
  // A business that also runs a contest: still never a business-to-business
  // sponsorship request.
  'cuoc-thi-noi-bo': { id: 'cuoc-thi-noi-bo', organizer: 'org-c' },
};
const member = (organization = 'org-a', side = 'enterprise', extra = {}) => ({
  authenticated: true,
  authorized: true,
  originVerified: true,
  organizationVerified: true,
  subject: `member-of-${organization}`,
  organization,
  side,
  expiresAt: Date.now() + 3_600_000,
  sessionId: `session-of-${organization}`,
  ...extra,
});
const ask = (extra = {}) => ({
  action: 'create',
  recipient: 'org-b',
  competition: 'cuoc-thi-gia',
  title: 'Tài trợ giải thưởng (dữ liệu giả)',
  message: 'Doanh nghiệp giả muốn tài trợ thiết bị cho các đội thi.',
  ...extra,
});
const url = 'https://origin.invalid/api/sponsorship-requests';
const request = (body, headers = {}) =>
  new Request(url, {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': '192.0.2.1',
      'x-user': 'admin',
      ...headers,
    },
  });
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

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
    atomic(scope, update, session) {
      store.calls++;
      const run = queue.then(async () => {
        await new Promise((resolve) => setImmediate(resolve));
        const current = records.has(scope)
          ? structuredClone(records.get(scope))
          : null;
        const access = structuredClone(store.access(session, store.now));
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
  initiators = ['enterprise'],
  directory,
} = {}) {
  const store = memoryStore();
  const seen = { verify: [], lookups: [] };
  const state = { identity };
  store.access = (session, now) =>
    accessSnapshot(state.identity, session, now, 'canManageSponsorship');
  const { handleSponsorshipRequest, serveSponsorship } =
    createSponsorshipHandlers({
      enabled: true,
      verify: (req, signal, bodySha256, context) => {
        seen.verify.push({ bodySha256, context });
        return state.identity;
      },
      directory: directory ?? {
        organization(id) {
          seen.lookups.push(`organization:${id}`);
          return directoryEntry(id);
        },
        async competition(id) {
          seen.lookups.push(`competition:${id}`);
          return competitions[id] ?? null;
        },
      },
      store,
      limit,
      initiators,
    });
  const send = async (body, headers) => {
    const response = await handleSponsorshipRequest(request(body, headers));
    return {
      status: response.status,
      headers: response.headers,
      json: await response.json(),
    };
  };
  return {
    store,
    seen,
    state,
    send,
    handleSponsorshipRequest,
    serveSponsorship,
  };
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
  for (const body of [ask(), { action: 'list' }]) {
    const response = await POST(request(body));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'not_enabled' });
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  const { req, res } = nodePair(JSON.stringify(ask()));
  await serveSponsorship(req, res);
  assert.equal(res.status, 503);
  assert.deepEqual(res.data, { error: 'not_enabled' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('a missing dependency, limit or initiating side keeps it closed', async () => {
  const store = memoryStore();
  let verified = 0;
  const full = {
    enabled: true,
    verify: () => {
      verified++;
      return member();
    },
    directory: {
      organization: () => directoryEntry('org-b'),
      competition: () => competitions['cuoc-thi-gia'],
    },
    store,
    limit: { max: 5, windowMs: 60_000 },
    initiators: ['enterprise'],
  };
  const variants = [
    { ...full, enabled: 'true' },
    { ...full, verify: undefined },
    { ...full, directory: { organization: full.directory.organization } },
    { ...full, directory: undefined },
    { ...full, store: {} },
    { ...full, limit: undefined },
    { ...full, limit: { max: 0, windowMs: 60_000 } },
    { ...full, limit: { max: 5 } },
    { ...full, initiators: undefined },
    { ...full, initiators: [] },
    { ...full, initiators: 'enterprise' },
    { ...full, initiators: ['enterprise', 'enterprise'] },
    { ...full, initiators: ['admin'] },
  ];
  for (const options of variants) {
    const { handleSponsorshipRequest } = createSponsorshipHandlers(options);
    const response = await handleSponsorshipRequest(request(ask()));
    assert.equal(response.status, 503);
  }
  assert.equal(verified, 0);
  assert.equal(store.calls, 0);
});

test('only well-formed JSON requests with known fields are read', async () => {
  const { send, seen, store, handleSponsorshipRequest } = setup();
  const get = await handleSponsorshipRequest(new Request(url));
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  const text = await send(ask(), { 'content-type': 'text/plain' });
  assert.equal(text.status, 415);
  assert.equal((await send('{"action":')).status, 400);
  assert.equal((await send('x'.repeat(9000))).status, 413);
  const rejects = [
    [ask({ amount: 50_000_000 }), 'invalid_request'],
    [ask({ currency: 'VND' }), 'invalid_request'],
    [{ action: 'delete' }, 'invalid_request'],
    [{ action: 'list', recipient: 'org-b' }, 'invalid_request'],
    [ask({ recipient: 'org b' }), 'invalid_recipient'],
    [ask({ recipient: 42 }), 'invalid_recipient'],
    [ask({ competition: 'Cuoc Thi' }), 'invalid_competition'],
    [ask({ competition: '-cuoc-thi' }), 'invalid_competition'],
  ];
  for (const [body, error] of rejects) {
    const response = await send(body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.deepEqual(response.json, { error });
  }
  assert.equal(seen.verify.length, 0);
  assert.equal(seen.lookups.length, 0);
  assert.equal(store.calls, 0);
});

test('incomplete, expired or unverified identities are refused', async () => {
  const { send, state, seen, store } = setup();
  const cases = [
    [null, 401],
    [member('org-a', 'enterprise', { authenticated: false }), 401],
    [member('org-a', 'enterprise', { expiresAt: Date.now() - 1 }), 401],
    [member('org-a', 'enterprise', { subject: '' }), 401],
    [member('org-a', 'enterprise', { authorized: false }), 403],
    [member('org-a', 'enterprise', { originVerified: false }), 403],
    [member('org-a', 'enterprise', { organizationVerified: false }), 403],
    [member('org-a', 'admin'), 403],
    [member('org-a', 'enterprise', { side: undefined }), 403],
    [member('org-a', 'enterprise', { organization: 'org a' }), 403],
  ];
  for (const [identity, status] of cases) {
    state.identity = identity;
    for (const body of [ask(), { action: 'list' }])
      assert.equal((await send(body)).status, status);
  }
  assert.equal(seen.lookups.length, 0);
  assert.equal(store.calls, 0);
});

test('the session layer sees the body digest and the action', async () => {
  const { send, seen } = setup();
  const raw = JSON.stringify(ask());
  assert.equal((await send(raw)).status, 201);
  await send({ action: 'list' });
  assert.deepEqual(seen.verify, [
    { bodySha256: sha256(raw), context: { action: 'create' } },
    {
      bodySha256: sha256(JSON.stringify({ action: 'list' })),
      context: { action: 'list' },
    },
  ]);
});

test('a side that may not start requests is stopped before any lookup', async () => {
  const { send, seen, store } = setup({ initiators: ['organizer'] });
  const refused = await send(ask());
  assert.equal(refused.status, 403);
  assert.deepEqual(refused.json, { error: 'forbidden' });
  assert.equal(seen.lookups.length, 0);
  assert.equal(store.calls, 0);
  const list = await send({ action: 'list' });
  assert.equal(list.status, 200);
  assert.deepEqual(list.json, { requests: [], total: 0 });
});

test('unavailable recipients and competitions look the same', async () => {
  const { send, store } = setup();
  const cases = [
    ['org-a', 'cuoc-thi-gia'], // itself
    ['org-c', 'cuoc-thi-gia'], // another business, same side
    ['org-c', 'cuoc-thi-noi-bo'], // same side, even for its own contest
    ['org-unverified', 'cuoc-thi-gia'],
    ['org-demo', 'cuoc-thi-gia'],
    ['org-closed', 'cuoc-thi-gia'], // did not opt in
    ['org-mismatch', 'cuoc-thi-gia'],
    ['org-unknown', 'cuoc-thi-gia'],
    ['org-b', 'cuoc-thi-khong-co'],
    ['org-b', 'cuoc-thi-khac'], // another organizer's competition
    ['org-b', 'cuoc-thi-demo'],
  ];
  for (const [recipient, competition] of cases) {
    const response = await send(ask({ recipient, competition }));
    assert.equal(response.status, 404, `${recipient} ${competition}`);
    assert.deepEqual(response.json, { error: 'target_unavailable' });
  }
  assert.equal(store.calls, 0);
});

test('contact details stay out, amounts and dates do not trip the check', () => {
  for (const text of [
    'Gửi hồ sơ về tai-tro@doanh-nghiep.example',
    'Gọi 0912 345 678 để trao đổi',
    'Zalo ０９１２３４５６７８',
    'Liên hệ +84 912 345 678',
  ])
    assert.equal(hasContactDetails(text), true, text);
  for (const text of [
    'Giải thưởng 15.000.000 - 20.000.000 đồng',
    'Chung kết ngày 01.01.2027, 09h-18h',
    'Theo dõi @doanh-nghiep-gia trên Hustly',
  ])
    assert.equal(hasContactDetails(text), false, text);
});

test('text rules are checked on the server', async () => {
  const { send, store } = setup();
  const rejects = [
    [{ message: 'Liên hệ 0912345678' }, 'contact_details_not_allowed'],
    [{ title: 'Tài trợ a@b.example' }, 'contact_details_not_allowed'],
    [{ title: '   ' }, 'invalid_title'],
    [{ title: 'a'.repeat(81) }, 'invalid_title'],
    [{ title: 'Dòng một\nDòng hai' }, 'invalid_title'],
    [{ message: '   ' }, 'invalid_message'],
    [{ message: 'a'.repeat(501) }, 'invalid_message'],
    [{ message: 'Chào\u202Ebạn' }, 'invalid_message'],
  ];
  for (const [extra, error] of rejects) {
    const response = await send(ask(extra));
    assert.equal(response.status, 400, JSON.stringify(extra));
    assert.deepEqual(response.json, { error });
  }
  assert.equal(store.calls, 0);
  const longest = await send(ask({ message: 'ệ'.repeat(500) }));
  assert.equal(longest.status, 201);
  // An amount in the text is kept as words: it is not read, priced or agreed.
  const amount = await send(
    ask({
      competition: 'cuoc-thi-hai',
      title: 'Giải thưởng 15.000.000 - 20.000.000 đồng',
    }),
  );
  assert.equal(amount.status, 201);
  assert.equal(amount.json.request.payment, 'none');
});

test('a request is recorded once, never sent and never charged', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('no network');
  });
  const { send, store } = setup();
  const created = await send(ask());
  assert.equal(created.status, 201);
  assert.equal(created.headers.get('cache-control'), 'no-store');
  const { request: saved } = created.json;
  assert.match(saved.id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(saved, {
    id: saved.id,
    recipient: 'org-b',
    competition: 'cuoc-thi-gia',
    title: ask().title,
    message: ask().message,
    createdAt: new Date(store.now).toISOString(),
    status: 'recorded',
    delivery: 'not-sent',
    payment: 'none',
  });
  const [record] = store.records.get('org-a').requests;
  assert.equal(record.sender, sha256('member-of-org-a'));

  const replay = await send(ask());
  assert.equal(replay.status, 200);
  assert.equal(replay.json.replayed, true);
  assert.equal(replay.json.request.id, saved.id);
  const changed = await send(ask({ message: 'Một nội dung khác (giả).' }));
  assert.equal(changed.status, 409);
  assert.deepEqual(changed.json, {
    error: 'already_requested',
    request: { id: saved.id },
  });
  assert.equal(store.records.get('org-a').requests.length, 1);
  assert.equal(fetch.mock.callCount(), 0);
});

test('an organizer can start a request when that side is allowed', async () => {
  const { send } = setup({
    identity: member('org-b', 'organizer'),
    initiators: ['organizer'],
  });
  const own = await send(ask({ recipient: 'org-a' }));
  assert.equal(own.status, 201);
  const other = await send(
    ask({ recipient: 'org-a', competition: 'cuoc-thi-khac' }),
  );
  assert.equal(other.status, 404);
  const organizerToOrganizer = await send(ask({ recipient: 'org-other' }));
  assert.equal(organizerToOrganizer.status, 404);
});

test('a double submit creates one record', async () => {
  const { send, store } = setup();
  const results = await Promise.all([send(ask()), send(ask())]);
  assert.deepEqual(results.map((item) => item.status).sort(), [200, 201]);
  assert.equal(store.records.get('org-a').requests.length, 1);
});

test('the configured limit holds per organization and window', async () => {
  const { send, store, state } = setup({
    limit: { max: 2, windowMs: 60_000 },
  });
  assert.equal((await send(ask())).status, 201);
  assert.equal((await send(ask({ competition: 'cuoc-thi-hai' }))).status, 201);
  const limited = await send(ask({ competition: 'cuoc-thi-ba' }));
  assert.equal(limited.status, 429);
  assert.deepEqual(limited.json, { error: 'rate_limited' });
  assert.equal(limited.headers.get('retry-after'), '60');
  state.identity = member('org-c');
  assert.equal((await send(ask())).status, 201);
  state.identity = member('org-a');
  store.now += 60_000;
  assert.equal((await send(ask({ competition: 'cuoc-thi-ba' }))).status, 201);
});

test('each organization lists only its own requests, newest first', async () => {
  const { send, store, state } = setup();
  await send(ask());
  store.now += 1_000;
  await send(ask({ competition: 'cuoc-thi-hai' }));
  state.identity = member('org-c');
  await send(ask());
  const mine = await send({ action: 'list' });
  assert.equal(mine.json.total, 1);
  state.identity = member('org-a');
  const theirs = await send({ action: 'list' });
  assert.equal(theirs.status, 200);
  assert.equal(theirs.json.total, 2);
  assert.deepEqual(
    theirs.json.requests.map((item) => item.competition),
    ['cuoc-thi-hai', 'cuoc-thi-gia'],
  );
  assert.ok(theirs.json.requests.every((item) => !('sender' in item)));
});

test('directory and store failures fail closed', async () => {
  const lookup = setup({
    directory: {
      organization: () => {
        throw new Error('directory down');
      },
      competition: () => competitions['cuoc-thi-gia'],
    },
  });
  const noDirectory = await lookup.send(ask());
  assert.equal(noDirectory.status, 503);
  assert.deepEqual(noDirectory.json, { error: 'unavailable' });
  assert.equal(lookup.store.calls, 0);

  const broken = setup();
  broken.store.atomic = async () => {
    throw new Error('database down');
  };
  assert.equal((await broken.send(ask())).status, 503);

  const corrupt = setup();
  corrupt.store.records.set('org-a', { version: 2, requests: [] });
  assert.equal((await corrupt.send({ action: 'list' })).status, 503);

  const backwards = setup();
  await backwards.send(ask());
  backwards.store.now -= 1;
  assert.equal(
    (await backwards.send(ask({ competition: 'cuoc-thi-hai' }))).status,
    503,
  );

  for (const now of [-1, 1.5, Number.NaN]) {
    const clock = setup();
    clock.store.now = now;
    assert.equal((await clock.send(ask())).status, 503);
    assert.equal(clock.store.records.has('org-a'), false);
  }

  const unconfirmed = setup();
  unconfirmed.store.atomic = async (scope, update, session) => {
    const { now } = unconfirmed.store;
    update(null, now, unconfirmed.store.access(session, now));
    return { kind: 'list', requests: [], total: 0 };
  };
  assert.equal((await unconfirmed.send(ask())).status, 503);
});

test('the Node handler answers like the Web handler', async () => {
  const { serveSponsorship, store } = setup();
  const { req, res } = nodePair(JSON.stringify(ask()));
  await serveSponsorship(req, res);
  assert.equal(res.status, 201);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.data.request.delivery, 'not-sent');
  assert.equal(res.data.request.payment, 'none');
  assert.equal(store.records.get('org-a').requests.length, 1);
});

test('access is checked again inside the store transaction', async () => {
  // Revoked between the session check and the write: nothing is recorded.
  const revocations = [
    [{ membership: { canManageSponsorship: false } }, 403],
    [{ membership: { active: false } }, 403],
    [{ organization: { verified: false } }, 403],
    // The organization's side changed: the identity's side no longer holds.
    [{ organization: { side: 'organizer' } }, 403],
    [{ session: { active: false } }, 401],
    [{ session: { expiresAt: 0 } }, 401],
  ];
  for (const [changes, status] of revocations) {
    for (const body of [ask(), { action: 'list' }]) {
      const { send, store, state, seen } = setup();
      store.access = (session, now) =>
        accessSnapshot(
          state.identity,
          session,
          now,
          'canManageSponsorship',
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
  assert.equal((await legacy.send(ask())).status, 503);
  assert.equal(legacy.store.records.size, 0);
  const bare = setup({
    identity: member('org-a', 'enterprise', { sessionId: undefined }),
  });
  assert.equal((await bare.send(ask())).status, 503);
  assert.equal(bare.store.calls, 0);
});
