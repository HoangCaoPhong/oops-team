// Server-side candidate search: closed by default, filters chosen by the
// recruiter, no ranking. Every profile and session below is fictional test data.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import { test } from 'node:test';
import { POST } from '../api/talent-search.mjs';
import {
  createTalentSearchHandlers,
  handleTalentSearchRequest,
  searchTerms,
  serveTalentSearch,
} from '../server/talent.mjs';

const fake = (handle, extra = {}) => ({
  handle,
  name: `Ứng viên giả ${handle}`,
  location: 'Hà Nội',
  skills: ['SQL'],
  results: [],
  openToRecruiters: true,
  ...extra,
});

const pool = [
  fake('fake.an', {
    skills: ['React', 'Node.js', 'Postgres'],
    results: [{ title: 'Demo Code Sprint', result: 'Winner', year: 2026 }],
  }),
  fake('fake.binh', {
    location: 'Hồ Chí Minh',
    skills: ['Figma', 'Illustration'],
  }),
  fake('fake.chi', { skills: ['C++', 'SQL'] }),
  fake('fake.dung', { skills: ['C#', 'SQL'] }),
  fake('fake.em', { skills: ['C', 'SQL'] }),
  fake('fake.giang', { location: 'Đà Nẵng', skills: ['Back-end', 'Postgres'] }),
];
const everyone = pool.map((p) => p.handle);

const member = (extra = {}) => ({
  authenticated: true,
  authorized: true,
  originVerified: true,
  subject: 'fake-recruiter-1',
  organization: 'fake-org-1',
  expiresAt: Date.now() + 60_000,
  ...extra,
});

function setup({ identity = member, records = pool, timeoutMs = 200 } = {}) {
  const calls = { verify: 0, list: [] };
  const handlers = createTalentSearchHandlers({
    enabled: true,
    verify: async () => {
      calls.verify++;
      return typeof identity === 'function' ? identity() : identity;
    },
    source: {
      list: async (scope) => {
        calls.list.push(scope);
        return typeof records === 'function' ? records(scope) : records;
      },
    },
    timeoutMs,
  });
  return { calls, ...handlers };
}

function request(body, { method = 'POST', type = 'application/json' } = {}) {
  const init = { method, headers: type ? { 'content-type': type } : {} };
  if (method === 'POST')
    init.body =
      typeof body === 'string' || body instanceof Uint8Array
        ? body
        : JSON.stringify(body);
  return new Request('https://origin.invalid/api/talent-search', init);
}

async function search(handlers, body, options) {
  const response = await handlers.handleTalentSearchRequest(
    request(body, options),
  );
  return {
    status: response.status,
    headers: response.headers,
    json: await response.json(),
  };
}

const handles = async (handlers, body) =>
  (await search(handlers, body)).json.candidates.map((c) => c.handle);

test('the shipped handlers stay closed and never touch the network', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('no network in this test');
  });
  for (const handler of [POST, handleTalentSearchRequest]) {
    const response = await handler(request({ query: 'SQL' }));
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), {
      error: 'Talent search unavailable',
    });
  }
  const get = await handleTalentSearchRequest(
    request(undefined, { method: 'GET' }),
  );
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  assert.equal(fetch.mock.callCount(), 0);
});

test('search opens only with enabled: true, a session check and a source', async () => {
  let touched = 0;
  const verify = () => {
    touched++;
    return member();
  };
  const source = {
    list: () => {
      touched++;
      return pool;
    },
  };
  for (const options of [
    { enabled: false, verify, source },
    { enabled: 'true', verify, source },
    { enabled: 1, verify, source },
    { enabled: true, source },
    { enabled: true, verify },
    { enabled: true, verify, source: {} },
    { enabled: true, verify: 'yes', source },
  ]) {
    const { status } = await search(createTalentSearchHandlers(options), {
      query: 'SQL',
    });
    assert.equal(status, 503, JSON.stringify(options));
  }
  assert.equal(touched, 0);
});

test('malformed requests are refused before any session or data access', async () => {
  const h = setup();
  const cases = [
    [{ query: 'SQL' }, { type: 'text/plain' }, 415],
    [{ query: 'SQL' }, { type: '' }, 415],
    [{ query: 'SQL' }, { type: 'application/json; charset=latin1' }, 415],
    ['{"query":', {}, 400],
    [new Uint8Array([0x7b, 0xff, 0x7d]), {}, 400],
    ['[]', {}, 400],
    ['null', {}, 400],
    ['"SQL"', {}, 400],
    [{ query: 'SQL', organization: 'fake-org-2' }, {}, 400],
    [{ query: 'SQL', sort: 'orank' }, {}, 400],
    [{ query: 7 }, {}, 400],
    [{ query: 'x'.repeat(101) }, {}, 400],
    [{ location: 1 }, {}, 400],
    [{ location: 'x'.repeat(81) }, {}, 400],
    [{ skills: 'SQL' }, {}, 400],
    [{ skills: [''] }, {}, 400],
    [{ skills: ['...'] }, {}, 400],
    [{ skills: [7] }, {}, 400],
    [{ skills: ['x'.repeat(41)] }, {}, 400],
    [{ anySkills: Array(11).fill('SQL') }, {}, 400],
    [{ page: 0 }, {}, 400],
    [{ page: 1.5 }, {}, 400],
    [{ page: '2' }, {}, 400],
    [{ page: 1001 }, {}, 400],
    [{ query: 'x'.repeat(9000) }, {}, 413],
  ];
  for (const [body, options, status] of cases)
    assert.equal(
      (await search(h, body, options)).status,
      status,
      String(body instanceof Uint8Array ? 'bytes' : JSON.stringify(body)),
    );
  assert.equal(h.calls.verify, 0);
  assert.equal(h.calls.list.length, 0);
});

test('only an unexpired, authorized session of an organization reaches the source', async () => {
  const cases = [
    [null, 401],
    [undefined, 401],
    [{}, 401],
    [member({ authenticated: false }), 401],
    [member({ authenticated: 'true' }), 401],
    [member({ expiresAt: Date.now() - 1 }), 401],
    [member({ expiresAt: String(Date.now() + 60_000) }), 401],
    [member({ subject: '' }), 401],
    [member({ subject: 'has space' }), 401],
    [member({ authorized: false }), 403],
    [member({ authorized: 'yes' }), 403],
    [member({ originVerified: false }), 403],
    [member({ organization: undefined }), 403],
    [member({ organization: 'x'.repeat(257) }), 403],
  ];
  for (const [identity, status] of cases) {
    const h = setup({ identity: () => identity });
    const res = await search(h, { query: 'SQL' });
    assert.equal(res.status, status, JSON.stringify(identity));
    assert.deepEqual(Object.keys(res.json), ['error']);
    assert.equal(h.calls.list.length, 0);
  }
});

test('an unavailable session check fails closed without details', async () => {
  for (const verify of [
    () => {
      throw new Error('secret-detail');
    },
    async () => {
      throw new Error('secret-detail');
    },
    () => new Promise(() => {}),
  ]) {
    let listed = 0;
    const h = createTalentSearchHandlers({
      enabled: true,
      verify,
      source: {
        list: () => {
          listed++;
          return pool;
        },
      },
      timeoutMs: 50,
    });
    const res = await search(h, { query: 'SQL' });
    assert.equal(res.status, 503);
    assert.doesNotMatch(JSON.stringify(res.json), /secret-detail/);
    assert.equal(listed, 0);
  }
});

test('the source sees only the organization from the verified session', async () => {
  const h = setup();
  assert.equal((await search(h, { query: 'SQL' })).status, 200);
  assert.equal(h.calls.list.length, 1);
  const [scope] = h.calls.list;
  assert.deepEqual(Object.keys(scope).sort(), ['organization', 'signal']);
  assert.equal(scope.organization, 'fake-org-1');
  assert.ok(scope.signal instanceof AbortSignal);
});

test('only opted-in, non-sample profiles appear, with public fields only', async () => {
  const records = [
    fake('fake.ok', {
      email: 'ok@example.invalid',
      school: 'Demo School',
      followers: 9,
      score: 99,
      contact: { email: 'ok@example.invalid', openToRecruiters: true },
      results: [
        {
          title: 'Demo Cup',
          result: 'Winner',
          year: 2026,
          verified: true,
          points: 100,
        },
        { title: ' ', result: 'Winner', year: 2026 },
        { title: 'Demo Cup 2', result: 'Finalist', year: '2025' },
        null,
      ],
    }),
    fake('fake.off', { openToRecruiters: false }),
    fake('fake.string', { openToRecruiters: 'true' }),
    fake('fake.missing', { openToRecruiters: undefined }),
    {
      ...fake('fake.nested'),
      openToRecruiters: undefined,
      contact: { openToRecruiters: true },
    },
    fake('fake.sample', { demo: true }),
    fake('fake.badskills', { skills: 'SQL' }),
    fake('has space'),
    fake('fake.noname', { name: '  ' }),
    null,
    'fake',
    42,
  ];
  const res = await search(setup({ records }), {});
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(res.json, {
    candidates: [
      {
        handle: 'fake.ok',
        name: 'Ứng viên giả fake.ok',
        location: 'Hà Nội',
        skills: ['SQL'],
        results: [{ title: 'Demo Cup', result: 'Winner', year: 2026 }],
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  });
});

test('a handle that appears twice in the source is withheld, whatever its consent', async () => {
  const records = [
    fake('fake.dup'),
    fake('fake.dup', { location: 'Huế' }),
    fake('fake.twin', { openToRecruiters: false }),
    fake('fake.twin'),
    fake('fake.sampletwin', { demo: true }),
    fake('fake.sampletwin'),
    fake('fake.case'),
    fake('FAKE.CASE'),
    fake('fake.solo'),
  ];
  assert.deepEqual(await handles(setup({ records }), {}), ['fake.solo']);
});

test('any sample marker hides a profile', async () => {
  const records = ['true', 1, 'yes', {}, null, true].map((demo, i) =>
    fake(`fake.sample${i}`, { demo }),
  );
  records.push(fake('fake.real', { demo: false }), fake('fake.plain'));
  assert.deepEqual(await handles(setup({ records }), {}), [
    'fake.plain',
    'fake.real',
  ]);
});

test('recruiter filters combine with AND and never guess', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('no network in this test');
  });
  const h = setup();
  const cases = [
    [{}, everyone],
    [{ query: '   ' }, everyone],
    [{ location: 'ha noi' }, ['fake.an', 'fake.chi', 'fake.dung', 'fake.em']],
    [{ location: ' HỒ CHÍ MINH ' }, ['fake.binh']],
    [{ location: 'Hà' }, []],
    [{ skills: ['sql'] }, ['fake.chi', 'fake.dung', 'fake.em']],
    [{ skills: ['C'] }, ['fake.em']],
    [{ skills: ['c++'] }, ['fake.chi']],
    [{ skills: ['C#', 'SQL'] }, ['fake.dung']],
    [{ skills: ['C#', 'React'] }, []],
    [{ skills: ['nodejs'] }, ['fake.an']],
    [{ skills: ['backend'] }, ['fake.giang']],
    [{ anySkills: ['React', 'Figma'] }, ['fake.an', 'fake.binh']],
    [{ query: 'node js' }, ['fake.an']],
    [{ query: 'NODE.JS react' }, ['fake.an']],
    [{ query: 'react figma' }, []],
    [{ query: 'back-end + postgres' }, ['fake.giang']],
    [{ query: 'da nang' }, ['fake.giang']],
    [{ query: 'code sprint' }, ['fake.an']],
    [{ query: 'C++' }, ['fake.chi']],
    [{ skills: ['C+'] }, []],
    [{ query: 'c' }, ['fake.em']],
    [{ query: '...' }, []],
    [
      { location: 'Hà Nội', anySkills: ['C', 'C#'], query: 'sql' },
      ['fake.dung', 'fake.em'],
    ],
  ];
  for (const [body, expected] of cases)
    assert.deepEqual(await handles(h, body), expected, JSON.stringify(body));
  assert.equal(fetch.mock.callCount(), 0);
});

test('results keep a neutral order by handle and carry no score', async () => {
  const res = await search(setup({ records: [...pool].reverse() }), {});
  assert.deepEqual(
    res.json.candidates.map((c) => c.handle),
    [...everyone].sort(),
  );
  for (const candidate of res.json.candidates)
    assert.deepEqual(Object.keys(candidate).sort(), [
      'handle',
      'location',
      'name',
      'results',
      'skills',
    ]);
});

test('pages have a fixed size', async () => {
  const many = Array.from({ length: 45 }, (_, i) =>
    fake(`fake.${String(i).padStart(2, '0')}`),
  );
  const h = setup({ records: many });
  const page = async (n) => (await search(h, { page: n })).json;
  assert.equal((await page(1)).candidates.length, 20);
  const third = await page(3);
  assert.deepEqual(
    third.candidates.map((c) => c.handle),
    ['fake.40', 'fake.41', 'fake.42', 'fake.43', 'fake.44'],
  );
  assert.equal(third.total, 45);
  assert.equal(third.pageSize, 20);
  assert.deepEqual((await page(4)).candidates, []);
});

test('an unavailable or malformed source fails closed without details', async () => {
  for (const records of [
    () => {
      throw new Error('db password=secret-detail');
    },
    () => Promise.reject(new Error('secret-detail')),
    () => new Promise(() => {}),
    () => ({ rows: pool }),
    () => null,
  ]) {
    const res = await search(setup({ records, timeoutMs: 50 }), {});
    assert.equal(res.status, 503);
    assert.deepEqual(res.json, { error: 'Candidate source unavailable' });
  }
});

test('a session that expires while the source answers is refused', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const h = setup({
    identity: () => member({ expiresAt: now + 1_000 }),
    records: () => {
      now += 2_000;
      return pool;
    },
  });
  const res = await search(h, {});
  assert.equal(res.status, 401);
  assert.deepEqual(Object.keys(res.json), ['error']);
});

test('the Node adapter follows the same contract and is closed by default', async (t) => {
  const listen = async (serve) => {
    const server = http.createServer((req, res) => void serve(req, res));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => {
      server.closeAllConnections();
      server.close();
    });
    return `http://127.0.0.1:${server.address().port}/api/talent-search`;
  };
  const post = (url, body) =>
    fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  const open = await listen(setup().serveTalentSearch);
  const ok = await post(open, { skills: ['C++'] });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.match(ok.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(
    (await ok.json()).candidates.map((c) => c.handle),
    ['fake.chi'],
  );
  const get = await fetch(open);
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  assert.equal((await post(open, { query: 'x'.repeat(9000) })).status, 413);

  const closed = await listen(serveTalentSearch);
  assert.equal((await post(closed, { query: 'SQL' })).status, 503);
});

test('tokens follow the Enterprise demo spelling rules', () => {
  assert.deepEqual(searchTerms('Back-end + Node.js'), [
    'backend',
    'node',
    'js',
  ]);
  assert.deepEqual(searchTerms('nodejs'), ['node', 'js']);
  assert.deepEqual(searchTerms('C++ + C#'), ['c++', 'c#']);
  assert.deepEqual(searchTerms('Đà Nẵng'), ['da', 'nang']);
  assert.deepEqual(searchTerms('...'), []);
});

test('the session check gets the body digest, as in AI Summary', async () => {
  const seen = [];
  const h = createTalentSearchHandlers({
    enabled: true,
    verify: (req, signal, bodySha256) => {
      seen.push(bodySha256);
      return member();
    },
    source: { list: () => pool },
  });
  const body = { skills: ['SQL'], page: 1 };
  assert.equal((await search(h, body)).status, 200);
  assert.deepEqual(seen, [
    createHash('sha256').update(JSON.stringify(body)).digest('hex'),
  ]);
});

test('a payload at every documented limit fits the body cap', async () => {
  const long = (n) => 'ệ'.repeat(n);
  const body = {
    query: long(100),
    location: long(80),
    skills: Array(10).fill(long(40)),
    anySkills: Array(10).fill(long(40)),
    page: 1000,
  };
  assert.equal((await search(setup(), body)).status, 200);
});

test('a cancelled caller is answered without a session check or a crash', async () => {
  const h = setup();
  const gone = new Request('https://origin.invalid/api/talent-search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
    signal: AbortSignal.abort(),
  });
  assert.equal((await h.handleTalentSearchRequest(gone)).status, 499);
  assert.equal(h.calls.verify, 0);

  // The verifier rejects once the caller leaves; that rejection is handled.
  const caller = new AbortController();
  const late = createTalentSearchHandlers({
    enabled: true,
    verify: (req, signal) =>
      new Promise((_, reject) =>
        signal.addEventListener('abort', () =>
          reject(new Error('secret-detail')),
        ),
      ),
    source: { list: () => pool },
  });
  setTimeout(() => caller.abort(), 20);
  const res = await late.handleTalentSearchRequest(
    new Request('https://origin.invalid/api/talent-search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
      signal: caller.signal,
    }),
  );
  assert.equal(res.status, 503);
  assert.doesNotMatch(await res.text(), /secret-detail/);
});

test('a body that never finishes is stopped at the deadline', async (t) => {
  const h = setup({ timeoutMs: 50 });
  const stalled = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"query":'));
    },
  });
  const web = await h.handleTalentSearchRequest(
    new Request('https://origin.invalid/api/talent-search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: stalled,
      duplex: 'half',
    }),
  );
  assert.equal(web.status, 408);

  const server = http.createServer(
    (req, res) => void h.serveTalentSearch(req, res),
  );
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const started = Date.now();
  const socket = net.connect(server.address().port, '127.0.0.1');
  socket.write(
    'POST /api/talent-search HTTP/1.1\r\nHost: x\r\n' +
      'Content-Type: application/json\r\nContent-Length: 100\r\n\r\n{"query":',
  );
  socket.on('error', () => {});
  await new Promise((resolve) => socket.once('close', resolve));
  assert.ok(Date.now() - started < 2_000);
  assert.equal(h.calls.verify, 0);
});
