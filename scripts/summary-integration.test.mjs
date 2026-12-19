// Cross-check the retry contract with the authorization and quota boundary.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { POST } from '../api/ai-overview.mjs';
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
function web() {
  return POST(
    new Request('https://origin.invalid/api/ai-overview', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-user': 'admin',
        'x-origin-verified': 'true',
      },
      body: JSON.stringify(query),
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
test('a free Gemini key uses shared demo limits on the public entry', async () => {
  const first = await (await web()).json();
  assert.equal(first.source, 'ai');
  assert.equal(first.provider, 'gemini');
  assert.deepEqual(await (await web()).json(), first);
  assert.equal(fetch.mock.callCount(), 1);
  process.env.AI_PROVIDER = 'anthropic';
  process.env.ANTHROPIC_API_KEY = 'paid';
  process.env.AI_MODEL = 'claude';
  assert.equal((await (await web()).json()).note, 'rules');
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal(fetch.mock.callCount(), 1);
});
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
