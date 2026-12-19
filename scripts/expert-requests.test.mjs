import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from 'node:worker_threads';
import { POST } from '../api/expert-requests.mjs';
import { sqliteExpertStore } from '../server/expert-sqlite.mjs';
import { createServer } from '../server/serve.mjs';
import { expertFixture, origin } from './expert-fixture.mjs';

async function start(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}/api/expert-requests`;
}

function client(url, sessions) {
  const post = (session, body, headers) => {
    const displayed = sessions?.get(session)?.session;
    if (['propose', 'confirm', 'decline'].includes(body.action)) {
      body = {
        expectedOrganization: displayed?.organizationId,
        expectedSubject: displayed?.subjectId,
        ...body,
      };
    }
    return fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin,
        cookie: `session=${session}`,
        ...headers,
      },
      body: JSON.stringify(body),
    });
  };
  async function send(session, body, status = 200) {
    const response = await post(session, body);
    assert.equal(response.status, status, `${session} / ${body.action}`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const payload = await response.json();
    if (status >= 400)
      assert.deepEqual(payload, {
        error: status === 503 ? 'unavailable' : 'rejected',
      });
    assert.doesNotMatch(
      JSON.stringify(payload),
      /sessionId|sid-|assignees|coordinatorId|cookie|submissionId/,
    );
    return payload;
  }
  return { url, post, send };
}

const day = (offset) =>
  new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const create = {
  action: 'create',
  submissionId: '0085e769-af60-42eb-a281-708dc92b7ab1',
  expectedOrganizer: 'org-1',
  expectedSubject: 'user-a',
  event: 'Test contest',
  role: 'mentor',
  skills: 'SQL',
  deadline: day(5),
  enterpriseId: 'biz-1',
};
const list = { action: 'list' };
const change = ({ id, version }, action, fields) => ({
  id,
  version,
  action,
  ...fields,
});
const propose = (request, slot = `${day(3)}T10:00`) =>
  change(request, 'propose', { slot, expert: 'Mentor A' });

if (!isMainThread) {
  const server = createServer(expertFixture(workerData.path));
  parentPort.postMessage(await start(server));
  await once(parentPort, 'message');
  server.close();
} else {
  const dir = mkdtempSync(join(tmpdir(), 'expert-requests-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  let index = 0;
  const dbFile = () => join(dir, `requests-${++index}.sqlite`);
  async function listen(t, options = expertFixture(dbFile())) {
    const server = createServer(options);
    const url = await start(server);
    t.after(() => new Promise((resolve) => server.close(resolve)));
    return client(url, options.sessions);
  }

  test('expert scheduling fails closed without both a working verifier and a store', async (t) => {
    const serverless = await POST();
    assert.equal(serverless.status, 503);
    assert.equal(serverless.headers.get('cache-control'), 'no-store');
    const { auth, store } = expertFixture(dbFile());
    const legacy = sqliteExpertStore(dbFile());
    const verifyOrganization = () => ({ authenticated: true, verified: true });
    const unavailable = async () => {
      throw new Error('Test verifier offline');
    };
    for (const options of [
      {},
      { auth },
      { store },
      { verifyOrganization, store },
      { verifyOrganization, store: legacy },
      { auth, store: legacy },
      { auth, store: { ...store, createInTransaction: undefined } },
      { auth, store: { ...store, updateInTransaction: undefined } },
      { auth: { ...auth, verifySession: undefined }, store },
      { auth: { ...auth, readAccess: undefined }, store },
      { auth: { ...auth, verifySession: unavailable }, store },
      { auth: { ...auth, readAccess: unavailable }, store },
      expertFixture(join(dir, 'missing-directory', 'db.sqlite')),
    ]) {
      const { send } = await listen(t, options);
      await send('org', list, 503);
      await send('org', create, 503);
    }
  });

  test('an adapter omitting transactional access or a commit guard cannot return success', async (t) => {
    for (const omit of ['snapshot', 'guard']) {
      const { auth, store } = expertFixture(dbFile());
      store.createInTransaction = (key, draft, submission, authorize) => {
        authorize(omit === 'snapshot' ? undefined : auth.readAccess(key));
        return draft;
      };
      const { send } = await listen(t, { auth, store });
      await send('org', create, 503);
    }
  });

  test('expert requests require a verified, entitled session and an approved partner', async (t) => {
    const { send, post } = await listen(t);
    await send('missing', list, 401);
    await send('guest', create, 401);
    await send('pending', create, 403);
    await send('restricted', list, 403);
    await send('biz', create, 403);
    await send('org', { ...create, enterpriseId: 'biz-2' }, 403);
    await send(
      'org',
      { ...create, verified: true, canCoordinate: true, sessionId: 'sid-org' },
      400,
    );
    const spoof = await post('pending', { ...create, verified: true });
    assert.ok([400, 403].includes(spoof.status));
    const forged = await post('missing', create, {
      'x-user': 'org-1',
      'x-verified': 'true',
    });
    assert.equal(forged.status, 401);
    assert.deepEqual((await send('org', list)).requests, []);
  });

  test('expert requests reject unsafe transport, malformed data and impossible deadlines', async (t) => {
    const { url, post, send } = await listen(t);
    assert.equal((await fetch(url)).status, 405);
    for (const headers of [
      { origin: 'null' },
      {
        origin: 'https://different.test',
        'x-forwarded-host': new URL(origin).host,
      },
      { cookie: 'session=org; session=biz' },
    ])
      assert.equal((await post('org', create, headers)).status, 401);
    assert.equal(
      (await post('org', create, { 'sec-fetch-site': 'cross-site' })).status,
      403,
    );
    assert.equal(
      (await post('org', create, { 'content-type': 'text/plain' })).status,
      415,
    );
    await send('org', { ...create, skills: 'x'.repeat(9000) }, 413);
    for (const fields of [
      { event: '   ' },
      { role: 'admin' },
      { deadline: day(-2) },
      { deadline: day(3).slice(0, 4) + '-02-31' },
      { deadline: day(5) + 'T05:00' },
    ])
      await send('org', { ...create, ...fields }, 400);
    assert.deepEqual((await send('org', list)).requests, []);
  });

  test('both participants can reopen a request from SQLite, unrelated organizations cannot see or change it', async (t) => {
    const path = dbFile();
    const { send } = await listen(t, expertFixture(path));
    const { request } = await send('org', create, 201);
    assert.equal(request.status, 'open');
    assert.equal(request.side, 'organizer');
    const second = await listen(t, expertFixture(path));
    const view = { action: 'view', id: request.id };
    const { requests } = await second.send('biz', list);
    assert.deepEqual(
      requests.map((r) => r.id),
      [request.id],
    );
    assert.equal((await second.send('biz', view)).request.side, 'enterprise');
    assert.deepEqual((await second.send('other', list)).requests, []);
    await second.send('other', view, 404);
    await second.send('other', propose(request), 404);
    await send(
      'org',
      change(request, 'propose', { slot: `${day(2)}T11:00` }),
      403,
    );
    await send('org', change(request, 'confirm'), 409);
    for (const slot of [
      `${day(6)}T00:00`,
      `${day(-2)}T11:00`,
      `${day(2)}T25:00`,
    ])
      await second.send('biz', propose(request, slot), 400);
    assert.deepEqual((await send('org', view)).request, request);
  });

  test('other coordinators in either participating organization cannot access the request', async (t) => {
    const { send } = await listen(t);
    const { request } = await send('org', create, 201);
    const view = { action: 'view', id: request.id };
    for (const peer of ['org-peer', 'biz-peer']) {
      assert.deepEqual((await send(peer, list)).requests, []);
      await send(peer, view, 404);
      await send(peer, change(request, 'decline'), 404);
    }
    assert.deepEqual((await send('org', view)).request, request);
    for (const session of ['org', 'biz']) {
      const result = await send(session, list);
      assert.equal(result.requests.length, 1);
      assert.doesNotMatch(
        JSON.stringify([request, result.requests, result.partners]),
        /user-[abcd]/,
      );
    }
  });

  test('the body cannot assign a coordinator or an organization role', async (t) => {
    const { send } = await listen(t);
    await send('org-peer', create, 409);
    await send('org', { ...create, coordinatorId: 'user-d' }, 400);
    await send('org', { ...create, side: 'enterprise' }, 400);
    const { request } = await send('org', create, 201);
    await send('biz', { ...propose(request), role: 'organizer' }, 400);
    await send('biz', { ...propose(request), subjectId: 'user-c' }, 400);
    assert.deepEqual(
      (await send('org', { action: 'view', id: request.id })).request,
      request,
    );
  });

  test('invalid or expired sessions cannot list or submit requests', async (t) => {
    const { send } = await listen(t);
    for (const session of ['invalid', 'expired']) {
      await send(session, list, 401);
      await send(session, create, 401);
    }
    assert.deepEqual((await send('org', list)).requests, []);
  });

  test('revoking a coordinator stops an already open session on its next request', async (t) => {
    const options = expertFixture(dbFile());
    const { send } = await listen(t, options);
    const { request } = await send('org', create, 201);
    const view = { action: 'view', id: request.id };
    await send('biz', view);
    options.sessions.get('biz').membership.canCoordinate = false;
    await send('biz', list, 403);
    await send('biz', view, 403);
    await send('biz', propose(request), 403);
    assert.deepEqual((await send('org', view)).request, request);
  });

  test('a new time invalidates prior consent and only two confirmations close the schedule', async (t) => {
    const { send } = await listen(t);
    const { request } = await send('org', create, 201);
    const { request: first } = await send('biz', propose(request));
    assert.equal(first.status, 'proposed');
    const { request: partial } = await send('biz', change(first, 'confirm'));
    assert.equal(partial.status, 'proposed');
    assert.equal(partial.enterpriseConfirmed, true);
    await send('biz', change(partial, 'confirm'), 409);
    await send('org', propose(partial, `${day(4)}T10:00`), 400);
    const slot = `${create.deadline}T23:59`;
    const { request: counter } = await send(
      'org',
      change(partial, 'propose', { slot }),
    );
    assert.equal(counter.expert, first.expert);
    assert.equal(counter.slot, slot);
    assert.equal(counter.organizerConfirmed, false);
    assert.equal(counter.enterpriseConfirmed, false);
    await send('org', change(partial, 'confirm'), 409);
    const { request: accepted } = await send('org', change(counter, 'confirm'));
    assert.equal(accepted.status, 'proposed');
    const { request: final } = await send('biz', change(accepted, 'confirm'));
    assert.equal(final.status, 'confirmed');
    assert.equal(final.slot, slot);
    await send('org', change(final, 'decline'), 409);
    await send('biz', propose(final), 409);
  });

  test('confirmation closes at the slot and pending requests expire at Hanoi midnight', async (t) => {
    let now = Date.parse('2030-04-01T16:58:00Z');
    t.mock.method(Date, 'now', () => now);
    const { send } = await listen(t);
    const { request } = await send(
      'org',
      { ...create, deadline: '2030-04-01' },
      201,
    );
    const { request: pending } = await send(
      'biz',
      propose(request, '2030-04-01T23:59'),
    );
    now += 60000;
    await send('org', change(pending, 'confirm'), 409);
    now += 60000;
    const { requests } = await send('biz', list);
    assert.equal(requests[0].status, 'expired');
    await send('org', change(pending, 'decline'), 409);
  });

  test('identical retries recover one request, changed input and revoked partnerships fail closed', async (t) => {
    const { send } = await listen(t);
    await send('org', { ...create, expectedOrganizer: 'another-org' }, 409);
    const { request } = await send('org', create, 201);
    const retry = await send('org', create, 200);
    assert.equal(retry.request.id, request.id);
    await send('org', { ...create, event: 'Changed' }, 409);
    assert.equal((await send('org', list)).requests.length, 1);
    assert.deepEqual((await send('revoked', list)).requests, []);
    await send('revoked', { action: 'view', id: request.id }, 404);
    await send('revoked', propose(request), 404);
  });

  test('a switched tab cannot propose, confirm or decline for another actor', async (t) => {
    const { send } = await listen(t);
    const { request } = await send('org', create, 201);
    const { request: pending } = await send('biz', propose(request));
    for (const action of ['propose', 'confirm', 'decline']) {
      const mutation =
        action === 'propose'
          ? propose(pending, day(2) + 'T09:00')
          : change(pending, action);
      for (const stale of [
        { expectedOrganization: 'org-1' },
        { expectedSubject: 'user-a' },
        { expectedOrganization: undefined, expectedSubject: undefined },
      ])
        await send('biz', { ...mutation, ...stale }, 409);
    }
    assert.deepEqual(
      (await send('biz', { action: 'view', id: pending.id })).request,
      pending,
    );
  });

  test('two organizers with the same partner and submission key stay isolated', async (t) => {
    const { send } = await listen(t);
    const { request: first } = await send('org', create, 201);
    await send('org2', create, 409);
    const { request: second } = await send(
      'org2',
      {
        ...create,
        expectedOrganizer: 'org-2',
        expectedSubject: 'user-e',
        event: 'Separate contest',
      },
      201,
    );
    assert.notEqual(first.id, second.id);
    for (const [name, own, other] of [
      ['org', first, second],
      ['org2', second, first],
    ]) {
      assert.deepEqual((await send(name, list)).requests, [own]);
      await send(name, { action: 'view', id: other.id }, 404);
      await send(name, change(other, 'decline'), 404);
    }
    assert.equal((await send('biz', list)).requests.length, 2);
  });

  function persisted(path) {
    const db = new DatabaseSync(path, { readOnly: true });
    try {
      return db
        .prepare('SELECT data FROM expert_requests ORDER BY id')
        .all()
        .map(({ data }) => JSON.parse(data));
    } finally {
      db.close();
    }
  }

  // The request DB is real. The separate in-memory grants cannot prove isolation
  // against a concurrent revocation in a production authorization store.
  for (const [kind, revoke, status] of [
    [
      'session',
      (a) => {
        a.session.active = false;
      },
      401,
    ],
    [
      'membership',
      (a) => {
        a.membership.active = false;
      },
      403,
    ],
    [
      'partnership',
      (a) => {
        a.partners[0].incoming.active = false;
      },
      403,
    ],
    [
      'assignee',
      (a) => {
        a.partners[0].membership.subjectId =
          a.partners[0].incoming.coordinatorId = 'new-person';
      },
      403,
    ],
  ]) {
    for (const operation of ['create', 'retry', 'update']) {
      for (const [phase, readNumber] of [
        ['write callback', 2],
        ['COMMIT preparation', 3],
      ]) {
        test(`fixture: ${kind} revoked at ${phase} for ${operation} leaves SQLite unchanged`, async (t) => {
          const path = dbFile();
          const { auth, store, sessions } = expertFixture(path);
          const { send } = await listen(t, { auth, store, sessions });
          const update = operation === 'update';
          const name = update ? 'biz' : 'org';
          const { request } =
            operation === 'create'
              ? await send('org', list)
              : await send('org', create, 201);
          const before = persisted(path);
          const read = auth.readAccess;
          const keys = [];
          auth.readAccess = (key) => {
            keys.push({ ...key });
            if (keys.length === readNumber) {
              const db = new DatabaseSync(path, { timeout: 0 });
              try {
                assert.throws(() => db.exec('BEGIN IMMEDIATE'), /locked/);
              } finally {
                db.close();
              }
              revoke(sessions.get(name));
            }
            return read(key);
          };
          const denied =
            update &&
            readNumber === 2 &&
            status === 403 &&
            kind !== 'membership'
              ? 404
              : status;
          await send(name, update ? propose(request) : create, denied);
          const { sessionId, subjectId } = sessions.get(name).session;
          assert.deepEqual(
            keys,
            Array(readNumber).fill({ sessionId, subjectId }),
          );
          assert.deepEqual(persisted(path), before);
        });
      }
    }
  }

  for (const operation of ['create', 'update']) {
    for (const boundary of ['at', 'after']) {
      test(`expiry ${boundary} SQLite COMMIT for ${operation}: verify durable result independently of 401`, async (t) => {
        const path = dbFile();
        const options = expertFixture(path);
        const { send } = await listen(t, options);
        const update = operation === 'update';
        const { request } = update
          ? await send('org', create, 201)
          : await send('org', list);
        const before = persisted(path);
        const name = update ? 'biz' : 'org';
        let now = Date.now();
        const expiry = now + 1000;
        options.sessions.get(name).session.expiresAt = expiry;
        t.mock.method(Date, 'now', () => now);
        const exec = DatabaseSync.prototype.exec;
        let attempts = 0;
        t.mock.method(DatabaseSync.prototype, 'exec', function (sql) {
          if (sql !== 'COMMIT') return exec.call(this, sql);
          attempts++;
          if (boundary === 'at') now = expiry;
          const result = exec.call(this, sql);
          now = expiry;
          return result;
        });
        await send(name, update ? propose(request) : create, 401);
        assert.equal(attempts, 1);
        const after = persisted(path);
        if (boundary === 'at') assert.deepEqual(after, before);
        else {
          assert.equal(after.length, 1);
          assert.equal(after[0].version, update ? 2 : 1);
          assert.equal(after[0].status, update ? 'proposed' : 'open');
          assert.doesNotMatch(JSON.stringify(after), /sessionId|sid-|cookie/);
          // Reconcile from a fresh fixture against the same database.
          const fresh = await listen(t, expertFixture(path));
          const { requests } = await fresh.send(name, list);
          assert.equal(requests[0].id, after[0].id);
          if (update) await fresh.send(name, propose(request), 409);
          else {
            const retry = await fresh.send(name, create);
            assert.equal(retry.created, false);
            assert.equal(retry.request.id, after[0].id);
          }
          assert.deepEqual(persisted(path), after);
        }
      });
    }
  }

  test('a reader blocking SQLite COMMIT rolls back the insert and releases the retry key', async (t) => {
    const path = dbFile();
    const { send } = await listen(t, expertFixture(path));
    await send('org', list);
    const reader = new DatabaseSync(path, { readOnly: true });
    const exec = DatabaseSync.prototype.exec;
    let commitError;
    t.mock.method(DatabaseSync.prototype, 'exec', function (sql) {
      try {
        return exec.call(this, sql);
      } catch (error) {
        if (sql === 'COMMIT') commitError = error;
        throw error;
      }
    });
    try {
      reader.exec('BEGIN');
      reader.prepare('SELECT data FROM expert_requests').all();
      await send('org', create, 503);
      assert.match(commitError?.message, /locked/);
    } finally {
      reader.close();
    }
    assert.deepEqual(persisted(path), []);
    const { request } = await send('org', create, 201);
    assert.deepEqual(
      persisted(path).map((row) => row.id),
      [request.id],
    );
  });

  test('a storage fault after UPDATE rolls back the entire transaction', async (t) => {
    const path = dbFile();
    const { send } = await listen(t, expertFixture(path));
    const { request } = await send('org', create, 201);
    const db = new DatabaseSync(path);
    try {
      db.exec(`CREATE TRIGGER reject_write AFTER UPDATE ON expert_requests
        BEGIN SELECT RAISE(FAIL, 'test write failure'); END;`);
      await send('biz', propose(request), 503);
      assert.deepEqual(
        (await send('org', { action: 'view', id: request.id })).request,
        request,
      );
      db.exec('DROP TRIGGER reject_write');
      await send('biz', propose(request));
    } finally {
      db.close();
    }
  });

  test('concurrent creates deduplicate, concurrent updates have one winner and a declined request stays closed', async (t) => {
    const path = dbFile();
    const options = expertFixture(path);
    const { send, post } = await listen(t, options);
    const worker = new Worker(import.meta.filename, { workerData: { path } });
    t.after(async () => {
      if (worker.threadId === -1) return;
      worker.postMessage('close');
      await once(worker, 'exit');
    });
    const [url] = await once(worker, 'message');
    const other = client(url, options.sessions);
    const created = await Promise.all([
      post('org', create),
      other.post('org', create),
    ]);
    assert.deepEqual(created.map((r) => r.status).sort(), [200, 201]);
    const [{ request }, retry] = await Promise.all(
      created.map((r) => r.json()),
    );
    assert.equal(retry.request.id, request.id);
    assert.equal(persisted(path).length, 1);
    const results = await Promise.all([
      post('biz', propose(request)),
      other.post('biz', propose(request, `${day(3)}T12:00`)),
    ]);
    assert.deepEqual(
      results.map((response) => response.status).sort(),
      [200, 409],
    );
    const { request: latest } = await send('org', {
      action: 'view',
      id: request.id,
    });
    const winner = await results.find((response) => response.ok).json();
    assert.equal(latest.slot, winner.request.slot);
    assert.equal(latest.version, winner.request.version);
    const { request: declined } = await send('org', change(latest, 'decline'));
    assert.equal(declined.status, 'declined');
    await send('biz', change(declined, 'confirm'), 409);
    await send('biz', propose(declined), 409);
  });
}
