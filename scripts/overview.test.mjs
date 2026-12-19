// Isolated provider tests. No key, model process, or external request is required.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateOverview as rulesOnly,
  handleOverviewRequest,
} from '../server/overview.mjs';

import data from '../src/data/competitions.json' with { type: 'json' };
import { mockOverview, sourceHost } from '../server/mockOverview.mjs';
import { retryDelayMs } from '../server/retryAfter.mjs';
import { fakeStore, instance, ids } from './summary-fixture.mjs';
const listings = data.competitions;
let app, store;
async function generateOverview(body, subject) {
  const r = await app.post(body, subject);
  return { status: r.status, json: await r.json() };
}
const request = (query, extra = {}) => ({ query, lang: 'vi', ids, ...extra });
const reply = (plan) =>
  Response.json({
    candidates: [
      {
        finishReason: 'STOP',
        content: { parts: [{ text: JSON.stringify(plan) }] },
      },
    ],
  });
const setHanoi = (time) =>
  Date.now.mock.mockImplementation(() => Date.parse(time + '+07:00'));
beforeEach((t) => {
  store = fakeStore();
  app = instance(store);
  delete process.env.ANTHROPIC_API_KEY;
  process.env.AI_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  delete process.env.GEMINI_MODEL;
  t.mock.method(Date, 'now', () => Date.parse('2026-12-17T09:00:00Z'));
  t.mock.method(globalThis, 'fetch', async () => {
    throw Error('Unexpected provider request');
  });
});

test('RFC 850 dates use the response clock and the 50-year boundary', () => {
  const date = 'Thu, 01 Jan 2026 00:00:00 GMT';
  const delay = (hint) =>
    retryDelayMs(new Headers({ date, 'retry-after': hint }));
  assert.equal(
    delay('Wednesday, 01-Jan-76 00:00:00 GMT'),
    Date.parse('2076-01-01T00:00:00Z') - Date.parse(date),
  );
  // One second beyond the boundary belongs to 1976, so no wait remains.
  assert.equal(delay('Thursday, 01-Jan-76 00:00:01 GMT'), 0);
  assert.equal(delay('Wednesday, 01-Jan-76 00:00:01 GMT'), undefined);
  assert.equal(delay('Thu Jan  1 00:03:00 2026'), 180_000);
  assert.equal(delay('2026-01-01T00:03:00Z'), undefined);
});

test('HTTP dates enforce 1900–9999 after normalization and ignore an invalid Date clock', () => {
  const delay = (hint, date = 'Thu, 01 Jan 2026 00:00:00 GMT') =>
    retryDelayMs(new Headers({ date, 'retry-after': hint }));
  const extended = 'Sat, 01 Jan 10000 00:00:00 GMT';
  const last = 'Fri, 31 Dec 9999 23:59:59 GMT';
  assert.equal(delay('Mon, 01 Jan 1900 00:00:00 GMT'), 0);
  assert.equal(
    delay('Mon Jan  1 00:03:00 1900', 'Mon, 01 Jan 1900 00:00:00 GMT'),
    180_000,
  );
  assert.equal(delay(last, 'Fri, 31 Dec 9999 23:59:58 GMT'), 1000);
  assert.equal(delay(extended), undefined);
  assert.equal(delay('Saturday, 01-Jan-00 00:00:00 GMT', last), undefined);
  assert.equal(
    delay(new Date(Date.now() + 180_000).toUTCString(), extended),
    180_000,
  );
});

test('Retry-After rejects impossible dates, mismatched weekdays and invalid seconds', () => {
  const delay = (hint) => retryDelayMs(new Headers({ 'retry-after': hint }));
  for (const hint of [
    'Sun, 01 Jan 1899 00:00:00 GMT',
    'Sun Jan  1 00:00:00 1899',
    'Sat Jan  1 00:00:00 10000',
    'Sat, 29 Feb 2025 00:00:00 GMT',
    'Sunday, 01-Jan-26 00:00:00 GMT',
    'Thu, 01 Jan 2026 24:00:00 GMT',
    '',
    '-1',
    '+10',
    '1.5',
    '1e3',
    '120, 180',
    '9007199254741',
  ])
    assert.equal(delay(hint), undefined, hint);
  assert.equal(delay('0'), 0);
  assert.equal(delay('10000'), 10_000_000);
  assert.equal(delay('9007199254740'), 9_007_199_254_740_000);
});

test('no opt-in or missing server key uses explicit rules and makes no provider request', async () => {
  delete process.env.GEMINI_API_KEY;
  for (const mode of ['', 'gemini', 'anthropic', 'rules', 'unrecognised']) {
    process.env.AI_PROVIDER = mode;
    const { json } = await rulesOnly(request('default'));
    assert.equal(json.source, 'mock');
    assert.equal(json.note, 'rules');
    assert.equal(
      (await generateOverview(request('guarded'))).json.note,
      'rules',
    );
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
  const invalid = await generateOverview(
    request('khởi nghiệp', { profile: 'private', proofName: 'test.pdf' }),
  );
  assert.equal(invalid.status, 400);
  assert.equal(fetch.mock.callCount(), 0);
  const run = () => generateOverview(request('khởi nghiệp'));
  const [a, b] = await Promise.all([run(), run()]);
  assert.deepEqual(a, b);
  assert.deepEqual(await run(), a);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(
    url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
  );
  assert.equal(options.headers['x-goog-api-key'], 'test-gemini-key');
  assert.equal(options.redirect, 'error');
  const sent = JSON.parse(options.body);
  assert.equal(sent.generationConfig.responseMimeType, 'application/json');
  assert.equal(JSON.parse(sent.contents[0].parts[0].text).choices.length, 2);
  assert.doesNotMatch(options.body, /private|test\.pdf|HACK@HUSTLY/);
  assert.equal(a.json.source, 'ai');
  assert.equal(a.json.provider, 'gemini');
  assert.equal(a.json.axis, 'team');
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
    () => Response.json({ candidates: [{ finishReason: 'SAFETY' }] }),
    () => Response.json({}, { status: 500 }),
    () => new Response('bad data'),
    () => {
      throw new Error('private provider error');
    },
  ]) {
    store.now += 60_000;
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
  const run = (n, user = 'test-A') =>
    generateOverview(request('limit-' + n), user);
  for (let n = 0; n < 3; n++) assert.equal((await run(n)).json.source, 'ai');
  assert.equal((await run(3)).json.note, 'rate-limited');
  assert.equal((await run(0)).json.source, 'ai');
  assert.equal((await run(3, 'test-B')).json.source, 'ai');
  assert.equal(fetch.mock.callCount(), 4);
});

test('web handler accepts split UTF-8, rejects invalid bytes and never caches the response in a proxy', async () => {
  process.env.AI_PROVIDER = 'rules';
  const send = (bytes) =>
    handleOverviewRequest(
      new Request('http://localhost/api/ai-overview', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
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
  const sent = JSON.parse(fetch.mock.calls[0].arguments[1].body);
  const { choices } = JSON.parse(sent.contents[0].parts[0].text);
  assert.deepEqual(
    choices.map((c) => c.title),
    ['The Earth Prize 2027'],
  );
  fetch.mock.mockImplementation(() => reply({ index: 1 }));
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

test('an explicit Gemini truncation never poisons the idea cache', async () => {
  const input = request('Năng lượng mặt trời trong trường', { related: true });
  const run = () => generateOverview(input, 'truncated');
  const answer = (finishReason, index) =>
    Response.json({
      candidates: [
        {
          finishReason,
          content: { parts: [{ text: JSON.stringify({ index }) }] },
        },
      ],
    });
  fetch.mock.mockImplementation(() => answer('MAX_TOKENS', 0));
  assert.equal((await run()).json.note, 'fallback');
  fetch.mock.mockImplementation(() => answer('STOP', 1));
  const good = await run();
  assert.equal(good.json.picks[0].id, ids[1]);
  assert.deepEqual(await run(), good);
  assert.equal(fetch.mock.callCount(), 2);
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
  assert.equal(fetch.mock.callCount(), 0);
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
  assert.equal(fetch.mock.callCount(), 1);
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
  const { choices } = JSON.parse(sent.contents[0].parts[0].text);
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
  const { choices } = JSON.parse(sent.contents[0].parts[0].text);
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

test('P2-06: a valid idea miss is cached before rate limiting and expires normally', async () => {
  const input = request('Tái chế nhựa cho trường học', { related: true });
  const run = () => generateOverview(input, 'repeat-miss');
  fetch.mock.mockImplementation(() => reply({ index: 0 }));
  for (let n = 0; n < 13; n++) {
    const { json } = await run();
    assert.equal(json.note, 'no-match');
    assert.deepEqual(json.picks, []);
    assert.match(json.summary, /3 kết quả/);
  }
  assert.equal(fetch.mock.callCount(), 1);
  setHanoi('2026-12-17T16:09:59');
  assert.equal((await run()).json.note, 'no-match');
  assert.equal(fetch.mock.callCount(), 1);
  setHanoi('2026-12-17T16:10:00');
  fetch.mock.mockImplementation(() => reply({ index: 1 }));
  assert.equal((await run()).json.source, 'ai');
  assert.equal(fetch.mock.callCount(), 2);
});

test('P2-06: retry the same idea after errors, including malformed zero replies', async () => {
  const input = request('Giảm rác thải nhựa', { related: true });
  const run = () => generateOverview(input, 'retry-miss');
  const failures = [
    [new Response(null, { status: 504 }), 'timeout'],
    [new Response(null, { status: 429 }), 'rate-limited'],
    [new Response('bad JSON'), 'fallback'],
    [reply({ index: '0' }), 'fallback'],
    [reply({ index: 2 }), 'fallback'],
    [reply({ index: 0, error: true }), 'fallback'],
    [
      Response.json({
        candidates: [
          {
            finishReason: 'SAFETY',
            content: { parts: [{ text: '{"index":0}' }] },
          },
        ],
      }),
      'fallback',
    ],
    [
      Response.json({
        candidates: [
          { finishReason: 'STOP', content: { parts: '{"index":0}' } },
        ],
      }),
      'fallback',
    ],
  ];
  for (const [response, note] of failures) {
    store.now += 60_000;
    fetch.mock.mockImplementation(() => response);
    const { json } = await run();
    assert.equal(json.note, note);
    assert.deepEqual(json.picks, []);
  }
  fetch.mock.mockImplementation(() => reply({ index: 1 }));
  assert.equal((await run()).json.picks[0].id, ids[1]);
  assert.equal(fetch.mock.callCount(), failures.length + 1);
});

test('no matches, unlinked test records and closed listings never reach a provider', async () => {
  for (const only of [[], ['ht-test-1'], [ids[2]]]) {
    const { json } = await generateOverview(request('empty', { ids: only }));
    assert.equal(json.source, 'mock');
    if (only[0] === ids[2]) assert.match(json.summary, /không nhận đăng ký/i);
    else assert.deepEqual(json.picks, []);
    const related = await generateOverview(
      request('phần mềm', { ids: only, related: true }),
    );
    assert.deepEqual(related.json.picks, []);
    assert.equal(related.json.note, 'no-match');
  }
  assert.equal(fetch.mock.callCount(), 0);
  fetch.mock.mockImplementation(() => reply({ axis: 'team', order: [1] }));
  const { json } = await generateOverview(
    request('mixed', { ids: ['ht-test-1', ids[2], ids[0]] }),
  );
  assert.deepEqual(
    json.picks.map((p) => p.id),
    [ids[0]],
  );
  assert.doesNotMatch(
    fetch.mock.calls[0].arguments[1].body,
    /HT Test 1|HACK@HUSTLY/,
  );
});

test('timeouts, provider limits and invalid replies are distinct and never cached', async () => {
  for (const [failure, note] of [
    [new DOMException('private', 'TimeoutError'), 'timeout'],
    [
      Object.assign(new Error('private'), {
        name: 'APIConnectionTimeoutError',
      }),
      'timeout',
    ],
    [408, 'timeout'],
    [504, 'timeout'],
    [429, 'rate-limited'],
    [503, 'fallback'],
  ]) {
    store.now += 60_000;
    fetch.mock.mockImplementation(async () => {
      if (typeof failure === 'number')
        return new Response('private', { status: failure });
      throw failure;
    });
    const { json } = await generateOverview(
      request('Marketing', { ids: [ids[0], 'blue-ocean-2027'] }),
      'timeouts',
    );
    assert.equal(json.source, 'mock');
    assert.equal(json.note, note);
    assert.match(json.summary, /Blue Ocean.*Diamond Challenge.*2–4/);
    assert.ok(
      json.picks.every(
        (p) => p.reason.includes('Tiếp thị') && p.reason.includes('học sinh'),
      ),
    );
    assert.doesNotMatch(JSON.stringify(json), /private/);
  }
  assert.equal(fetch.mock.callCount(), 6);
});

test('summaries use only cited records, preserve missing facts and reject unusable URLs', () => {
  const listing = {
    id: 'sample',
    title: 'Sample',
    status: 'Open',
    type: 'Pitch / Startup',
    categories: ['Marketing'],
    openTo: ['University Student'],
    teamMin: 1,
    teamMax: null,
    deadline: null,
    deadlineKind: 'registration',
    deadlineSource: 'https://example.org/contest',
  };
  assert.equal(sourceHost(listing), 'example.org');
  for (const deadlineSource of [
    '',
    'javascript:alert(1)',
    'https://example.org@other.test/',
    '/local',
  ]) {
    assert.deepEqual(
      mockOverview('marketing', [{ ...listing, deadlineSource }], 'en').picks,
      [],
    );
  }
  const first = mockOverview('Marketing', [listing], 'en');
  assert.match(first.summary, /Check the deadline/);
  assert.match(
    first.picks[0].reason,
    /university students.*Team size unconfirmed.*Separate deadline unverified/,
  );
  const many = mockOverview(
    'Marketing',
    [4, 3, 2, 1].map((n) => ({
      ...listing,
      id: String(n),
      title: 'Sample ' + n,
      deadline: '2027-01-0' + n,
    })),
    'en',
  );
  assert.equal(many.picks.length, 3);
  assert.match(many.summary, /4 of the 4 matches.*Sample 2.*02\/01\/2027/);
  assert.doesNotMatch(many.summary, /Sample 1|01\/01\/2027/);
  assert.ok(many.picks.every((p) => p.id !== '1'));
});

test('a listing that closes in flight is not an AI recommendation', async () => {
  setHanoi('2027-01-15T04:59:59');
  fetch.mock.mockImplementation(() => {
    setHanoi('2027-01-15T05:00:00');
    return reply({ axis: 'topic', order: [1] });
  });
  const { json } = await generateOverview(
    request('Diamond Challenge', { ids: [ids[0]] }),
    'midnight',
  );
  assert.equal(json.source, 'mock');
  assert.match(json.summary, /Hạn nộp bài.*14\/01\/2027/i);
  assert.equal(fetch.mock.callCount(), 1);
});

test('an exact submission cutoff before admission prevents a provider call and a later retry', async () => {
  setHanoi('2026-12-31T22:58:59');
  const queued = instance({
    atomic(update) {
      setHanoi('2026-12-31T22:59:00');
      return store.atomic(update);
    },
  });
  const body = request('Đôi cánh', { ids: ['dao-canh-trai-dat-2026'] });
  for (const client of [queued, app]) {
    const result = await (await client.post(body)).json();
    assert.equal(result.source, 'mock');
    assert.equal(result.note, 'rules');
  }
  assert.equal(store.state.sequence, 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test('a failed idea lookup does not claim a negative result or list rule-based picks', async () => {
  fetch.mock.mockImplementation(() => new Response(null, { status: 504 }));
  const { json } = await generateOverview(
    request('điện mặt trời', { related: true }),
    'slow-idea',
  );
  assert.equal(json.note, 'timeout');
  assert.deepEqual(json.picks, []);
  assert.match(json.summary, /Chưa thể kiểm tra/);
});

const marketing = [ids[0], 'blue-ocean-2027'];

test('P2-01: re-rendering rules uses server time across a submission cutoff', async () => {
  process.env.AI_PROVIDER = 'rules';
  for (const [server, browser, expected] of [
    ['2027-01-15T05:01', '2027-01-15T04:59', marketing.slice(1)],
    ['2027-01-15T04:59', '2027-01-15T05:01', marketing],
  ]) {
    setHanoi(server);
    const { json } = await generateOverview(
      request('Marketing', { ids: marketing }),
    );
    assert.deepEqual(
      json.picks.map((p) => p.id),
      expected,
    );
    setHanoi(browser);
    const items = listings.filter((c) => marketing.includes(c.id));
    const view = mockOverview(
      'Marketing',
      items,
      'vi',
      json.asOf,
      json.serverStartedAt,
    );
    assert.deepEqual(view.picks, json.picks);
    assert.equal(view.summary, json.summary);
  }
});

test('P2-02: crossing a submission cutoff only invalidates a selected listing that actually closed', async () => {
  const pair = ['dao-canh-trai-dat-2026', 'animayo-2027-poster'];
  for (const index of [2, 1]) {
    setHanoi('2026-12-31T22:58:59');
    fetch.mock.mockImplementation(() => {
      setHanoi('2026-12-31T22:59:01');
      return reply({ index });
    });
    const { json } = await generateOverview(
      request('Tôi muốn thiết kế áp phích ' + index, {
        ids: pair,
        related: true,
      }),
      'midnight-ideas',
    );
    assert.equal(json.source, index === 2 ? 'ai' : 'mock');
    assert.deepEqual(
      json.picks.map((p) => p.id),
      index === 2 ? [pair[1]] : [],
    );
    if (index === 1) assert.equal(json.note, 'no-match');
  }
  assert.equal(fetch.mock.callCount(), 2);
});

test('P2-03: climate and solar misses describe the checked subset, not the catalogue', async () => {
  const earth = 'earth-prize-2027';
  const eight = listings
    .filter((c) => c.id !== earth)
    .slice(0, 8)
    .map((c) => c.id);
  for (const lang of ['vi', 'en']) {
    for (const [query, items, total] of [
      ['Tôi muốn làm dự án khí hậu', ['dao-canh-trai-dat-2026', earth], 2],
      ['Tôi muốn làm dự án điện mặt trời', eight, 12],
    ]) {
      const { json } = await generateOverview(
        request(query, { ids: items, total, lang, related: true }),
      );
      assert.equal(json.note, 'no-match');
      assert.deepEqual(json.picks, []);
      assert.match(json.summary, lang === 'vi' ? /kết quả/ : /results/);
      assert.ok(json.summary.includes(total === 12 ? '8/12' : '2'));
    }
  }
  assert.equal(fetch.mock.callCount(), 0);
  fetch.mock.mockImplementation(() => reply({ index: 1 }));
  const { json } = await generateOverview(
    request('Tôi muốn làm dự án điện mặt trời', {
      ids: [...eight.slice(0, 7), earth],
      total: 12,
      related: true,
    }),
  );
  assert.deepEqual(
    json.picks.map((p) => p.id),
    [earth],
  );
});

test('P2-04: both comparison paths preserve high school eligibility in both languages', async () => {
  fetch.mock.mockImplementation(() => reply({ axis: 'team', order: [1, 2] }));
  for (const lang of ['vi', 'en'])
    for (const provider of ['rules', 'gemini']) {
      process.env.AI_PROVIDER = provider;
      const { json } = await generateOverview(
        request('Marketing', { ids: marketing, lang }),
        'marketing',
      );
      assert.equal(json.source, provider === 'rules' ? 'mock' : 'ai');
      for (const line of [json.summary, ...json.picks.map((p) => p.reason)]) {
        assert.match(
          line,
          lang === 'vi' ? /học sinh THPT/ : /high school students/,
        );
        assert.doesNotMatch(
          line,
          /bạn có thể|bạn đủ điều kiện|you (?:can|qualify|are eligible)/i,
        );
      }
    }
});
