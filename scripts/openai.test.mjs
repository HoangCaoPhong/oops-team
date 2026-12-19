// Production handler factory with fake transport, principal and atomic store only.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { EventEmitter, getEventListeners } from 'node:events';
import { POST } from '../api/ai-overview.mjs';
import {
  fakeStore,
  holdSettlement,
  instance,
  fakeOpenAI,
  principal,
} from './summary-fixture.mjs';
import { retryDelayMs } from '../server/retryAfter.mjs';

import config from '../vercel.json' with { type: 'json' };

const ids = [
  'diamond-challenge-2026-2027',
  'earth-prize-2027',
  'hack-at-hustly',
];
const idea = { query: 'nhựa tái chế', ids, related: true };
let app, store;
function resetScope() {
  store = fakeStore();
  app = instance(store, { openai: fakeOpenAI() });
}
function post(body, type = 'application/json; charset=utf-8', signal) {
  return app.post(body, 'alice', { signal, headers: { 'content-type': type } });
}
async function generateOverview(body, subject, signal) {
  const r = await app.post(body, subject, { signal });
  return { status: r.status, json: await r.json() };
}
function serveOverview(req, res) {
  return app.serveOverview(app.attest(req, 'alice'), res);
}
const message = (plan) => ({
  type: 'message',
  role: 'assistant',
  status: 'completed',
  content: [{ type: 'output_text', text: JSON.stringify(plan) }],
});
const reply = (plan, overrides = {}) =>
  Response.json({
    status: 'completed',
    output: [{ type: 'reasoning' }, message(plan)],
    ...overrides,
  });

let now = Date.parse('2026-12-18T10:00:00+07:00');
beforeEach((t) => {
  now += 60_001;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', () => {
    throw Error('Unexpected request');
  });
  process.env.AI_PROVIDER = 'openai';
  resetScope();
});

test('Vercel enables cancellation for the actual overview function source', () => {
  assert.equal(
    config.functions?.['api/ai-overview.mjs']?.supportsCancellation,
    true,
  );
});

test('OpenAI requires the explicit server binding, gateway, model, verifier and store, including retries', async () => {
  for (const overrides of [
    { enabled: false },
    { enabled: undefined },
    { openai: null },
    { openai: fakeOpenAI(' ') },
    { openai: { model: 'unused' } },
    { store: null },
    { verify: null },
    { verify: () => ({ ...principal('alice'), originVerified: false }) },
    {
      verify: () => {
        throw Error('unavailable');
      },
    },
    {
      store: {
        atomic() {
          throw Error('unavailable');
        },
      },
    },
  ]) {
    const isolated = instance(store, { openai: fakeOpenAI(), ...overrides });
    for (let i = 0; i < 2; i++)
      assert.equal((await (await isolated.post(idea)).json()).note, 'rules');
  }
  for (let i = 0; i < 2; i++) {
    const req = new Request('https://origin.invalid/api/ai-overview', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-user': 'admin',
        'x-origin-verified': 'true',
      },
      body: JSON.stringify(idea),
    });
    const direct = await POST(req.clone(), {
      enabled: true,
      openai: fakeOpenAI(),
      store,
      verify: () => principal('alice'),
    });
    assert.equal((await direct.json()).note, 'rules');
    assert.equal(
      (await (await app.handleOverviewRequest(req)).json()).note,
      'rules',
    );
  }
  process.env.AI_PROVIDER = 'rules';
  assert.equal((await (await post(idea)).json()).note, 'rules');
  process.env.AI_PROVIDER = 'openai';
  assert.equal(store.state.sequence, 0);
  assert.equal((await post({ ...idea, provider: 'openai' })).status, 400);
  assert.equal((await post(idea, 'text/plain')).status, 415);
  assert.equal((await post(idea, 'application/jsonp')).status, 415);
  assert.equal(fetch.mock.callCount(), 0);
});

test('OpenAI compares server records only and deduplicates per model', async (t) => {
  const timeout = t.mock.method(AbortSignal, 'timeout');
  fetch.mock.mockImplementation(() => reply({ axis: 'team', order: [2, 1] }));
  const input = { query: 'Marketing', ids };
  const malicious = {
    ...input,
    profile: 'PRIVATE',
    model: 'override',
    url: 'https://attacker.invalid',
  };
  assert.equal((await post(malicious)).status, 400);
  assert.equal(fetch.mock.callCount(), 0);
  const [a, b] = await Promise.all([post(input), post(input)]);
  assert.equal(a.headers.get('cache-control'), 'no-store');
  const result = await a.json();
  assert.equal(result.source, 'ai');
  assert.equal(result.provider, 'openai');
  assert.deepEqual(
    result.picks.map((p) => p.id),
    [ids[1], ids[0]],
  );
  assert.deepEqual(await b.json(), result);
  assert.deepEqual(await (await post(input)).json(), result);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(options.method, 'POST');
  assert.equal(options.redirect, 'error');
  assert.equal(
    timeout.mock.calls.filter((call) => call.arguments[0] === 15_000).length,
    1,
  );
  assert.deepEqual(Object.keys(options.headers), ['content-type']);
  assert.equal(options.signal.aborted, false);
  const sent = JSON.parse(options.body);
  assert.equal(sent.model, 'fake-model');
  assert.equal(sent.store, false);
  assert.equal(sent.max_output_tokens, 512);
  assert.equal(sent.text.format.type, 'json_schema');
  assert.equal(sent.text.format.strict, true);
  assert.deepEqual(sent.text.format.schema.properties.order.items.enum, [1, 2]);
  assert.equal(JSON.parse(sent.input).choices.length, 2);
  assert.doesNotMatch(
    options.body,
    /PRIVATE|override|attacker|test-placeholder|HACK@HUSTLY/,
  );
  assert.doesNotMatch(JSON.stringify(result), /test-placeholder|fake-model/);
  await instance(store, { openai: fakeOpenAI('other-model') }).post(input);
  assert.equal(
    JSON.parse(fetch.mock.calls[1].arguments[1].body).model,
    'other-model',
  );
  assert.equal(fetch.mock.callCount(), 2);
});

test('Node middleware rejects simple posts and recovers after invalid comparison output', async () => {
  const run = async (type = 'application/json') => {
    const data = JSON.stringify({ query: 'school', ids });
    const req = Object.assign(Readable.from([Buffer.from(data)]), {
      method: 'POST',
      headers: { 'content-type': type },
      socket: { remoteAddress: '127.0.0.1' },
    });
    const res = Object.assign(new EventEmitter(), {
      writeHead(status, headers) {
        this.status = status;
        this.headers = headers;
        assert.equal(headers['cache-control'], 'no-store');
        return this;
      },
      end(body) {
        this.json = JSON.parse(body);
      },
    });
    await serveOverview(req, res);
    assert.equal(res.listenerCount('close'), 0);
    return res;
  };
  assert.equal((await run('text/plain')).status, 415);
  assert.equal(fetch.mock.callCount(), 0);
  fetch.mock.mockImplementation(
    () =>
      new Response(null, { status: 429, headers: { 'retry-after': '120' } }),
  );
  const limited = await run();
  assert.equal(limited.status, 200);
  assert.equal(limited.json.note, 'rate-limited');
  assert.equal(limited.headers['retry-after'], '120');
  store.now += 120000;
  fetch.mock.mockImplementation(
    () =>
      new Response(null, { status: 503, headers: { 'retry-after': '180' } }),
  );
  const unavailable = await run();
  assert.equal(unavailable.status, 200);
  assert.equal(unavailable.json.note, 'fallback');
  assert.equal(unavailable.headers['retry-after'], '180');
  store.now += 180000;
  fetch.mock.mockImplementation(() => reply({ axis: 'team', order: [3] }));
  const fallback = (await run()).json;
  assert.equal(fallback.source, 'mock');
  assert.equal(fallback.note, 'fallback');
  assert.equal(fallback.provider, undefined);
  fetch.mock.mockImplementation(() => reply({ axis: 'team', order: [1] }));
  const ok = await run();
  assert.equal(ok.status, 200);
  assert.equal(ok.json.provider, 'openai');
  assert.equal(ok.json.picks[0].id, ids[0]);
  assert.equal(ok.headers['retry-after'], undefined);
  assert.equal(fetch.mock.callCount(), 4);
});

test('Web 503 preserves service fallback and exposes only valid Retry-After hints', async () => {
  const input = { query: 'service busy', ids };
  for (const [hint, expected, date = new Date(0).toUTCString()] of [
    ['180', '180'],
    ['Sat, 01 Jan 10000 00:00:00 GMT', null],
    ['-1', null],
    ['private', null],
  ]) {
    fetch.mock.mockImplementation(
      () =>
        new Response('private', {
          status: 503,
          headers: { 'retry-after': hint, 'x-private': 'private' },
        }),
    );
    store.now += 180000;
    const response = await post(input);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.source, 'mock');
    assert.equal(data.note, 'fallback');
    assert.doesNotMatch(JSON.stringify(data), /private/);
    // Invalid provider text is never exposed. The gateway supplies its own conservative wait.
    const raw = retryDelayMs(new Headers({ 'retry-after': hint, date }));
    assert.equal(
      raw === undefined ? null : String(Math.ceil(raw / 1000)),
      expected,
    );
    assert.equal(
      response.headers.get('retry-after'),
      String(raw ? Math.ceil(raw / 1000) : 60),
    );
    assert.equal(response.headers.get('x-private'), null);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  fetch.mock.mockImplementation(() => reply({ axis: 'team', order: [1] }));
  store.now += 60000;
  const recovered = await post(input);
  assert.equal((await recovered.json()).source, 'ai');
  assert.equal(recovered.headers.get('retry-after'), null);
  assert.equal(fetch.mock.callCount(), 5);
});

test('Web 429 exposes only validated Retry-After seconds on the fallback', async () => {
  const input = { query: 'retry hints', ids };
  for (const [hint, expected, date = new Date(0).toUTCString()] of [
    ['120', '120'],
    [new Date(120_000).toUTCString(), '120'],
    [new Date(now + 120_000).toUTCString(), '120', 'invalid'],
    ['Sunday, 06-Nov-94 08:49:37 GMT', '180', 'Sun Nov  6 08:46:37 1994'],
    ['Sun Nov  6 08:49:37 1994', '180', 'Sunday, 06-Nov-94 08:46:37 GMT'],
    ['Sunday, 31-Feb-94 08:49:37 GMT', null],
    ['0', '0'],
    ['-1', null],
    ['private', null],
    ['99999999999999999', null],
  ]) {
    fetch.mock.mockImplementation(
      () =>
        new Response('private body', {
          status: 429,
          headers: {
            'retry-after': hint,
            date,
            'x-private': 'private',
          },
        }),
    );
    store.now += 180000;
    const response = await post(input);
    assert.equal(response.status, 200);
    // Invalid provider text is never exposed. The gateway supplies its own conservative wait.
    const raw = retryDelayMs(new Headers({ 'retry-after': hint, date }));
    assert.equal(
      raw === undefined ? null : String(Math.ceil(raw / 1000)),
      expected,
    );
    const overflow = hint === '99999999999999999';
    assert.equal(
      response.headers.get('retry-after'),
      overflow ? null : String(raw ? Math.ceil(raw / 1000) : 60),
    );
    assert.equal(
      response.headers.get('access-control-expose-headers'),
      overflow ? null : 'Retry-After',
    );
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-private'), null);
    const result = await response.json();
    assert.equal(result.note, overflow ? 'quota-exhausted' : 'rate-limited');
    assert.doesNotMatch(JSON.stringify(result), /private|retry-after/i);
  }
  assert.equal(fetch.mock.callCount(), 10);
});

test('OpenAI errors, refusals and incomplete zero replies stay retryable and private', async () => {
  const miss = { index: 0 };
  const run = async () => (await post(idea)).json();
  for (const [note, respond] of [
    ['rate-limited', () => new Response('private', { status: 429 })],
    ['timeout', () => new Response(null, { status: 504 })],
    [
      'timeout',
      () => {
        throw new DOMException('private', 'TimeoutError');
      },
    ],
    ['fallback', () => new Response('private', { status: 401 })],
    ['fallback', () => new Response('bad JSON')],
    ['fallback', () => reply(miss, { status: 'incomplete' })],
    [
      'fallback',
      () =>
        reply(miss, { incomplete_details: { reason: 'max_output_tokens' } }),
    ],
    [
      'fallback',
      () =>
        reply(miss, { output: [{ ...message(miss), status: 'incomplete' }] }),
    ],
    [
      'fallback',
      () =>
        reply(miss, {
          output: [
            {
              ...message(miss),
              content: [{ type: 'refusal', refusal: 'private' }],
            },
          ],
        }),
    ],
    ['fallback', () => reply(miss, { output: [message(miss), message(miss)] })],
    ['fallback', () => reply({ index: 2 })],
  ]) {
    store.now += 60_000;
    fetch.mock.mockImplementation(respond);
    const result = await run();
    assert.equal(result.note, note);
    assert.equal(result.source, 'mock');
    assert.deepEqual(result.picks, []);
    assert.doesNotMatch(
      JSON.stringify(result),
      /private|test-placeholder|openai/,
    );
  }
  fetch.mock.mockImplementation(() => reply({ index: 1 }));
  assert.equal((await run()).picks[0].id, ids[1]);
  assert.equal(fetch.mock.callCount(), 12);
  const sent = JSON.parse(fetch.mock.calls[0].arguments[1].body);
  assert.deepEqual(sent.text.format.schema.properties.index.enum, [0, 1]);
});

test('OpenAI limits cold requests across callers and serves cached no-match during cooldown', async () => {
  fetch.mock.mockImplementation(() => reply({ index: 0 }));
  const run = async (n) =>
    (await generateOverview({ ...idea, query: idea.query + n }, 'subject-' + n))
      .json;
  for (let i = 0; i < 12; i++) assert.equal((await run(i)).note, 'no-match');
  assert.equal((await run(12)).note, 'rate-limited');
  assert.equal((await run(0)).note, 'no-match');
  assert.equal(fetch.mock.callCount(), 12);
  store.now += 60001;
  assert.equal((await run(12)).note, 'no-match');
  assert.equal(fetch.mock.callCount(), 13);
});

test('a full OpenAI bucket cannot debit denied callers before the window rolls over', async () => {
  fetch.mock.mockImplementation(() => reply({ axis: 'team', order: [1] }));
  const run = async (subject, n) =>
    (await generateOverview({ query: 'quota-' + subject + n, ids }, subject))
      .json;
  for (let i = 0; i < 12; i++)
    assert.equal((await run('A' + Math.floor(i / 3), i)).source, 'ai');
  store.now += 59_000;
  for (let i = 0; i < 12; i++)
    assert.equal((await run('B', i)).note, 'rate-limited');
  assert.equal(fetch.mock.callCount(), 12);
  store.now += 2_000;
  const b = await run('B', 0);
  const c = await run('C', 0);
  assert.deepEqual([b.source, c.source], ['ai', 'ai']);
  assert.equal(fetch.mock.callCount(), 14);
});

async function useAllButLastDailyCall() {
  const day = 86_400_000;
  fetch.mock.mockImplementation(() => reply({ index: 1 }));
  for (let i = 0; i < 19; i++) {
    await post({ ...idea, query: idea.query + i });
    store.now += 60_000;
  }
  store.now = day - 120_000;
  return day;
}

function mockDeadlines(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  });
  return (ms) => {
    store.now += ms;
    now += ms;
    t.mock.timers.tick(ms);
  };
}

for (const [elapsed, remaining] of [
  [1_000, '2'],
  [4_000, '0'],
  [15_100, '0'],
  [16_900, '0'],
]) {
  test(`a delayed refusal ACK reports the remaining cooldown after ${elapsed}ms`, async (t) => {
    const advance = mockDeadlines(t);
    fetch.mock.mockImplementationOnce(
      () =>
        new Response(null, { status: 503, headers: { 'retry-after': '3' } }),
    );
    assert.equal((await post(idea)).headers.get('retry-after'), '3');
    const ack = Promise.withResolvers();
    const atomic = store.atomic.bind(store);
    t.mock.method(store, 'atomic', async (update) => {
      const value = await atomic(update);
      await ack.promise;
      return value;
    });
    const blocked = app.post(idea, 'bob');
    await flush();
    assert.equal(store.atomic.mock.callCount(), 1);
    const committed = structuredClone(store.state);
    advance(elapsed);
    ack.resolve();
    const response = await blocked;
    assert.equal((await response.json()).note, 'rate-limited');
    assert.equal(response.headers.get('retry-after'), remaining);
    assert.deepEqual(store.state, committed);
    assert.equal(fetch.mock.callCount(), 1);
    if (elapsed < 3_000) {
      assert.equal((await post(idea)).headers.get('retry-after'), remaining);
      assert.equal(fetch.mock.callCount(), 1);
      advance(3_000 - elapsed);
    }
    fetch.mock.mockImplementationOnce(() => reply({ index: 1 }));
    assert.equal((await (await post(idea)).json()).source, 'ai');
    assert.equal(fetch.mock.callCount(), 2);
    assert.equal(store.state.sequence, 2);
  });
}

for (const [status, elapsed, remaining] of [
  [503, 1_000, '2'],
  [503, 4_000, null],
  [429, 1_000, '2'],
  [429, 4_000, '0'],
]) {
  test(`a short settlement ACK delay of ${elapsed}ms does not restart a ${status} cooldown`, async (t) => {
    const advance = mockDeadlines(t);
    const release = holdSettlement(t, store);
    fetch.mock.mockImplementationOnce(
      () => new Response(null, { status, headers: { 'retry-after': '3' } }),
    );
    const pending = post(idea);
    await flush();
    assert.equal(store.state.cooldownUntil, 3_000);
    assert.equal(store.state.pending, false);
    advance(elapsed);
    release();
    const result = await pending;
    assert.equal(
      (await result.json()).note,
      status === 429 ? 'rate-limited' : 'fallback',
    );
    assert.equal(result.headers.get('retry-after'), remaining);
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(store.state.sequence, 1);
    if (elapsed < 3_000) {
      assert.equal((await post(idea)).headers.get('retry-after'), remaining);
      assert.equal(fetch.mock.callCount(), 1);
      advance(3_000 - elapsed);
    }
    fetch.mock.mockImplementationOnce(() => reply({ index: 1 }));
    assert.equal((await (await post(idea)).json()).source, 'ai');
    assert.equal(fetch.mock.callCount(), 2);
  });
}

for (const [status, note, seconds] of [
  [429, 'rate-limited', '163'],
  [503, 'fallback', '163'],
  [402, 'quota-exhausted', null],
  [200, 'timeout', null],
]) {
  test(`a delayed settlement ACK for ${status} reports only the current committed restriction`, async (t) => {
    const advance = mockDeadlines(t);
    const release = holdSettlement(t, store);
    fetch.mock.mockImplementationOnce(() =>
      status === 200
        ? reply({ index: 1 })
        : new Response(null, { status, headers: { 'retry-after': '180' } }),
    );
    const pending = post(idea);
    await flush();
    assert.equal(store.state.pending, false);
    const committed = structuredClone(store.state);
    const joined = post(idea);
    await flush();
    advance(17_000);
    for (const result of await Promise.all([pending, joined])) {
      const body = await result.json();
      assert.equal(body.source, 'mock');
      assert.equal(body.note, note);
      assert.equal(result.headers.get('retry-after'), seconds);
    }
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(store.state.sequence, 1);
    assert.deepEqual(store.state, committed);
    release();
    await flush();
    if (seconds) {
      advance(60_000);
      const other = instance(store, { openai: fakeOpenAI() });
      const blocked = await other.post(idea);
      assert.equal(blocked.headers.get('retry-after'), '103');
      assert.equal(fetch.mock.callCount(), 1);
      advance(103_000);
    }
    fetch.mock.mockImplementationOnce(() => reply({ index: 1 }));
    const retry = await (await post(idea)).json();
    if (status === 402) assert.equal(retry.note, 'quota-exhausted');
    else assert.equal(retry.source, 'ai');
    assert.equal(fetch.mock.callCount(), status === 402 ? 1 : 2);
    assert.equal(store.state.sequence, fetch.mock.callCount());
  });
}

test('an ACK between two waiter deadlines does not restart the provider cooldown', async (t) => {
  const advance = mockDeadlines(t);
  const release = holdSettlement(t, store);
  fetch.mock.mockImplementationOnce(
    () =>
      new Response(null, { status: 429, headers: { 'retry-after': '180' } }),
  );
  const first = post(idea);
  await flush();
  advance(3_000);
  const joined = post(idea);
  await flush();
  advance(14_000);
  assert.equal((await first).headers.get('retry-after'), '163');
  advance(1_000);
  release();
  assert.equal((await joined).headers.get('retry-after'), '162');
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(store.state.sequence, 1);
});

test('a delayed ACK on call 20 keeps its private daily wait while another ticket is active', async (t) => {
  await useAllButLastDailyCall();
  const advance = mockDeadlines(t);
  const release = holdSettlement(t, store);
  const pending = post(idea);
  await flush();
  advance(10_000);
  const other = instance(store, { openai: fakeOpenAI() });
  const gate = Promise.withResolvers();
  fetch.mock.mockImplementationOnce(() => gate.promise);
  const bob = other.post(idea, 'bob');
  await flush();
  advance(7_000);
  const result = await pending;
  assert.equal((await result.json()).note, 'timeout');
  assert.equal(result.headers.get('retry-after'), '103');
  assert.equal(store.state.pending, true);
  gate.resolve(reply({ index: 1 }));
  assert.equal((await (await bob).json()).source, 'ai');
  advance(60_000);
  assert.equal((await other.post(idea)).headers.get('retry-after'), '43');
  assert.equal(store.state.sequence, 21);
  release();
  await flush();
  advance(43_000);
  assert.equal((await (await post(idea)).json()).source, 'ai');
  assert.equal(fetch.mock.callCount(), 22);
});

for (const mode of [
  'pending',
  'stalled',
  'unconfirmed',
  'expired',
  'cancelled',
]) {
  test(`settlement readback stays bounded and fail-closed when ${mode}`, async (t) => {
    const advance = mockDeadlines(t);
    const settlement = Promise.withResolvers();
    const read = Promise.withResolvers();
    const caller = new AbortController();
    const atomic = store.atomic.bind(store);
    let calls = 0;
    t.mock.method(store, 'atomic', async (update) => {
      const n = ++calls;
      if (n === 2) await settlement.promise;
      const value = await atomic(update);
      if (n === 3 && mode === 'unconfirmed') return false;
      if (n === 3 && mode !== 'pending') await read.promise;
      return value;
    });
    fetch.mock.mockImplementationOnce(() => reply({ index: 1 }));
    const pending = post(idea, undefined, caller.signal);
    await flush();
    advance(17_000);
    await flush();
    assert.equal(calls, 3);
    if (mode === 'cancelled') caller.abort();
    if (mode === 'expired') now += 60_000;
    if (mode === 'stalled') advance(250);
    else read.resolve();
    const response = await pending;
    const body = await response.json();
    assert.equal(body.source, 'mock');
    if (mode === 'cancelled') assert.equal(response.status, 499);
    else if (mode === 'expired' || mode === 'unconfirmed')
      assert.equal(body.note, 'rules');
    else assert.equal(response.headers.get('retry-after'), '60');
    assert.equal(store.state.pending, true);
    assert.equal((await (await post(idea)).json()).note, 'rate-limited');
    assert.equal(store.state.sequence, 1);
    assert.equal(fetch.mock.callCount(), 1);
    read.resolve();
    settlement.resolve();
    await flush();
    assert.equal(store.state.pending, false);
  });
}

test('a late success after the last waiter times out cannot bypass the announced cooldown', async (t) => {
  const advance = mockDeadlines(t);
  const late = Promise.withResolvers();
  const slow = instance(store, {
    openai: fakeOpenAI(),
    verify: () => {
      advance(3_000);
      return principal('alice');
    },
  });
  fetch.mock.mockImplementationOnce(() => late.promise);
  const pending = slow.post(idea);
  await flush();
  advance(14_000);
  const result = await pending;
  assert.equal(result.headers.get('retry-after'), '60');
  assert.equal(store.state.pending, true);
  advance(100);
  late.resolve(reply({ index: 1 }));
  await flush();
  assert.equal(store.state.pending, false);
  const blocked = await app.post(idea, 'bob');
  assert.equal(blocked.headers.get('retry-after'), '60');
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(store.state.sequence, 1);
});

test('3s verification + 14s provider wait exposes the shared timeout and permits a later retry', async (t) => {
  const advance = mockDeadlines(t);
  const verified = Promise.withResolvers();
  const slow = instance(store, {
    openai: fakeOpenAI(),
    verify: () => verified.promise,
  });
  fetch.mock.mockImplementationOnce(
    (_, { signal }) =>
      new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), {
          once: true,
        });
      }),
  );
  const pending = slow.post(idea);
  await flush();
  advance(3_000);
  verified.resolve(principal('alice'));
  await flush();
  assert.equal(fetch.mock.callCount(), 1);
  advance(14_000);
  const result = await pending;
  assert.equal((await result.json()).note, 'timeout');
  assert.equal(result.headers.get('retry-after'), '60');
  await flush();
  assert.equal(store.state.pending, false);
  assert.equal(store.state.sequence, 1);
  assert.equal(store.state.cooldownUntil, store.now + 60_000);
  advance(59_999);
  const blocked = await app.post(idea, 'bob');
  assert.equal(blocked.headers.get('retry-after'), '1');
  assert.equal(fetch.mock.callCount(), 1);
  advance(1);
  fetch.mock.mockImplementationOnce(() => reply({ index: 1 }));
  assert.equal((await (await post(idea)).json()).source, 'ai');
  assert.equal(fetch.mock.callCount(), 2);
});

for (const [delay, committed] of [
  [15_100, false],
  [15_100, true],
  [17_000, false],
]) {
  test(`slow reservation (${delay}ms, committed: ${committed}) times out without a provider cooldown`, async (t) => {
    const advance = mockDeadlines(t);
    const gate = Promise.withResolvers();
    const atomic = store.atomic.bind(store);
    t.mock.method(store, 'atomic', async (update) => {
      if (!committed) await gate.promise;
      const value = await atomic(update);
      if (committed) await gate.promise;
      return value;
    });
    const pending = post(idea);
    await flush();
    assert.equal(store.atomic.mock.callCount(), 1);
    advance(delay);
    gate.resolve();
    const result = await pending;
    assert.equal((await result.json()).note, 'timeout');
    assert.equal(result.headers.get('retry-after'), null);
    await flush();
    assert.equal(store.state.sequence, committed ? 1 : 0);
    assert.equal(store.state.pending, false);
    assert.ok(store.state.cooldownUntil <= store.now);
    assert.equal(fetch.mock.callCount(), 0);
    fetch.mock.mockImplementationOnce(() => reply({ index: 1 }));
    assert.equal((await (await post(idea)).json()).source, 'ai');
  });
}

test('a delayed reservation ACK on call 20 keeps the daily wait without sending the model', async (t) => {
  const day = await useAllButLastDailyCall();
  const advance = mockDeadlines(t);
  const ack = Promise.withResolvers();
  const slow = instance(
    {
      async atomic(update) {
        const value = await store.atomic(update);
        await ack.promise;
        return value;
      },
    },
    { openai: fakeOpenAI() },
  );
  const pending = slow.post(idea);
  await flush();
  assert.equal(store.state.pending, true);
  advance(15_100);
  ack.resolve();
  const result = await pending;
  assert.equal((await result.json()).note, 'timeout');
  assert.equal(result.headers.get('retry-after'), '105');
  assert.equal(store.state.pending, false);
  assert.equal(store.state.cooldownUntil, store.now);
  const blocked = await post(idea);
  assert.equal(blocked.headers.get('retry-after'), '105');
  assert.equal(store.state.sequence, 20);
  assert.equal(fetch.mock.callCount(), 19);
  advance(day - store.now);
  assert.equal((await (await post(idea)).json()).source, 'ai');
  assert.equal(fetch.mock.callCount(), 20);
});

for (const [mode, note, seconds] of [
  ['fresh', 'rate-limited', '164'],
  ['stalled', 'rate-limited', '180'],
  ['failed', 'rate-limited', '180'],
  ['invalid', 'rate-limited', '180'],
  ['late ACK', 'rate-limited', '180'],
  ['missing ACK', 'timeout', '60'],
  ['expired', 'rules', null],
]) {
  test(`a 429 crossing the waiter deadline keeps only confirmed limits: ${mode}`, async (t) => {
    const advance = mockDeadlines(t);
    const ack = Promise.withResolvers();
    const read = Promise.withResolvers();
    let transactions = 0;
    const slow = instance(
      {
        async atomic(update) {
          const n = ++transactions;
          const value = await store.atomic(update);
          if (n === 2) await ack.promise;
          if (n === 3) {
            if (mode === 'failed') throw Error('read unavailable');
            if (mode === 'invalid') return false;
            await read.promise;
          }
          return value;
        },
      },
      { openai: fakeOpenAI() },
    );
    fetch.mock.mockImplementationOnce(
      () =>
        new Response(null, { status: 429, headers: { 'retry-after': '180' } }),
    );
    const first = slow.post(idea);
    await flush();
    // Only the first waiter's read stalls. Its peer sees the live store clock.
    const joined = mode === 'stalled' ? slow.post(idea) : null;
    await flush();
    advance(16_900);
    if (mode !== 'late ACK' && mode !== 'missing ACK') ack.resolve();
    await flush();
    advance(100);
    await flush();
    assert.equal(transactions, joined ? 4 : 3);
    if (joined) {
      const other = await joined;
      assert.equal((await other.json()).note, 'rate-limited');
      assert.equal(other.headers.get('retry-after'), '164');
    }
    if (mode === 'expired') now += 60_000;
    if (mode === 'fresh') read.resolve();
    if (mode === 'late ACK') ack.resolve();
    await flush();
    advance(250);
    const result = await first;
    const body = await result.json();
    assert.equal(body.source, 'mock');
    assert.equal(body.note, note);
    assert.equal(result.headers.get('retry-after'), seconds);
    ack.resolve();
    read.resolve();
    await flush();
    const blocked = await app.post(idea, 'bob');
    assert.equal(blocked.headers.get('retry-after'), '163');
    assert.equal(store.state.sequence, 1);
    assert.equal(fetch.mock.callCount(), 1);
  });
}

test('an ACK during readback preserves the private wait without exposing the AI answer to an expired waiter', async (t) => {
  await useAllButLastDailyCall();
  const advance = mockDeadlines(t);
  const verified = Promise.withResolvers();
  const release = holdSettlement(t, store);
  const read = Promise.withResolvers();
  let transactions = 0;
  const slow = instance(
    {
      async atomic(update) {
        const n = ++transactions;
        const value = await store.atomic(update);
        if (n === 3) await read.promise;
        return value;
      },
    },
    { openai: fakeOpenAI(), verify: () => verified.promise },
  );
  const first = slow.post(idea);
  await flush();
  advance(3_000);
  verified.resolve(principal('alice'));
  await flush();
  advance(1_000);
  const peer = slow.post(idea);
  await flush();
  advance(13_000);
  await flush();
  assert.equal(transactions, 3);
  advance(100);
  release();
  await flush();
  advance(150);
  const response = await first;
  read.resolve();
  assert.equal((await (await peer).json()).source, 'ai');
  const body = await response.json();
  assert.equal(body.source, 'mock');
  assert.equal(body.note, 'timeout');
  assert.equal(response.headers.get('retry-after'), '117');
  assert.equal(store.state.sequence, 20);
  assert.equal(fetch.mock.callCount(), 20);
});

test('a deadline during verification stays fail-closed even if a grant arrives later', async (t) => {
  const advance = mockDeadlines(t);
  const verified = Promise.withResolvers();
  const pending = instance(store, {
    openai: fakeOpenAI(),
    verify: () => verified.promise,
  }).post(idea);
  await flush();
  advance(17_000);
  const result = await pending;
  assert.equal((await result.json()).note, 'rules');
  assert.equal(result.headers.get('retry-after'), null);
  verified.resolve(principal('alice'));
  await flush();
  assert.equal(store.state.sequence, 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test('slow settlement preserves the daily wait when a timely success times out', async (t) => {
  const day = await useAllButLastDailyCall();
  const other = instance(store, { openai: fakeOpenAI() });
  const advance = mockDeadlines(t);
  const gate = Promise.withResolvers();
  const atomic = store.atomic.bind(store);
  t.mock.method(store, 'atomic', async (update) => {
    if (store.state.pending) await gate.promise;
    return atomic(update);
  });
  const pending = post(idea);
  await flush();
  assert.equal(store.atomic.mock.callCount(), 2); // Already settling.
  const signal = fetch.mock.calls.at(-1).arguments[1].signal;
  assert.equal(signal.aborted, false);
  advance(15_100);
  assert.equal(signal.aborted, true);
  gate.resolve();
  const result = await pending;
  assert.equal((await result.json()).note, 'timeout');
  assert.equal(result.headers.get('retry-after'), '105');
  assert.equal(store.state.pending, false);
  const blocked = await other.post(idea);
  assert.equal((await blocked.json()).note, 'rate-limited');
  assert.equal(blocked.headers.get('retry-after'), '105');
  assert.equal(store.state.sequence, 20);
  assert.equal(fetch.mock.callCount(), 20);
  assert.equal((await (await other.post(idea, 'bob')).json()).source, 'ai');
  store.now = day;
  assert.equal((await (await post(idea)).json()).source, 'ai');
  assert.equal(fetch.mock.callCount(), 22); // The timed-out result was not cached.
});

test('the daily wait is private to the subject, even on a timeout at the limit', async () => {
  const other = instance(store, { openai: fakeOpenAI() });
  const day = await useAllButLastDailyCall();
  fetch.mock.mockImplementationOnce(() => {
    throw new DOMException('unknown outcome', 'TimeoutError');
  });
  assert.equal((await post(idea)).headers.get('retry-after'), '120');
  assert.equal(store.state.cooldownUntil, day - 60_000);
  store.now += 60_000;
  assert.equal((await other.post(idea)).headers.get('retry-after'), '60');
  assert.equal((await (await other.post(idea, 'bob')).json()).source, 'ai');
  store.now = day - 1;
  assert.equal((await post(idea)).headers.get('retry-after'), '1');
  assert.equal(store.state.sequence, 21);
  store.now = day;
  assert.equal((await (await post(idea)).json()).source, 'ai');
  assert.equal(fetch.mock.callCount(), 22);
});

test('one upstream 429 consumes quota and local denials report remaining shared time', async () => {
  fetch.mock.mockImplementation(
    () =>
      new Response(null, { status: 429, headers: { 'retry-after': '120' } }),
  );
  for (let i = 0; i < 13; i++) {
    const response = await post({ query: 'busy', ids });
    assert.equal((await response.json()).note, 'rate-limited');
    assert.equal(response.headers.get('retry-after'), String(120 - i));
    store.now += 1000;
  }
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(store.state.sequence, 1);
});

test('OpenAI billing failures do not offer a timed retry and never expose upstream data', async () => {
  const input = { query: 'billing', ids };
  for (const error of [
    { code: 'insufficient_quota' },
    { type: 'insufficient_quota' },
    { code: 'credit_balance_exhausted' },
    { code: 'project_spend_limit_exceeded' },
    { code: 'rate_limit_exceeded' },
  ]) {
    resetScope(); // Independent provider billing scopes, never reset on a retry.
    const failed = Response.json(
      { error: { ...error, message: 'private' } },
      {
        status: 429,
        headers: { 'retry-after': '120' },
      },
    );
    fetch.mock.mockImplementation(() => failed);
    const response = await post(input);
    const result = await response.json();
    const temporary = error.code === 'rate_limit_exceeded';
    assert.equal(result.note, temporary ? 'rate-limited' : 'quota-exhausted');
    assert.equal(result.source, 'mock');
    assert.equal(response.headers.get('retry-after'), temporary ? '120' : null);
    assert.doesNotMatch(JSON.stringify(result), /private|insufficient_quota/);
    assert.equal(failed.bodyUsed, true);
    store.now += 120000;
    if (!temporary) {
      const other = instance(store, { openai: fakeOpenAI() });
      assert.equal(
        (await (await other.post(input, 'bob')).json()).note,
        'quota-exhausted',
      );
    }
  }
  fetch.mock.mockImplementation(() => reply({ axis: 'team', order: [1] }));
  assert.equal((await (await post(input)).json()).provider, 'openai');
  assert.equal(fetch.mock.callCount(), 6);
});

for (const status of [429, 500]) {
  test(`OpenAI ${status} releases oversized or unused error streams`, async () => {
    let cancelled = false;
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(16_384));
      },
      cancel() {
        cancelled = true;
      },
    });
    fetch.mock.mockImplementation(() => new Response(stream, { status }));
    const result = await (await post({ query: 'large error', ids })).json();
    assert.equal(result.note, status === 429 ? 'rate-limited' : 'fallback');
    assert.equal(cancelled, true);
  });
}

const flush = () => new Promise((resolve) => setImmediate(resolve));
test('Alpha → Beta cancels the last waiter, discards late Alpha and protects a new Alpha flight', async () => {
  const alpha = { query: 'Alpha', ids };
  const old = Promise.withResolvers();
  const fresh = Promise.withResolvers();
  const answer = () => reply({ axis: 'team', order: [1] });
  const controller = new AbortController();
  fetch.mock.mockImplementation(() => old.promise);
  const first = post(alpha, undefined, controller.signal);
  await flush();
  const upstream = fetch.mock.calls[0].arguments[1].signal;
  controller.abort();
  fetch.mock.mockImplementation(answer);
  // The old ticket remains held until the provider settles, even on cancellation.
  assert.equal((await first).status, 499);
  assert.equal(
    (await (await post({ query: 'Beta', ids })).json()).note,
    'rate-limited',
  );
  assert.equal(fetch.mock.callCount(), 1);
  old.resolve(answer());
  await flush();
  const beta = await post({ query: 'Beta', ids });
  assert.equal((await beta.json()).provider, 'openai');
  fetch.mock.mockImplementation(() => fresh.promise);
  const second = post(alpha);
  await flush();
  const joined = post(alpha);
  await flush();
  fresh.resolve(reply({ axis: 'team', order: [2] }));
  for (const response of [await second, await joined, await post(alpha)])
    assert.equal((await response.json()).picks[0].id, ids[1]);
  assert.equal(upstream.aborted, true);
  assert.equal(fetch.mock.callCount(), 3);
});

test('aborting one of two Web waiters preserves the call and its validated cache', async () => {
  const input = { query: 'Shared', ids };
  const a = new AbortController();
  const b = new AbortController();
  const held = Promise.withResolvers();
  fetch.mock.mockImplementation(() => held.promise);
  const first = post(input, undefined, a.signal);
  const second = post(input, undefined, b.signal);
  await flush();
  a.abort();
  assert.equal(fetch.mock.calls[0].arguments[1].signal.aborted, false);
  held.resolve(reply({ axis: 'team', order: [1] }));
  await first;
  assert.equal((await (await second).json()).provider, 'openai');
  assert.equal((await (await post(input)).json()).provider, 'openai');
  assert.equal(fetch.mock.callCount(), 1);
});

test('Node disconnect releases the upstream signal and does not write to a closed response', async () => {
  const req = Object.assign(
    Readable.from([Buffer.from(JSON.stringify({ query: 'disconnect', ids }))]),
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      socket: { remoteAddress: '127.0.0.1' },
    },
  );
  const res = new EventEmitter();
  const held = Promise.withResolvers();
  fetch.mock.mockImplementation(() => held.promise);
  const pending = serveOverview(req, res);
  await flush();
  const upstream = fetch.mock.calls[0].arguments[1].signal;
  assert.equal(upstream.aborted, false);
  res.emit('close');
  held.reject(new DOMException('cancelled', 'AbortError'));
  await pending;
  assert.equal(upstream.aborted, true);
  assert.equal(res.listenerCount('close'), 0);
});

test('the shared deadline still aborts fetch and cleans up all waiter listeners', async (t) => {
  const deadline = new AbortController();
  t.mock.method(AbortSignal, 'timeout', (ms) =>
    ms === 15000 ? deadline.signal : new AbortController().signal,
  );
  fetch.mock.mockImplementation(
    (_, { signal }) =>
      new Promise((_, reject) =>
        signal.addEventListener(
          'abort',
          () => reject(new DOMException('aborted', 'AbortError')),
          {
            once: true,
          },
        ),
      ),
  );
  // Test the exact signals passed to the gateway. Node's Request constructor
  // can add its own follower on an outer controller before our handler runs.
  const requests = Array.from({ length: 2 }, () =>
    app.attest(
      new Request('https://demo.invalid/api/ai-overview', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: 'deadline signal', ids }),
      }),
      'shared-timeout',
    ),
  );
  const calls = requests.map((req) => app.handleOverviewRequest(req));
  await flush();
  deadline.abort(new DOMException('deadline', 'TimeoutError'));
  for (const result of await Promise.all(calls))
    assert.equal((await result.json()).note, 'timeout');
  for (const req of requests)
    assert.equal(getEventListeners(req.signal, 'abort').length, 0);
  assert.equal(fetch.mock.callCount(), 1);
});

test('two leaving waiters abort only once and a pre-aborted request spends nothing', async () => {
  const input = { query: 'abandoned', ids };
  const a = new AbortController();
  const b = new AbortController();
  const held = Promise.withResolvers();
  fetch.mock.mockImplementation(() => held.promise);
  const first = generateOverview(input, 'one', a.signal);
  const second = generateOverview(input, 'one', b.signal);
  await flush();
  const upstream = fetch.mock.calls[0].arguments[1].signal;
  a.abort();
  assert.equal(upstream.aborted, false);
  b.abort();
  assert.equal(upstream.aborted, true);
  held.resolve(reply({ axis: 'team', order: [1] }));
  assert.equal((await first).status, 499);
  assert.equal((await second).status, 499);
  assert.equal((await post(input, undefined, b.signal)).status, 499);
  assert.equal(fetch.mock.callCount(), 1);
});

for (const [name, note, code] of [
  ['TimeoutError', 'timeout'],
  ['APIConnectionTimeoutError', 'timeout'],
  ['AbortError', 'fallback'],
  ['Error', 'timeout', 'ETIMEDOUT'],
  ['Error', 'fallback', 'ABORT_ERR'],
]) {
  test(`adapter ${code ?? name} before the gateway deadline holds both instances for 60s`, async () => {
    const other = instance(store, { openai: fakeOpenAI() });
    fetch.mock.mockImplementationOnce(() => {
      if (code) throw Object.assign(new Error('private'), { code });
      throw new DOMException('private', name);
    });
    const first = await post(idea);
    assert.equal(first.status, 200);
    assert.equal((await first.json()).note, note);
    assert.equal(fetch.mock.calls[0].arguments[1].signal.aborted, false);
    assert.equal(first.headers.get('retry-after'), '60');
    assert.equal(store.state.pending, false);
    assert.equal(store.state.cooldownUntil, 60_000);

    fetch.mock.mockImplementation(() => reply({ index: 1 }));
    for (const [ms, seconds] of [
      [0, '60'],
      [59_999, '1'],
    ]) {
      store.now = ms;
      for (const worker of [app, other]) {
        const blocked = await worker.post(
          idea,
          worker === app ? 'alice' : 'bob',
        );
        assert.equal((await blocked.json()).note, 'rate-limited');
        assert.equal(blocked.headers.get('retry-after'), seconds);
      }
      assert.equal(fetch.mock.callCount(), 1);
      assert.equal(store.state.sequence, 1);
    }
    store.now = 60_000;
    const retry = await other.post(idea, 'bob');
    assert.equal((await retry.json()).source, 'ai');
    assert.equal(retry.headers.get('retry-after'), null);
    assert.equal(fetch.mock.callCount(), 2);
    assert.equal(store.state.sequence, 2);
  });
}

test('ordinary provider errors do not impose an interruption cooldown', async () => {
  fetch.mock.mockImplementationOnce(() => {
    throw new Error('private TimeoutError text');
  });
  const result = await post(idea);
  assert.equal((await result.json()).note, 'fallback');
  assert.equal(result.headers.get('retry-after'), null);
  fetch.mock.mockImplementation(() => reply({ index: 1 }));
  assert.equal((await (await post(idea)).json()).source, 'ai');
  assert.equal(store.state.sequence, 2);
});

test('a cancelled OpenAI attempt can still settle an RFC850 429 across instances', async () => {
  const c = new AbortController();
  const late = Promise.withResolvers();
  fetch.mock.mockImplementationOnce(() => late.promise);
  const other = instance(store, { openai: fakeOpenAI() });
  const first = post(idea, undefined, c.signal);
  await flush();
  c.abort();
  assert.equal((await first).status, 499);
  assert.equal(fetch.mock.calls[0].arguments[1].signal.aborted, true);
  assert.equal(store.state.pending, true);
  assert.equal(
    (await (await other.post(idea, 'bob')).json()).note,
    'rate-limited',
  );
  late.resolve(
    new Response(null, {
      status: 429,
      headers: {
        date: 'Sun Nov  6 08:46:37 1994',
        'retry-after': 'Sunday, 06-Nov-94 08:49:37 GMT',
      },
    }),
  );
  await flush();
  assert.equal(store.state.pending, false);
  assert.equal(store.state.cooldownUntil, 180000);
  for (const ms of [0, 59_999, 60_000]) {
    store.now = ms;
    const blocked = await other.post(idea, 'bob');
    assert.equal(
      blocked.headers.get('retry-after'),
      String(Math.ceil((180000 - ms) / 1000)),
    );
    assert.equal(store.state.sequence, 1);
  }
  store.now = 179999;
  assert.equal((await other.post(idea, 'bob')).headers.get('retry-after'), '1');
  assert.equal(fetch.mock.callCount(), 1);
  store.now = 180000;
  fetch.mock.mockImplementation(() => reply({ index: 1 }));
  assert.equal((await (await other.post(idea, 'bob')).json()).source, 'ai');
  assert.equal(store.state.sequence, 2);
});

test('revocation denies a new join or cache hit but cannot recall a dispatch on an unexpired grant', async () => {
  let allowed = true;
  const held = Promise.withResolvers();
  fetch.mock.mockImplementationOnce(() => held.promise);
  app = instance(store, {
    openai: fakeOpenAI(),
    verify: () => ({ ...principal('alice'), authorized: allowed }),
  });
  const inflight = post(idea);
  await flush();
  allowed = false;
  assert.equal((await (await post(idea)).json()).note, 'rules');
  held.resolve(reply({ index: 1 }));
  assert.equal((await (await inflight).json()).source, 'ai');
  assert.equal((await (await post(idea)).json()).note, 'rules');
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(store.state.sequence, 1);
});

test('expiry suppresses a pending answer and prevents cache reuse by a new grant', async () => {
  const held = Promise.withResolvers();
  fetch.mock.mockImplementationOnce(() => held.promise);
  const first = post(idea);
  await flush();
  now += 61000;
  held.resolve(reply({ index: 1 }));
  assert.equal((await (await first).json()).note, 'rules');
  fetch.mock.mockImplementation(() => reply({ index: 1 }));
  assert.equal((await (await post(idea)).json()).source, 'ai');
  assert.equal(fetch.mock.callCount(), 2);
});

test('a Hanoi date change waiting for the atomic transaction cannot spend on a closed record', async () => {
  const midnight = Date.parse('2027-01-10T00:00:00+07:00');
  const old = now;
  try {
    now = midnight - 1000;
    const gated = instance(
      {
        atomic(update) {
          now = midnight;
          return store.atomic(update);
        },
      },
      { openai: fakeOpenAI() },
    );
    const result = await (await gated.post({ ...idea, ids: [ids[1]] })).json();
    assert.equal(result.source, 'mock');
    assert.equal(result.asOf, '2027-01-10');
    assert.equal(store.state.sequence, 0);
    assert.equal(fetch.mock.callCount(), 0);
  } finally {
    now = old;
  }
});

test('after a transport abort with unknown outcome there is no refund or instant retry', async () => {
  const c = new AbortController();
  fetch.mock.mockImplementationOnce(
    (_, { signal }) =>
      new Promise((_, reject) => {
        signal.addEventListener(
          'abort',
          () => reject(new DOMException('cancelled', 'AbortError')),
          { once: true },
        );
      }),
  );
  const first = post(idea, undefined, c.signal);
  await flush();
  c.abort();
  assert.equal((await first).status, 499);
  await flush();
  assert.equal(store.state.sequence, 1);
  assert.equal(store.state.pending, false);
  assert.equal(store.state.cooldownUntil, 60000);
  assert.equal((await post(idea)).headers.get('retry-after'), '60');
  assert.equal(fetch.mock.callCount(), 1);
});

for (const jump of [30_000, -30_000]) {
  test(`429 without Date keeps its absolute deadline across a ${jump}ms Node clock jump while reading the body`, async (t) => {
    now = Math.floor(now / 1000) * 1000;
    const start = now;
    t.mock.method(performance, 'now', () => store.now);
    const release = Promise.withResolvers();
    const pendingBody = new ReadableStream({
      async start(controller) {
        await release.promise;
        controller.enqueue(new TextEncoder().encode('{}'));
        controller.close();
      },
    });
    fetch.mock.mockImplementationOnce(
      () =>
        new Response(pendingBody, {
          status: 429,
          headers: { 'retry-after': new Date(start + 180_000).toUTCString() },
        }),
    );
    fetch.mock.mockImplementation(() => reply({ index: 1 }));
    const pending = post(idea);
    await flush();
    now += jump + 1000;
    store.now = 1000;
    release.resolve();
    const result = await pending;
    const until = store.state.cooldownUntil;
    const peer = instance(store, { openai: fakeOpenAI() });
    store.now = 150_000;
    const blocked = await peer.post(idea, 'bob');
    assert.deepEqual(
      {
        until,
        first: result.headers.get('retry-after'),
        at150: blocked.headers.get('retry-after'),
        calls: fetch.mock.callCount(),
      },
      { until: 180_000, first: '179', at150: '30', calls: 1 },
    );
    store.now = 179_999;
    assert.equal(
      (await peer.post(idea, 'bob')).headers.get('retry-after'),
      '1',
    );
    assert.equal(fetch.mock.callCount(), 1);
    store.now++;
    assert.equal((await (await peer.post(idea, 'bob')).json()).source, 'ai');
    assert.equal(fetch.mock.callCount(), 2);
  });
}

test('refusal readback can cross the provider deadline without a new admission', async (t) => {
  const advance = mockDeadlines(t);
  fetch.mock.mockImplementationOnce(
    () => new Response(null, { status: 429, headers: { 'retry-after': '20' } }),
  );
  await post(idea);
  const refusal = Promise.withResolvers();
  const read = Promise.withResolvers();
  const atomic = store.atomic.bind(store);
  let calls = 0;
  t.mock.method(store, 'atomic', async (update) => {
    const gate = ++calls === 1 ? refusal : read;
    const value = await atomic(update);
    await gate.promise;
    return value;
  });
  const pending = app.post(idea, 'bob');
  await flush();
  advance(14_900);
  refusal.resolve();
  await flush();
  advance(150);
  read.resolve();
  const response = await pending;
  assert.equal(response.headers.get('retry-after'), '6');
  assert.equal(calls, 2);
  assert.equal(store.state.sequence, 1);
  assert.equal(fetch.mock.callCount(), 1);
});
