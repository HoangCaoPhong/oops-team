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

// These test sessions exist only inside the injected verifier.
const organizer = {
  authenticated: true,
  verified: true,
  canCoordinate: true,
  id: 'org-1',
  subjectId: 'user-a',
  side: 'organizer',
  partners: [{ id: 'biz-1', name: 'Partner A', coordinatorId: 'user-b' }],
};
const enterprise = {
  ...organizer,
  side: 'enterprise',
  id: 'biz-1',
  subjectId: 'user-b',
  partners: [
    { id: 'org-1', name: 'Test organizer', coordinatorId: organizer.subjectId },
  ],
};
const sessions = new Map([
  ['session=org', organizer],
  ['session=biz', enterprise],
  ['session=org-peer', { ...organizer, subjectId: 'user-c' }],
  ['session=biz-peer', { ...enterprise, subjectId: 'user-d' }],
  ['session=invalid', { ...organizer, subjectId: '' }],
  ['session=expired', { ...organizer, expiresAt: 1 }],
  ['session=revoked', { ...enterprise, partners: [] }],
  ['session=other', { ...enterprise, id: 'biz-2' }],
  ['session=guest', { ...organizer, authenticated: false }],
  ['session=pending', { ...organizer, verified: false }],
  ['session=restricted', { ...organizer, canCoordinate: false }],
]);

const verifyOrganization = async (req) => {
  const actor = sessions.get(req.headers.cookie);
  return actor ? { expiresAt: Date.now() + 3600000, ...actor } : null;
};
const config = (path) => ({
  verifyOrganization,
  store: sqliteExpertStore(path),
});

async function start(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}/api/expert-requests`;
}

function client(url) {
  const post = (session, body, headers) =>
    fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `session=${session}`,
        ...headers,
      },
      body: JSON.stringify(body),
    });
  async function send(session, body, status = 200) {
    const response = await post(session, body);
    assert.equal(response.status, status, `${session} / ${body.action}`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response.json();
  }
  return { url, post, send };
}

const day = (offset) =>
  new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const create = {
  action: 'create',
  submissionId: '0085e769-af60-42eb-a281-708dc92b7ab1',
  expectedOrganizer: organizer.id,
  expectedSubject: organizer.subjectId,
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
  const server = createServer(config(workerData.path));
  parentPort.postMessage(await start(server));
  await once(parentPort, 'message');
  server.close();
} else {
  const dir = mkdtempSync(join(tmpdir(), 'expert-requests-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  let index = 0;
  const dbFile = () => join(dir, `requests-${++index}.sqlite`);
  async function listen(t, options = config(dbFile())) {
    const server = createServer(options);
    const url = await start(server);
    t.after(() => new Promise((resolve) => server.close(resolve)));
    return client(url);
  }

  test('expert scheduling fails closed without both a working verifier and a store', async (t) => {
    const serverless = await POST();
    assert.equal(serverless.status, 503);
    assert.equal(serverless.headers.get('cache-control'), 'no-store');
    const store = sqliteExpertStore(dbFile());
    const unavailable = async () => {
      throw new Error('Test verifier offline');
    };
    for (const options of [
      {},
      { verifyOrganization },
      { store },
      { store, verifyOrganization: unavailable },
      config(join(dir, 'missing-directory', 'db.sqlite')),
    ]) {
      const { send } = await listen(t, options);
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
    await send('org', { ...create, ...organizer }, 400);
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
    const { send } = await listen(t, config(path));
    const { request } = await send('org', create, 201);
    assert.equal(request.status, 'open');
    assert.equal(request.side, 'organizer');
    const second = await listen(t, config(path));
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
    let revoked = false;
    const { send } = await listen(t, {
      ...config(dbFile()),
      verifyOrganization: async (req) => {
        const actor = await verifyOrganization(req);
        return revoked && actor?.id === enterprise.id
          ? { ...actor, canCoordinate: false }
          : actor;
      },
    });
    const { request } = await send('org', create, 201);
    const view = { action: 'view', id: request.id };
    await send('biz', view);
    revoked = true;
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

  test('a storage fault after UPDATE rolls back the entire transaction', async (t) => {
    const path = dbFile();
    const { send } = await listen(t, config(path));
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

  test('concurrent updates have one winner and a declined request stays closed', async (t) => {
    const path = dbFile();
    const { send, post } = await listen(t, config(path));
    const { request } = await send('org', create, 201);
    const worker = new Worker(import.meta.filename, { workerData: { path } });
    t.after(async () => {
      if (worker.threadId === -1) return;
      worker.postMessage('close');
      await once(worker, 'exit');
    });
    const [url] = await once(worker, 'message');
    const other = client(url);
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
