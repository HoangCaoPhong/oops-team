import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOrganizationVerifier } from '../server/b2b-auth.mjs';

const origin = 'https://app.example.test';
const cookieName = '__Host-test';
const request = (headers = {}) => ({
  method: 'POST',
  headers: {
    origin,
    cookie: 'other=unused; __Host-test=fake-a',
    'sec-fetch-site': 'same-origin',
    ...headers,
  },
});

function member(id, side, subjectId) {
  return {
    organization: { id, name: 'Test ' + id, side, verified: true },
    membership: {
      organizationId: id,
      subjectId,
      active: true,
      canCoordinate: true,
    },
  };
}

function link(organizationId, partnerId, coordinatorId) {
  return { organizationId, partnerId, coordinatorId, active: true };
}

function fixture() {
  const proof = {
    authenticated: true,
    sessionId: 's1',
    subjectId: 'alice',
    expiresAt: Date.now() + 60_000,
  };
  const partner = {
    ...member('b', 'enterprise', 'bob'),
    outgoing: link('a', 'b', 'alice'),
    incoming: link('b', 'a', 'bob'),
  };
  const access = {
    session: {
      sessionId: 's1',
      subjectId: 'alice',
      organizationId: 'a',
      active: true,
      expiresAt: proof.expiresAt - 1000,
    },
    ...member('a', 'organizer', 'alice'),
    partners: [partner],
  };
  const options = {
    origin,
    cookieName,
    verifySession: async (value) => (value === 'fake-a' ? proof : null),
    readAccess: async (key) => {
      assert.deepEqual(key, { sessionId: 's1', subjectId: 'alice' });
      return access;
    },
  };
  return {
    proof,
    access,
    partner,
    options,
    verify: createOrganizationVerifier(options),
  };
}

test('no implicit provider, datastore, cookie or trusted origin', () => {
  const { options } = fixture();
  assert.equal(createOrganizationVerifier(), null);
  for (const key of Object.keys(options)) {
    assert.equal(
      createOrganizationVerifier({ ...options, [key]: undefined }),
      null,
    );
  }
  for (const invalid of [
    '*',
    'null',
    'http://app.example.test',
    origin + '/path',
    'https://*.example.test',
  ]) {
    assert.equal(
      createOrganizationVerifier({ ...options, origin: invalid }),
      null,
    );
  }
  assert.equal(
    createOrganizationVerifier({ ...options, cookieName: 'a=b' }),
    null,
  );
});

test('only one unambiguous cookie on same-origin POST reaches the provider', async () => {
  const { options } = fixture();
  const verify = createOrganizationVerifier({
    ...options,
    verifySession() {
      throw new Error('unexpected lookup');
    },
  });
  for (const headers of [
    { origin: undefined },
    { origin: 'null' },
    { origin: origin + '.invalid' },
    {
      origin: 'https://elsewhere.test',
      host: 'elsewhere.test',
      'x-forwarded-host': 'elsewhere.test',
    },
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
    { cookie: undefined, authorization: 'Bearer fake-a' },
    { cookie: 'x__Host-test=fake-a' },
    { cookie: '__Host-test=' },
    { cookie: '__Host-test=fake-a; __Host-test=fake-a' },
    { cookie: '__Host-test =fake-b; __Host-test=fake-a' },
    { cookie: '__Host-test=fake-a,other' },
    { cookie: ['__Host-test=fake-a'] },
  ])
    assert.equal(await verify(request(headers)), null);
  assert.equal(await verify({ ...request(), method: 'GET' }), null);
});

test('only the server binding determines tenant, subject, side and permissions', async () => {
  const { proof, access, verify } = fixture();
  Object.assign(proof, {
    side: 'enterprise',
    organizationId: 'b',
    partners: [],
  });
  const req = request({
    'x-user': 'bob',
    'x-organization': 'b',
    'x-role': 'enterprise',
  });
  req.url = '/api/expert-requests?organizationId=b';
  req.body = { subjectId: 'bob', id: 'b', side: 'enterprise' };
  assert.deepEqual(await verify(req), {
    authenticated: true,
    sessionId: proof.sessionId,
    subjectId: 'alice',
    expiresAt: access.session.expiresAt,
    verified: true,
    canCoordinate: true,
    id: 'a',
    side: 'organizer',
    partners: [{ id: 'b', name: 'Test b', coordinatorId: 'bob' }],
  });
  proof.expiresAt = access.session.expiresAt - 500;
  assert.equal((await verify(req)).expiresAt, proof.expiresAt);
  access.membership.canCoordinate = false;
  req.body.canCoordinate = proof.canCoordinate = true;
  assert.equal((await verify(req)).canCoordinate, false);
});

test('reject unverified, expired, mismatched or revoked sessions, even with the same cookie', async () => {
  for (const [key, value] of [
    ['authenticated', 'true'],
    ['authenticated', false],
    ['subjectId', ' '],
    ['sessionId', ''],
    ['expiresAt', Infinity],
    ['expiresAt', Date.now()],
  ]) {
    const { proof, verify } = fixture();
    assert.equal((await verify(request())).verified, true);
    proof[key] = value;
    assert.equal(await verify(request()), null);
  }
  for (const [key, value] of [
    ['active', false],
    ['active', 1],
    ['sessionId', 's2'],
    ['subjectId', 'bob'],
    ['expiresAt', 'never'],
    ['expiresAt', 1],
  ]) {
    const { access, verify } = fixture();
    assert.equal((await verify(request())).verified, true);
    access.session[key] = value;
    assert.equal(await verify(request()), null);
  }
  const { options, verify } = fixture();
  assert.equal(await verify(request({ cookie: '__Host-test=fake-b' })), null);
  const deleted = createOrganizationVerifier({
    ...options,
    readAccess: async () => null,
  });
  assert.equal(await deleted(request()), null);
});

test('expiry is exclusive, including while awaiting the datastore', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const { options, proof, access } = fixture();
  for (const earlier of [proof, access.session]) {
    proof.expiresAt = access.session.expiresAt = Date.now() + 100;
    earlier.expiresAt = Date.now() + 1;
    const verify = createOrganizationVerifier({
      ...options,
      async readAccess() {
        t.mock.timers.tick(1);
        return access;
      },
    });
    assert.equal(await verify(request()), null);
  }
});

test('never combine a verified user with a different organization or membership', async () => {
  for (const [table, key, value] of [
    ['session', 'organizationId', 'b'],
    ['organization', 'id', 'b'],
    ['organization', 'side', 'admin'],
    ['organization', 'verified', false],
    ['organization', 'verified', 'true'],
    ['membership', 'organizationId', 'b'],
    ['membership', 'subjectId', 'bob'],
    ['membership', 'active', false],
    ['membership', 'canCoordinate', 1],
    ['membership', 'canCoordinate', false],
  ]) {
    const { access, verify } = fixture();
    const req = request();
    assert.equal((await verify(req)).canCoordinate, true);
    access[table][key] = value;
    const denied = await verify(req);
    assert.equal(denied.canCoordinate, false);
    assert.equal(denied.partners, undefined);
  }
});

test('only current reciprocal assignments to a distinct approved peer survive', async () => {
  for (const [table, key, value] of [
    ['organization', 'verified', false],
    ['organization', 'side', 'organizer'],
    ['organization', 'name', 'bad\nname'],
    ['organization', 'id', 'a'],
    ['membership', 'active', false],
    ['membership', 'canCoordinate', false],
    ['membership', 'organizationId', 'c'],
    ['membership', 'subjectId', 'charlie'],
    ['incoming', 'active', false],
    ['incoming', 'organizationId', 'c'],
    ['incoming', 'partnerId', 'c'],
    ['incoming', 'coordinatorId', 'charlie'],
    ['outgoing', 'active', false],
    ['outgoing', 'partnerId', 'c'],
    ['outgoing', 'organizationId', 'c'],
    ['outgoing', 'coordinatorId', 'charlie'],
  ]) {
    const { verify, partner } = fixture();
    assert.equal((await verify(request())).partners.length, 1);
    partner[table][key] = value;
    assert.deepEqual((await verify(request())).partners, []);
  }
  const { verify, partner } = fixture();
  partner.membership.subjectId = partner.incoming.coordinatorId = 'alice';
  assert.deepEqual((await verify(request())).partners, []);
});

test('no arbitrary choice between multiple coordinators, no cross-request cache', async () => {
  const { access, partner, verify } = fixture();
  const other = structuredClone(partner);
  other.membership.subjectId = other.incoming.coordinatorId = 'charlie';
  access.partners.push(other);
  assert.deepEqual((await verify(request())).partners, []);
  access.partners = [other];
  assert.equal((await verify(request())).partners[0].coordinatorId, 'charlie');
});

test('provider or store failure cannot reuse a successful result or leak exception details', async () => {
  for (const key of ['verifySession', 'readAccess']) {
    const { options } = fixture();
    let available = true;
    const verify = createOrganizationVerifier({
      ...options,
      [key](input) {
        if (!available) throw new Error('sensitive adapter detail');
        return options[key](input);
      },
    });
    assert.equal((await verify(request())).verified, true);
    available = false;
    await assert.rejects(verify(request()), {
      message: 'Organization access unavailable',
    });
  }
});

test('conflicting active outgoing assignments also disqualify the pair', async () => {
  const { access, partner, verify } = fixture();
  const other = structuredClone(partner);
  other.outgoing.coordinatorId = 'charlie';
  for (const rows of [
    [partner, other],
    [other, partner],
    [partner, other, partner],
  ]) {
    access.partners = rows;
    assert.deepEqual((await verify(request())).partners, []);
  }
});

test('interleaved organizer and enterprise sessions never share access', async () => {
  const { options, access, proof, partner } = fixture();
  const second = { ...proof, sessionId: 's2', subjectId: 'bob' };
  const enterprise = {
    session: {
      ...access.session,
      sessionId: 's2',
      subjectId: 'bob',
      organizationId: 'b',
    },
    ...member('b', 'enterprise', 'bob'),
    partners: [
      {
        ...member('a', 'organizer', 'alice'),
        outgoing: partner.incoming,
        incoming: partner.outgoing,
      },
    ],
  };
  const pending = Promise.withResolvers();
  const verify = createOrganizationVerifier({
    ...options,
    verifySession: (value) =>
      value === 'fake-b' ? second : options.verifySession(value),
    readAccess: ({ sessionId }) =>
      sessionId === 's2' ? enterprise : pending.promise,
  });
  const first = verify(request());
  const peer = await verify(request({ cookie: '__Host-test=fake-b' }));
  assert.equal(peer.side, 'enterprise');
  assert.equal(peer.id, 'b');
  assert.deepEqual(peer.partners, [
    { id: 'a', name: 'Test a', coordinatorId: 'alice' },
  ]);
  pending.resolve(access);
  const actor = await first;
  assert.equal(actor.id, 'a');
  assert.equal(actor.subjectId, 'alice');
  assert.equal(actor.partners[0].coordinatorId, 'bob');
});
