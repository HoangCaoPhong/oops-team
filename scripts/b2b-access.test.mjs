// One session source and one membership source for the Enterprise B2B APIs.
// Every organization, member, session and profile below is fictional.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { POST as recruitmentPOST } from '../api/recruitment-invitations.mjs';
import { POST as talentPOST } from '../api/talent-search.mjs';
import {
  AccessRefused,
  CAPABILITIES,
  createMemberVerify,
  memberFromAccess,
  transactionGuard,
} from '../server/b2b-access.mjs';
import { createRecruitmentHandlers } from '../server/recruitment.mjs';
import { createTalentSearchHandlers } from '../server/talent.mjs';

const ORIGIN = 'https://hustly.invalid';
const COOKIE = 'b2b_session';
const HOUR = 3_600_000;

// A stand-in for the session source and the membership source, sharing one
// serialized lock with the invitation store, as one database would.
function authority() {
  const later = Date.now() + HOUR;
  const db = {
    cookies: new Map([
      ['cookie-lan', 'sess-lan'],
      ['cookie-minh', 'sess-minh'],
      ['cookie-club', 'sess-club'],
    ]),
    sessions: new Map([
      ['sess-lan', ['user-lan', 'org-orbit']],
      ['sess-minh', ['user-minh', 'org-orbit']],
      ['sess-club', ['user-club', 'club-code']],
    ]),
    expires: new Map(),
    revoked: new Set(),
    organizations: new Map([
      ['org-orbit', { id: 'org-orbit', side: 'enterprise', verified: true }],
      ['club-code', { id: 'club-code', side: 'organizer', verified: true }],
    ]),
    memberships: new Map([
      [
        'user-lan',
        {
          organizationId: 'org-orbit',
          subjectId: 'user-lan',
          active: true,
          canCoordinate: false,
          canSearchTalent: true,
          canInviteCandidates: true,
        },
      ],
      [
        'user-minh',
        {
          organizationId: 'org-orbit',
          subjectId: 'user-minh',
          active: true,
          canCoordinate: true,
          canSearchTalent: true,
        },
      ],
      [
        'user-club',
        {
          organizationId: 'club-code',
          subjectId: 'user-club',
          active: true,
          canCoordinate: true,
          canSearchTalent: true,
          canInviteCandidates: true,
        },
      ],
    ]),
    records: new Map(),
  };
  const calls = { verifySession: [], readAccess: [] };
  const sessionOf = (sessionId) => {
    const binding = db.sessions.get(sessionId);
    if (!binding) return null;
    return {
      sessionId,
      subjectId: binding[0],
      organizationId: binding[1],
      active: !db.revoked.has(sessionId),
      expiresAt: db.expires.get(sessionId) ?? later,
    };
  };
  const snapshot = ({ sessionId, subjectId }) => {
    const session = sessionOf(sessionId);
    if (!session || session.subjectId !== subjectId) return null;
    return structuredClone({
      session,
      organization: db.organizations.get(session.organizationId) ?? null,
      membership: db.memberships.get(subjectId) ?? null,
      partners: [],
    });
  };
  let queue = Promise.resolve();
  const serial = (step) => {
    const run = queue.then(step);
    queue = run.catch(() => {});
    return run;
  };
  const auth = {
    origin: ORIGIN,
    cookieName: COOKIE,
    verifySession(value) {
      calls.verifySession.push(value);
      const session = sessionOf(db.cookies.get(value));
      return session?.active
        ? {
            authenticated: true,
            sessionId: session.sessionId,
            subjectId: session.subjectId,
            expiresAt: session.expiresAt,
          }
        : null;
    },
    readAccess(key) {
      calls.readAccess.push(key);
      return snapshot(key);
    },
  };
  // Reads the snapshot and the record under the same lock as revocations.
  const store = {
    atomic(scope, update, key) {
      return serial(() => {
        const current = db.records.has(scope)
          ? structuredClone(db.records.get(scope))
          : null;
        const { state, value } = update(current, Date.now(), snapshot(key));
        db.records.set(scope, structuredClone(state));
        return structuredClone(value);
      });
    },
  };
  return { db, auth, calls, store, change: serial };
}

const headers = (extra = {}) => ({
  'content-type': 'application/json',
  origin: ORIGIN,
  'sec-fetch-site': 'same-origin',
  cookie: `theme=dark; ${COOKIE}=cookie-lan`,
  ...extra,
});
const webRequest = (path, body, extra) =>
  new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: headers(extra),
    body: JSON.stringify(body),
  });
const nodeRequest = (body, extra) =>
  Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
    method: 'POST',
    headers: headers(extra),
  });
function nodeResponse() {
  return Object.assign(new EventEmitter(), {
    writeHead(status, values) {
      this.status = status;
      this.headers = values;
      return this;
    },
    end(data) {
      this.json = JSON.parse(data);
      this.writableEnded = true;
    },
  });
}

const profiles = {
  'lan.data': {
    handle: 'lan.data',
    name: 'Ứng viên giả Lan',
    location: 'Hà Nội',
    skills: ['SQL'],
    results: [],
    openToRecruiters: true,
  },
};
const invite = (candidate = 'lan.data') => ({
  action: 'create',
  candidate,
  position: 'Phân tích dữ liệu',
  message: 'Chào bạn, Orbit (dữ liệu giả) muốn trao đổi về vị trí này.',
});

function enterprise(world, hooks = {}) {
  const recruitment = createRecruitmentHandlers({
    enabled: true,
    verify: createMemberVerify({
      auth: world.auth,
      capability: 'canInviteCandidates',
    }),
    candidates: {
      get: async (handle) => {
        await hooks.beforeWrite?.();
        return profiles[handle] ?? null;
      },
    },
    store: world.store,
    limit: { max: 20, windowMs: HOUR },
  });
  const talent = createTalentSearchHandlers({
    enabled: true,
    verify: createMemberVerify({
      auth: world.auth,
      capability: 'canSearchTalent',
    }),
    source: { list: () => Object.values(profiles) },
  });
  const call = async (handler, path, body, extra) => {
    const response = await handler(webRequest(path, body, extra));
    return { status: response.status, json: await response.json() };
  };
  return {
    invite: (body = invite(), extra) =>
      call(
        recruitment.handleRecruitmentRequest,
        '/api/recruitment-invitations',
        body,
        extra,
      ),
    search: (extra) =>
      call(
        talent.handleTalentSearchRequest,
        '/api/talent-search',
        { skills: ['SQL'] },
        extra,
      ),
    serveRecruitment: recruitment.serveRecruitment,
  };
}

test('without a complete session configuration nothing opens', async () => {
  const { auth } = authority();
  const variants = [
    undefined,
    { capability: 'canInviteCandidates' },
    { auth, capability: 'canCoordinate' },
    { auth, capability: 'toString' },
    {
      auth: { ...auth, origin: 'http://hustly.invalid' },
      capability: 'canSearchTalent',
    },
    { auth: { ...auth, origin: `${ORIGIN}/` }, capability: 'canSearchTalent' },
    {
      auth: { ...auth, origin: `${ORIGIN}/b2b` },
      capability: 'canSearchTalent',
    },
    {
      auth: { ...auth, cookieName: 'b2b session' },
      capability: 'canSearchTalent',
    },
    {
      auth: { ...auth, verifySession: undefined },
      capability: 'canSearchTalent',
    },
    { auth: { ...auth, readAccess: 'yes' }, capability: 'canSearchTalent' },
  ];
  for (const options of variants)
    assert.equal(createMemberVerify(options), null, JSON.stringify(options));
  assert.deepEqual(Object.keys(CAPABILITIES), [
    'canSearchTalent',
    'canInviteCandidates',
    'canPromoteContests',
    'canManageSponsorship',
    'canRequestVerification',
  ]);
  // The shipped entry points take no session configuration and stay closed.
  for (const [POST, path] of [
    [recruitmentPOST, '/api/recruitment-invitations'],
    [talentPOST, '/api/talent-search'],
  ]) {
    const response = await POST(webRequest(path, invite()));
    assert.equal(response.status, 503);
  }
});

test('one session cookie on a same-origin POST, for Web and Node requests', async () => {
  const world = authority();
  const verify = createMemberVerify({
    auth: world.auth,
    capability: 'canInviteCandidates',
  });
  const expected = {
    authenticated: true,
    authorized: true,
    originVerified: true,
    organizationVerified: true,
    subject: 'user-lan',
    organization: 'org-orbit',
    side: 'enterprise',
    sessionId: 'sess-lan',
  };
  for (const request of [
    webRequest('/api/recruitment-invitations', {}),
    nodeRequest({}),
  ]) {
    const identity = await verify(request);
    assert.deepEqual(
      { ...identity, expiresAt: undefined },
      {
        ...expected,
        expiresAt: undefined,
      },
    );
    assert.ok(identity.expiresAt > Date.now());
  }
  // The cookie goes to the session source only, as sent, never to the membership source.
  assert.deepEqual(world.calls.verifySession, ['cookie-lan', 'cookie-lan']);
  assert.deepEqual(world.calls.readAccess[0], {
    sessionId: 'sess-lan',
    subjectId: 'user-lan',
  });

  const refused = [
    { origin: 'https://evil.invalid' },
    { origin: undefined },
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
    { cookie: undefined },
    { cookie: `${COOKIE}=cookie-lan; ${COOKIE}=cookie-minh` },
    { cookie: `${COOKIE}="cookie-lan"` },
    { cookie: `${COOKIE} =cookie-lan` },
    { cookie: 'other=cookie-lan' },
  ];
  world.calls.verifySession.length = 0;
  for (const extra of refused) {
    const clean = Object.fromEntries(
      Object.entries(headers(extra)).filter(([, value]) => value !== undefined),
    );
    const request = new Request(`${ORIGIN}/x`, {
      method: 'POST',
      headers: clean,
      body: '{}',
    });
    assert.equal(await verify(request), null, JSON.stringify(extra));
  }
  const get = new Request(`${ORIGIN}/x`, { headers: headers() });
  assert.equal(await verify(get), null);
  assert.equal(world.calls.verifySession.length, 0);
});

test('each API needs its own capability on an approved Enterprise organization', async () => {
  const world = authority();
  const api = enterprise(world);
  // Lan holds both capabilities.
  assert.equal((await api.search()).status, 200);
  assert.equal((await api.invite()).status, 201);
  // Minh may coordinate and search, which does not include inviting.
  const minh = { cookie: `${COOKIE}=cookie-minh` };
  assert.equal((await api.search(minh)).status, 200);
  assert.equal((await api.invite(invite(), minh)).status, 403);
  // An organizer organization never reaches the Enterprise APIs.
  const club = { cookie: `${COOKIE}=cookie-club` };
  assert.equal((await api.search(club)).status, 403);
  assert.equal((await api.invite(invite(), club)).status, 403);

  world.db.organizations.get('org-orbit').verified = false;
  assert.equal((await api.search()).status, 403);
  assert.equal((await api.invite({ action: 'list' })).status, 403);
  world.db.organizations.get('org-orbit').verified = true;
  world.db.memberships.get('user-lan').canSearchTalent = 'true';
  assert.equal((await api.search()).status, 403);
  assert.equal((await api.invite({ action: 'list' })).status, 200);
});

test('a revoked or expired session is refused on the next call', async () => {
  const world = authority();
  const api = enterprise(world);
  assert.equal((await api.invite()).status, 201);
  world.db.revoked.add('sess-lan');
  assert.equal((await api.invite({ action: 'list' })).status, 401);
  assert.equal((await api.search()).status, 401);
  world.db.revoked.delete('sess-lan');
  world.db.expires.set('sess-lan', Date.now() - 1);
  assert.equal((await api.search()).status, 401);
  // Not cached: every call asked the sources again.
  assert.equal(world.calls.verifySession.length, 4);
});

test('a revocation that commits before the write is refused at commit', async () => {
  const cases = [
    [(db) => (db.memberships.get('user-lan').canInviteCandidates = false), 403],
    [(db) => (db.memberships.get('user-lan').active = false), 403],
    [(db) => (db.organizations.get('org-orbit').verified = false), 403],
    [(db) => db.revoked.add('sess-lan'), 401],
  ];
  for (const [revoke, status] of cases) {
    const world = authority();
    // The session check passed; the revocation lands before the transaction.
    const api = enterprise(world, {
      beforeWrite: () => world.change(() => revoke(world.db)),
    });
    const response = await api.invite();
    assert.equal(response.status, status);
    assert.equal(world.db.records.size, 0);
  }
});

test('the Node entry point gives the same decision', async () => {
  const world = authority();
  const { serveRecruitment } = enterprise(world);
  const ok = nodeResponse();
  await serveRecruitment(nodeRequest(invite()), ok);
  assert.equal(ok.status, 201);
  const crossSite = nodeResponse();
  await serveRecruitment(
    nodeRequest(invite('lan.data'), { 'sec-fetch-site': 'cross-site' }),
    crossSite,
  );
  assert.equal(crossSite.status, 401);
});

test('a failing session or membership source answers 503', async () => {
  for (const broken of ['verifySession', 'readAccess']) {
    const world = authority();
    world.auth[broken] = async () => {
      throw new Error('source down');
    };
    const api = enterprise(world);
    assert.equal((await api.invite()).status, 503);
    assert.equal((await api.search()).status, 503);
    assert.equal(world.db.records.size, 0);
  }
});

test('the access decision itself', () => {
  const now = Date.now();
  const binding = {
    sessionId: 'sess-lan',
    subjectId: 'user-lan',
    expiresAt: now + 1_000,
  };
  const access = (changes = {}) => ({
    session: {
      sessionId: 'sess-lan',
      subjectId: 'user-lan',
      organizationId: 'org-orbit',
      active: true,
      expiresAt: now + HOUR,
      ...changes.session,
    },
    organization: {
      id: 'org-orbit',
      side: 'enterprise',
      verified: true,
      ...changes.organization,
    },
    membership: {
      organizationId: 'org-orbit',
      subjectId: 'user-lan',
      active: true,
      canCoordinate: false,
      canInviteCandidates: true,
      ...changes.membership,
    },
    partners: [],
  });
  assert.deepEqual(
    memberFromAccess(binding, access(), 'canInviteCandidates', now),
    {
      sessionId: 'sess-lan',
      subject: 'user-lan',
      organization: 'org-orbit',
      side: 'enterprise',
      verified: true,
      expiresAt: now + 1_000,
      authorized: true,
    },
  );
  assert.throws(() =>
    memberFromAccess(binding, access(), 'canCoordinate', now),
  );
  for (const value of [null, undefined, {}])
    assert.equal(
      memberFromAccess(binding, value, 'canInviteCandidates', now),
      null,
    );
  for (const changes of [
    { session: { active: false } },
    { session: { sessionId: 'sess-other' } },
    { session: { subjectId: 'user-other' } },
    { session: { expiresAt: now } },
  ])
    assert.equal(
      memberFromAccess(binding, access(changes), 'canInviteCandidates', now),
      null,
    );
  assert.equal(
    memberFromAccess(
      { ...binding, expiresAt: now },
      access(),
      'canInviteCandidates',
      now,
    ),
    null,
  );
  assert.equal(
    memberFromAccess(
      { ...binding, subjectId: 'người dùng' },
      access(),
      'canInviteCandidates',
      now,
    ),
    null,
  );
  for (const changes of [
    { membership: { canInviteCandidates: 1 } },
    { membership: { active: 'true' } },
    { membership: { subjectId: 'user-other' } },
    { membership: { organizationId: 'org-other' } },
    { organization: { verified: 1 } },
    { organization: { id: 'org-other' } },
    { organization: { side: 'organizer' } },
    { session: { organizationId: 'org-other' } },
  ]) {
    const member = memberFromAccess(
      binding,
      access(changes),
      'canInviteCandidates',
      now,
    );
    assert.equal(member.authorized, false, JSON.stringify(changes));
    assert.equal(member.organization, '');
    assert.equal(member.side, '');
  }
  // Searching needs its own flag.
  assert.equal(
    memberFromAccess(binding, access(), 'canSearchTalent', now).authorized,
    false,
  );
});

// A copy of `value` without `key`.
const without = (value, key) =>
  Object.fromEntries(Object.entries(value).filter(([name]) => name !== key));

// One organization of each side, with every flag, for the newer slices.
function sides(now) {
  const snapshot = (side, verified, flags) => ({
    session: {
      sessionId: 'sess-x',
      subjectId: 'user-x',
      organizationId: 'org-x',
      active: true,
      expiresAt: now + HOUR,
    },
    organization: { id: 'org-x', side, verified },
    membership: {
      organizationId: 'org-x',
      subjectId: 'user-x',
      active: true,
      canCoordinate: false,
      ...flags,
    },
    partners: [],
  });
  const all = {
    canSearchTalent: true,
    canInviteCandidates: true,
    canPromoteContests: true,
    canManageSponsorship: true,
    canRequestVerification: true,
  };
  return { snapshot, all };
}

test('promotions, sponsorship and verification have their own flags', () => {
  const now = Date.now();
  const binding = {
    sessionId: 'sess-x',
    subjectId: 'user-x',
    expiresAt: now + HOUR,
  };
  const { snapshot, all } = sides(now);
  const decide = (side, verified, capability, flags = all) =>
    memberFromAccess(binding, snapshot(side, verified, flags), capability, now);

  // Promotions: approved organizers only.
  assert.equal(
    decide('organizer', true, 'canPromoteContests').side,
    'organizer',
  );
  assert.equal(
    decide('organizer', true, 'canPromoteContests').authorized,
    true,
  );
  assert.equal(
    decide('enterprise', true, 'canPromoteContests').authorized,
    false,
  );
  assert.equal(
    decide('organizer', false, 'canPromoteContests').authorized,
    false,
  );
  // Sponsorship: approved organizations of either side, with their side.
  for (const side of ['organizer', 'enterprise']) {
    const member = decide(side, true, 'canManageSponsorship');
    assert.equal(member.authorized, true);
    assert.equal(member.side, side);
    assert.equal(decide(side, false, 'canManageSponsorship').authorized, false);
  }
  // Verification: the one flag that works before approval.
  const pending = decide('enterprise', false, 'canRequestVerification');
  assert.equal(pending.authorized, true);
  assert.equal(pending.verified, false);
  assert.equal(
    decide('organizer', true, 'canRequestVerification').verified,
    true,
  );
  // No flag, no access, whatever the other flags say.
  for (const capability of Object.keys(CAPABILITIES)) {
    const others = without(all, capability);
    for (const side of ['organizer', 'enterprise'])
      assert.equal(
        decide(side, true, capability, others).authorized,
        false,
        capability,
      );
  }
  assert.equal(
    decide('sponsor', true, 'canManageSponsorship').authorized,
    false,
  );
});

test('the transaction guard re-decides access inside the store', () => {
  const now = Date.now();
  const { snapshot, all } = sides(now);
  const identity = {
    sessionId: 'sess-x',
    subject: 'user-x',
    organization: 'org-x',
    side: 'organizer',
    expiresAt: now + HOUR,
  };
  assert.throws(() => transactionGuard(identity, 'canCoordinate'), TypeError);
  for (const broken of [{}, { sessionId: 'sess-x' }, { subject: 'user-x' }])
    assert.equal(transactionGuard(broken, 'canPromoteContests'), null);

  const guard = transactionGuard(identity, 'canPromoteContests');
  assert.deepEqual(guard.key, { sessionId: 'sess-x', subjectId: 'user-x' });
  guard.check(snapshot('organizer', true, all), now);
  const failure = new Error('database down');
  assert.equal(guard.settle(failure), failure);

  // No snapshot at all: a store fault (503), not a refusal.
  assert.throws(
    () => guard.check(undefined, now),
    (error) => !(error instanceof AccessRefused),
  );
  assert.equal(guard.settle(failure), failure);

  const refusals = [
    [null, 401],
    [snapshot('organizer', true, { ...all, canPromoteContests: false }), 403],
    [snapshot('organizer', false, all), 403],
    [snapshot('enterprise', true, all), 403],
  ];
  for (const [access, status] of refusals) {
    assert.throws(
      () => guard.check(access, now),
      (error) => error instanceof AccessRefused && error.status === status,
    );
    const settled = guard.settle(new Error('wrapped by the store'));
    assert.ok(settled instanceof AccessRefused);
    assert.equal(settled.status, status);
  }
  // Expired by the store clock.
  assert.throws(
    () => guard.check(snapshot('organizer', true, all), now + 2 * HOUR),
    (error) => error.status === 401,
  );
  // A later attempt that passes clears the earlier refusal.
  guard.check(snapshot('organizer', true, all), now);
  assert.equal(guard.settle(failure), failure);

  // Two-sided flags must match the identity's side; one-sided flags need none.
  const sponsor = transactionGuard(identity, 'canManageSponsorship');
  assert.throws(
    () => sponsor.check(snapshot('enterprise', true, all), now),
    (error) => error.status === 403,
  );
  const noSide = without(identity, 'side');
  assert.throws(
    () =>
      transactionGuard(noSide, 'canManageSponsorship').check(
        snapshot('organizer', true, all),
        now,
      ),
    (error) => error.status === 403,
  );
  transactionGuard(noSide, 'canPromoteContests').check(
    snapshot('organizer', true, all),
    now,
  );
});
