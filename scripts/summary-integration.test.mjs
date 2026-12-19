// Cross-check the retry contract with the authorization and quota boundary.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { POST } from '../api/ai-overview.mjs';
import { createOverviewHandlers } from '../server/overview.mjs';
import { fakeStore, instance, input, response } from './summary-fixture.mjs';
import { mockOverview } from '../server/mockOverview.mjs';
import data from '../src/data/competitions.json' with { type: 'json' };

const start = Date.parse('2026-12-18T09:00:00Z');
const query = input('Marketing');
beforeEach((t) => {
  t.mock.method(Date, 'now', () => start);
  t.mock.method(globalThis, 'fetch', async () => response());
  process.env.AI_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
});
function web(handler = POST, body = query) {
  return handler(
    new Request('https://origin.invalid/api/ai-overview', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-user': 'admin',
        'x-origin-verified': 'true',
      },
      body: JSON.stringify(body),
    }),
  );
}

test('public retries cannot request a model', async () => {
  delete process.env.GEMINI_API_KEY;
  for (let i = 0; i < 2; i++)
    assert.equal((await (await web()).json()).source, 'mock');
  assert.equal(fetch.mock.callCount(), 0);
});
test('public rules use a Hanoi date, never the match count', async () => {
  delete process.env.GEMINI_API_KEY;
  const json = await (await web()).json();
  assert.equal(json.asOf, '2026-12-18');
  const items = query.ids.map((id) =>
    data.competitions.find((c) => c.id === id),
  );
  assert.equal(
    json.summary,
    mockOverview(query.query, items, query.lang, json.asOf).summary,
  );
});
test('a configured key alone never opts Summary into Gemini', async () => {
  delete process.env.AI_PROVIDER;
  for (const mode of [undefined, '', '  ', 'rules', 'unknown']) {
    if (mode !== undefined) process.env.AI_PROVIDER = mode;
    const fallback = await web(POST, input('Finance'));
    assert.equal((await fallback.json()).note, 'rules');
    assert.equal(
      (await (await instance(fakeStore()).post(query)).json()).note,
      'rules',
    );
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('explicit Gemini uses the public demo cache only while selected', async () => {
  const first = await (await web()).json();
  assert.equal(first.source, 'ai');
  assert.equal(first.provider, 'gemini');
  assert.deepEqual(await (await web()).json(), first);
  assert.equal(fetch.mock.callCount(), 1);
  delete process.env.AI_PROVIDER;
  assert.equal((await (await web()).json()).note, 'rules');
  process.env.AI_PROVIDER = 'anthropic';
  process.env.ANTHROPIC_API_KEY = 'paid';
  process.env.AI_MODEL = 'claude';
  assert.equal((await (await web()).json()).note, 'rules');
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal(fetch.mock.callCount(), 1);
});

const limited = (status, delay) =>
  new Response(null, { status, headers: { 'retry-after': String(delay) } });

for (const [first, last, deadline] of [
  [429, 503, 180],
  [503, 429, 181],
]) {
  test(`demo keeps the longer cooldown across ${first} then ${last}`, async (t) => {
    const { handleOverviewRequest: handle } = createOverviewHandlers();
    let seconds = 0;
    t.mock.method(performance, 'now', () => seconds * 1000);
    Date.now.mock.mockImplementation(() => start + seconds * 1000);
    const sent = Promise.withResolvers();
    const slow = Promise.withResolvers();
    fetch.mock.mockImplementationOnce(() => {
      sent.resolve();
      return slow.promise;
    });
    const other = web(handle, input('Finance'));
    await sent.promise;
    fetch.mock.mockImplementationOnce(() =>
      limited(first, first === 429 ? 180 : 3),
    );
    const early = await web(handle);
    assert.equal(early.headers.get('retry-after'), first === 429 ? '180' : '3');
    seconds = 1;
    slow.resolve(limited(last, last === 429 ? 180 : 3));
    const late = await other;
    assert.equal(late.headers.get('retry-after'), String(deadline - 1));
    assert.equal(
      (await late.json()).note,
      last === 429 ? 'rate-limited' : 'fallback',
    );
    for (seconds of [5, deadline - 1]) {
      const blocked = await web(handle);
      assert.equal(
        blocked.headers.get('retry-after'),
        String(deadline - seconds),
      );
      assert.equal(fetch.mock.callCount(), 2);
    }
    seconds = deadline;
    assert.equal((await (await web(handle)).json()).source, 'ai');
    assert.equal(fetch.mock.callCount(), 3);
  });
}

for (const jump of [-180_000, 180_000]) {
  test(`demo ignores a ${jump}ms wall-clock jump during and after a request`, async (t) => {
    const { handleOverviewRequest: handle } = createOverviewHandlers();
    let elapsed = 0;
    t.mock.method(performance, 'now', () => elapsed);
    fetch.mock.mockImplementationOnce(() => {
      elapsed = 1000;
      Date.now.mock.mockImplementation(() => start + elapsed + jump);
      return limited(429, new Date(start + 180_000).toUTCString());
    });
    assert.equal((await web(handle)).headers.get('retry-after'), '179');
    elapsed = 5000;
    Date.now.mock.mockImplementation(() => start + elapsed - jump);
    assert.equal((await web(handle)).headers.get('retry-after'), '175');
    assert.equal(fetch.mock.callCount(), 1);
    elapsed = 180_000;
    assert.equal((await (await web(handle)).json()).source, 'ai');
    assert.equal(fetch.mock.callCount(), 2);
  });
}

test('the guarded plan carries the query-dependent reasons and axis', async () => {
  const json = await (await instance(fakeStore()).post(query)).json();
  assert.equal(json.axis, 'team');
  assert.equal(json.source, 'ai');
  assert.equal(json.asOf, '2026-12-18');
  assert.equal(json.picks.length, 1);
});
test('each request has its own serverStartedAt even on a hit', async () => {
  const app = instance(fakeStore());
  for (const delta of [0, 2000]) {
    Date.now.mock.mockImplementation(() => start + delta);
    const json = await (await app.post(query)).json();
    assert.equal(json.serverStartedAt, start + delta);
  }
  assert.equal(fetch.mock.callCount(), 1);
});
for (const [label, body] of [
  ['unlinked', { ...query, ids: ['ht-test-1'] }],
  ['closed', { ...query, ids: ['hack-at-hustly'] }],
  [
    'unrelated',
    {
      ...input('khám chữa bệnh cho thú cưng'),
      related: true,
      ids: ['animayo-2027-poster'],
    },
  ],
]) {
  test(label + ' records cannot consume quota', async () => {
    const store = fakeStore();
    const json = await (await instance(store).post(body)).json();
    assert.equal(store.state.sequence, 0);
    assert.equal(fetch.mock.callCount(), 0);
    assert.equal(json.source, 'mock');
  });
}
test('a mixed selection sends only eligible server records and remaps indices', async () => {
  const app = instance(fakeStore());
  const result = await (
    await app.post({
      ...query,
      ids: ['ht-test-1', 'hack-at-hustly', query.ids[0]],
    })
  ).json();
  const prompt = JSON.parse(fetch.mock.calls[0].arguments[1].body);
  const content = JSON.parse(prompt.contents[0].parts[0].text);
  assert.equal(content.choices.length, 1);
  assert.equal(content.query, query.query);
  assert.equal(result.picks[0].id, query.ids[0]);
});
for (const status of [429, 503])
  for (const [format, hint] of [
    ['RFC850', 'Sunday, 06-Nov-94 08:52:37 GMT'],
    ['asctime', 'Sun Nov  6 08:52:37 1994'],
  ]) {
    test(
      status + ' ' + format + ' holds all workers for 180 seconds',
      async () => {
        const store = fakeStore(),
          a = instance(store),
          b = instance(store);
        fetch.mock.mockImplementationOnce(
          () =>
            new Response(null, {
              status,
              headers: {
                date: 'Sun, 06 Nov 1994 08:49:37 GMT',
                'retry-after': hint,
              },
            }),
        );
        const first = await a.post(query);
        assert.equal(first.headers.get('retry-after'), '180');
        assert.equal(store.state.cooldownUntil, 180000);
        for (const elapsed of [60000, 179999]) {
          store.now = elapsed;
          const next = await b.post(query, 'bob');
          assert.equal(
            next.headers.get('retry-after'),
            String(Math.ceil((180000 - elapsed) / 1000)),
          );
          assert.equal((await next.json()).source, 'mock');
          assert.equal(fetch.mock.callCount(), 1);
        }
        store.now = 180000;
        assert.equal((await (await b.post(query, 'bob')).json()).source, 'ai');
        assert.equal(fetch.mock.callCount(), 2);
      },
    );
  }
test('every retry checks authorization before cache or quota', async () => {
  let allowed = true;
  const store = fakeStore(),
    app = instance(store, {
      verify: () => ({
        subject: 'bob',
        expiresAt: start + 60000,
        originVerified: true,
        authenticated: true,
        authorized: allowed,
      }),
    });
  await app.post(query);
  allowed = false;
  for (const b of [query, input('new')])
    assert.equal((await (await app.post(b)).json()).source, 'mock');
  assert.equal(store.state.sequence, 1);
  assert.equal(fetch.mock.callCount(), 1);
});
