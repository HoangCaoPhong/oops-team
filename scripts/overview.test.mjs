// Isolated provider tests. No key, model process, or external request is required.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateOverview,
  handleOverviewRequest,
} from '../server/overview.mjs';

const ids = [
  'diamond-challenge-2026-2027',
  'earth-prize-2027',
  'hack-at-hustly',
];
const request = (query, extra = {}) => ({ query, lang: 'vi', ids, ...extra });
const reply = (plan) =>
  Response.json({ done: true, message: { content: JSON.stringify(plan) } });
beforeEach((t) => {
  delete process.env.ANTHROPIC_API_KEY;
  process.env.AI_PROVIDER = 'ollama';
  t.mock.method(Date, 'now', () => Date.parse('2026-12-17T09:00:00Z'));
  t.mock.method(globalThis, 'fetch', async () => {
    throw Error('Unexpected provider request');
  });
});

test('no opt-in or missing server key uses explicit rules and makes no provider request', async () => {
  for (const mode of ['', 'anthropic', 'rules', 'unrecognised']) {
    process.env.AI_PROVIDER = mode;
    const { json } = await generateOverview(request('default'));
    assert.equal(json.source, 'mock');
    assert.equal(json.note, 'rules');
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('model can only select records, with one call for concurrent identical searches and cache hits', async () => {
  fetch.mock.mockImplementation(async () =>
    reply({
      axis: 'team',
      order: [2, 1, 2],
      summary: 'untrusted content',
      url: 'invalid',
    }),
  );
  const run = () =>
    generateOverview(
      request('khởi nghiệp', { profile: 'private', proofName: 'test.pdf' }),
    );
  const [a, b] = await Promise.all([run(), run()]);
  assert.deepEqual(a, b);
  assert.deepEqual(await run(), a);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'http://127.0.0.1:11434/api/chat');
  assert.equal(options.redirect, 'error');
  const sent = JSON.parse(options.body);
  assert.equal(sent.model, 'qwen2.5:7b');
  assert.equal(JSON.parse(sent.messages[1].content).choices.length, 2);
  assert.doesNotMatch(options.body, /private|test\.pdf|HACK@HUSTLY/);
  assert.equal(a.json.source, 'ai');
  assert.equal(a.json.provider, 'ollama');
  assert.deepEqual(
    a.json.picks.map((p) => p.id),
    [ids[1], ids[0]],
  );
  assert.match(a.json.summary, /2–4/);
  assert.doesNotMatch(JSON.stringify(a.json), /untrusted content|invalid/);
  await generateOverview(request('khởi nghiệp', { lang: 'en' }));
  await generateOverview(request('khởi nghiệp', { ids: [ids[1]] }));
  assert.equal(fetch.mock.callCount(), 3);
});

test('invalid or unavailable responses fall back to the current results and can be retried', async () => {
  const retry = () =>
    generateOverview(request('retry', { ids: [ids[0]] }), 'retry');
  for (const handler of [
    () => reply({ axis: 'topic', order: [2] }),
    () => reply({ axis: 'invented', order: [1] }),
    () => reply({ axis: 'team', order: [] }),
    () => Response.json({ done: false }),
    () => Response.json({}, { status: 500 }),
    () => new Response('bad data'),
    () => {
      throw new Error('private provider error');
    },
  ]) {
    fetch.mock.mockImplementation(handler);
    const { json } = await retry();
    assert.equal(json.source, 'mock');
    assert.equal(json.note, 'fallback');
    assert.deepEqual(
      json.picks.map((p) => p.id),
      [ids[0]],
    );
    assert.doesNotMatch(JSON.stringify(json), /private provider/);
  }
  fetch.mock.mockImplementation(() => reply({ axis: 'audience', order: [1] }));
  assert.equal((await retry()).json.source, 'ai');
  assert.equal(fetch.mock.callCount(), 8);
});

test('AI rate limit is per caller and cached answers remain available', async () => {
  fetch.mock.mockImplementation(() => reply({ axis: 'deadline', order: [1] }));
  const run = (n, ip = 'test-A') => generateOverview(request('limit-' + n), ip);
  for (let n = 0; n < 12; n++) assert.equal((await run(n)).json.source, 'ai');
  assert.equal((await run(12)).json.note, 'rate-limited');
  assert.equal((await run(0)).json.source, 'ai');
  assert.equal((await run(12, 'test-B')).json.source, 'ai');
  assert.equal(fetch.mock.callCount(), 13);
});

test('web handler accepts split UTF-8, rejects invalid bytes and never caches the response in a proxy', async () => {
  process.env.AI_PROVIDER = 'rules';
  const send = (bytes) =>
    handleOverviewRequest(
      new Request('http://localhost/api/ai-overview', {
        method: 'POST',
        duplex: 'half',
        body: new ReadableStream({
          start(controller) {
            for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
            controller.close();
          },
        }),
      }),
    );
  const r = await send(
    new TextEncoder().encode(JSON.stringify(request('khởi nghiệp'))),
  );
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal((await r.json()).source, 'mock');
  assert.equal((await send([34, 255, 34])).status, 400);
  assert.equal(fetch.mock.callCount(), 0);
});

test('related suggestions never turn generic fallback picks into matches', async () => {
  const ideas = request('nhựa tái chế', { related: true });
  fetch.mock.mockImplementation(() => reply({ index: 0 }));
  const noPick = await generateOverview(ideas, 'ideas');
  assert.deepEqual(noPick.json.picks, []);
  assert.equal(noPick.json.note, 'no-match');
  fetch.mock.mockImplementation(() => reply({ index: 2 }));
  const idea = await generateOverview(
    request('giảm rác', { related: true }),
    'ideas',
  );
  assert.deepEqual(
    idea.json.picks.map((p) => p.id),
    ['earth-prize-2027'],
  );
  await generateOverview(request('giảm rác'), 'ideas');
  assert.equal(fetch.mock.callCount(), 3);
  process.env.AI_PROVIDER = 'rules';
  assert.deepEqual((await generateOverview(ideas)).json.picks, []);
});

test('a confident but unrelated model guess is not a usable recommendation', async () => {
  fetch.mock.mockImplementation(() => reply({ index: 1 }));
  const find = (query) =>
    generateOverview(
      request(query, { related: true, ids: ['animayo-2027-poster'] }),
      'irrelevant',
    );
  assert.deepEqual((await find('khám chữa bệnh cho thú cưng')).json.picks, []);
  assert.deepEqual((await find('zxcv qwer xyzzy 12345')).json.picks, []);
  assert.equal(
    (await find('muốn vẽ một tấm áp phích')).json.picks[0]?.id,
    'animayo-2027-poster',
  );
});

test('AI cache and delayed answers cannot keep registration open past an exact cutoff', async () => {
  const input = request('iF', {
    ids: ['if-design-student-award-2027'],
    lang: 'en',
  });
  const before = () =>
    Date.now.mock.mockImplementation(() => Date.parse('2027-02-03T22:58:59Z'));
  const after = () =>
    Date.now.mock.mockImplementation(() => Date.parse('2027-02-03T22:59Z'));
  const plan = () => reply({ axis: 'deadline', order: [1] });
  fetch.mock.mockImplementation(async () => plan());
  before();
  const live = await generateOverview(input, 'deadline');
  assert.match(
    live.json.summary,
    /Registration deadline 03\/02\/2027 · 23:59 UTC\+01:00/,
  );
  assert.doesNotMatch(live.json.summary, /closed/);
  after();
  const closed = await generateOverview(input, 'deadline');
  assert.match(closed.json.summary, /Registration closed/);
  assert.equal(fetch.mock.callCount(), 2);
  before();
  fetch.mock.mockImplementation(async () => {
    after();
    return plan();
  });
  const delayed = await generateOverview(
    { ...input, query: 'late iF' },
    'deadline',
  );
  assert.equal(delayed.json.source, 'mock');
  assert.match(delayed.json.summary, /Registration closed/);
});

test('provider receives no unverified listings and no registration date for submission-only records', async () => {
  fetch.mock.mockImplementation(async () =>
    reply({ axis: 'deadline', order: [1] }),
  );
  const response = await generateOverview(
    request('pitch', {
      ids: [
        'ht-test-1',
        'factorz-tai-xinh-bo-mach',
        'diamond-challenge-2026-2027',
      ],
    }),
    'deadline',
  );
  const sent = JSON.parse(fetch.mock.calls[0].arguments[1].body);
  const { choices } = JSON.parse(sent.messages[1].content);
  assert.equal(choices.length, 1);
  assert.equal(choices[0].registration, 'unknown');
  assert.ok(!('deadline' in choices[0]));
  assert.match(response.json.summary, /Hạn nộp bài 14\/01\/2027/);
  assert.doesNotMatch(response.json.summary, /Hạn đăng ký|Đã đóng/);
});

test('Blue Ocean is open without a dated registration field, including alongside ACSL', async () => {
  fetch.mock.mockImplementation(async () =>
    reply({ axis: 'deadline', order: [1, 2] }),
  );
  const response = await generateOverview(
    request('blue ocean', {
      ids: ['blue-ocean-2027', 'acsl-2026-2027'],
      lang: 'en',
    }),
    'rule-only',
  );
  const sent = JSON.parse(fetch.mock.calls[0].arguments[1].body);
  const { choices } = JSON.parse(sent.messages[1].content);
  assert.equal(choices.length, 2);
  const [blue, acsl] = choices;
  assert.equal(blue.registration, 'open');
  assert.equal(blue.registrationRule, 'before-submission');
  assert.ok(!('deadline' in blue));
  assert.ok(!('deadlineKind' in blue));
  assert.equal(acsl.registrationRule, 'team-advisor');
  assert.equal(acsl.deadline, '2026-12-31');
  assert.equal(response.json.source, 'ai');
  assert.match(
    response.json.picks[0].reason,
    /Before the submission deadline.*21\/02\/2027.*23:59 participant’s local time/,
  );
  assert.doesNotMatch(
    response.json.picks[0].reason,
    /Registration deadline|Registration closed|20\/02/,
  );
  assert.match(response.json.picks[1].reason, /Team advisors register teams/);
});
