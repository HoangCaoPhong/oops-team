import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { setImmediate as tick } from 'node:timers/promises';
import { POST } from '../api/ai-overview.mjs';
import { generateOverview, serveOverview } from '../server/overview.mjs';
import { createSummaryGateway } from '../server/summary-gateway.mjs';
import {
  fakeStore,
  instance,
  principal,
  input,
  response,
} from './summary-fixture.mjs';

const spoof = {
  'content-type': 'application/json',
  'x-forwarded-for': '192.0.2.1',
  'x-real-ip': '192.0.2.2',
  'x-user': 'admin',
  'x-origin-verified': 'true',
  origin: 'https://example.invalid',
};
const body = input('thử nghiệm');
const json = JSON.stringify(body);
const direct = (payload = json, headers = spoof) =>
  new Request('https://origin.invalid/api/ai-overview', {
    method: 'POST',
    body: payload,
    headers,
  });
const decode = async (promise) => (await promise).json();

function nodePair(payload = json) {
  const req = Object.assign(Readable.from([Buffer.from(payload)]), {
    method: 'POST',
    headers: spoof,
  });
  const res = Object.assign(new EventEmitter(), {
    writeHead(status, headers) {
      this.status = status;
      this.headers = headers;
      return this;
    },
    end(data) {
      this.data = JSON.parse(data);
      this.writableEnded = true;
    },
  });
  return { req, res };
}

beforeEach((t) => {
  process.env.AI_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  t.mock.method(globalThis, 'fetch', async () => response());
});

test('default Web, Node and standalone entries cannot be enabled by headers, extra arguments or provider selection', async () => {
  const store = fakeStore();
  const config = { enabled: true, store, verify: () => principal('alice') };
  // The public demo requires both explicit selection and a configured key.
  delete process.env.GEMINI_API_KEY;
  for (const provider of ['gemini', 'openai']) {
    process.env.AI_PROVIDER = provider;
    assert.equal((await decode(POST(direct(), config))).note, 'rules');
    assert.equal((await generateOverview(body, config)).json.note, 'rules');
    const { req, res } = nodePair();
    await serveOverview(req, res, config);
    assert.equal(res.data.note, 'rules');
    assert.equal(res.headers['cache-control'], 'no-store');
    if (provider === 'openai')
      assert.equal((await decode(instance(store).post(body))).note, 'rules');
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('missing adapters, direct-origin traffic and invalid identities have no access to cached or new answers', async () => {
  const store = fakeStore();
  for (const options of [
    { enabled: false },
    { enabled: 1 },
    { store: null },
    { verify: null },
    {
      verify() {
        throw Error('private-marker');
      },
    },
    { verify: async () => null },
  ]) {
    const answer = await decode(instance(store, options).post(body));
    assert.equal(answer.note, 'rules');
    assert.doesNotMatch(JSON.stringify(answer), /private-marker/);
  }
  const app = instance(store);
  assert.equal(
    (await decode(app.handleOverviewRequest(direct()))).note,
    'rules',
  );
  const { req, res } = nodePair();
  await app.serveOverview(req, res);
  assert.equal(res.data.note, 'rules');
  assert.equal(store.state.sequence, 0);
  let identity = principal('alice');
  const gated = instance(store, { verify: () => identity });
  assert.equal((await decode(gated.post(body))).source, 'ai');
  for (const bad of [
    { authenticated: false },
    { authorized: false },
    { originVerified: false },
    { originVerified: 'yes' },
    { expiresAt: Date.now() },
    { expiresAt: Infinity },
    { subject: '' },
    { subject: 'bad id' },
    { subject: 'a'.repeat(257) },
  ]) {
    identity = { ...principal('alice'), ...bad };
    assert.equal((await decode(gated.post(body))).note, 'rules');
  }
  identity = principal('bob');
  assert.equal((await decode(gated.post(body))).source, 'ai');
  assert.equal(fetch.mock.callCount(), 2);
  assert.doesNotMatch(JSON.stringify(store.state), /alice|bob|thử nghiệm/);
  assert.doesNotMatch(
    fetch.mock.calls[0].arguments[1].body,
    /alice|admin|192\.0\.2/,
  );
});

test('the verifier can bind trusted ingress to the exact body on both transports', async () => {
  const expected = createHash('sha256').update(json).digest('hex');
  const app = instance(fakeStore(), {
    verify: (_, signal, digest) =>
      !signal.aborted && digest === expected && principal('alice'),
  });
  assert.equal((await decode(app.post(json + ' '))).note, 'rules');
  assert.equal((await decode(app.post(json))).source, 'ai');
  for (const payload of [json + ' ', json]) {
    const { req, res } = nodePair(payload);
    await app.serveOverview(req, res);
    assert.equal(res.data.source, payload === json ? 'ai' : 'mock');
  }
  assert.equal(fetch.mock.callCount(), 1);
});

test('reservation outage and ambiguous settlement never disclose errors or permit an extra call after restart', async () => {
  const store = fakeStore();
  const broken = {
    atomic() {
      throw Error('private-marker');
    },
  };
  for (const bad of [
    broken,
    { atomic: async () => 99 },
    { ...store, state: null },
  ]) {
    const result = await decode(instance(bad).post(body));
    assert.equal(result.note, 'rules');
    assert.doesNotMatch(JSON.stringify(result), /private-marker/);
  }
  assert.equal(fetch.mock.callCount(), 0);
  const lost = {
    atomic: (update) =>
      store.state.pending ? broken.atomic() : store.atomic(update),
  };
  const result = await decode(instance(lost).post(body));
  assert.equal(result.note, 'rules');
  assert.doesNotMatch(JSON.stringify(result), /private-marker/);
  assert.equal(store.state.pending, true);
  store.now += 86_400_000;
  assert.equal(
    (await decode(instance(store).post(body, 'other'))).note,
    'rate-limited',
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test('two workers share rolling limits even if callers rotate IP headers or subjects', async () => {
  const store = fakeStore();
  const workers = [instance(store), instance(store)];
  for (let n = 0; n < 4; n++) {
    const result = await decode(
      workers[n % 2].post(input('search-' + n), 'alice', {
        headers: { ...spoof, 'x-forwarded-for': '192.0.2.' + n },
      }),
    );
    assert.equal(result.source, n < 3 ? 'ai' : 'mock');
  }
  for (let n = 0; n < 10; n++) {
    const result = await decode(workers[n % 2].post(body, 'subject-' + n));
    assert.equal(result.source, n < 9 ? 'ai' : 'mock');
  }
  assert.equal(fetch.mock.callCount(), 12);
  assert.equal(store.state.sequence, 12);
});

test('a late 429 after cancellation locks every worker for the remaining Retry-After', async () => {
  const store = fakeStore();
  const start = Promise.withResolvers(),
    finish = Promise.withResolvers();
  fetch.mock.mockImplementationOnce((_, options) => {
    start.resolve(options.signal);
    return finish.promise;
  });
  const controller = new AbortController();
  const a = instance(store),
    b = instance(store);
  const pending = decode(a.post(body, 'alice', { signal: controller.signal }));
  const upstream = await start.promise;
  assert.equal((await decode(b.post(body, 'bob'))).note, 'rate-limited');
  controller.abort();
  assert.equal((await pending).source, 'mock');
  // Remote transports abort with the last waiter. The store still settles the late reply.
  assert.equal(upstream.aborted, true);
  assert.equal(store.state.pending, true);
  assert.equal((await decode(b.post(body, 'bob'))).note, 'rate-limited');
  finish.resolve(
    new Response('private-marker', {
      status: 429,
      headers: { 'retry-after': '120' },
    }),
  );
  await tick();
  store.now += 119_000;
  const denied = await b.post(body, 'bob');
  assert.equal(denied.headers.get('retry-after'), '1');
  assert.equal((await denied.json()).note, 'rate-limited');
  assert.equal(fetch.mock.callCount(), 1);
  store.now += 1000;
  assert.equal((await decode(b.post(body, 'bob'))).source, 'ai');
  assert.equal(fetch.mock.callCount(), 2);
});

test('429 respects provider time, safely defaults malformed values and 402 persists across workers and days', async () => {
  const store = fakeStore();
  const app = instance(store);
  for (const [hint, seconds] of [
    ['-1', 60],
    ['private-marker', 60],
    ['Sat, 01 Jan 10000 00:00:00 GMT', 60],
    ['Wed, 21 Oct 2015 07:30:00 GMT', 120],
  ]) {
    fetch.mock.mockImplementationOnce(
      () =>
        new Response('private-marker', {
          status: 429,
          headers: {
            'retry-after': hint,
            date: 'Wed, 21 Oct 2015 07:28:00 GMT',
          },
        }),
    );
    const r = await app.post(body);
    assert.equal(r.headers.get('retry-after'), String(seconds));
    assert.doesNotMatch(await r.text(), /private-marker/);
    store.now += seconds * 1000;
  }
  fetch.mock.mockImplementationOnce(() => new Response(null, { status: 402 }));
  assert.equal((await decode(app.post(body))).note, 'quota-exhausted');
  store.now += 86_400_000;
  assert.equal(
    (await decode(instance(store).post(body, 'other'))).note,
    'quota-exhausted',
  );
  assert.equal(fetch.mock.callCount(), 5);
});

test('a provider adapter can classify an exhausted 429 without exposing private diagnostics', async () => {
  const store = fakeStore();
  const run = createSummaryGateway({
    enabled: true,
    store,
    verify: () => principal('alice'),
  });
  const result = await run(
    direct(),
    'query',
    () => {
      throw Object.assign(Error('private-marker'), {
        quotaExhausted: true,
        status: 429,
      });
    },
    new AbortController().signal,
  );
  assert.equal(result.note, 'quota-exhausted');
  assert.doesNotMatch(JSON.stringify(result), /private-marker/);
  assert.equal(
    (await decode(instance(store).post(body))).note,
    'quota-exhausted',
  );
  assert.equal(fetch.mock.callCount(), 0);
});

for (const mode of ['key only', 'no key', 'rules', 'gemini']) {
  test(`public Summary validates Web and Node requests with ${mode}`, async () => {
    if (mode === 'key only') delete process.env.AI_PROVIDER;
    if (mode === 'no key') delete process.env.GEMINI_API_KEY;
    if (mode === 'rules') process.env.AI_PROVIDER = 'rules';
    const type = 'application/json';
    for (const [contentType, payload, status] of [
      [undefined, body, 415],
      ['text/plain', body, 415],
      ['application/jsonp', body, 415],
      [type, { ...body, related: 'true' }, 400],
      [type, { ...body, related: null }, 400],
      [type, { ...body, provider: 'gemini' }, 400],
      [type, { ...body, profile: {} }, 400],
      [type + '; charset=UTF-8', { ...body, ids: [], related: false }, 200],
    ]) {
      const headers = contentType ? { 'content-type': contentType } : {};
      const raw = Buffer.from(JSON.stringify(payload));
      const web = await POST(direct(raw, headers));
      const { req, res } = nodePair(raw);
      req.headers = headers;
      await serveOverview(req, res);
      assert.equal(web.status, status);
      assert.equal(res.status, status);
      if (status === 200) {
        assert.equal((await web.json()).source, 'mock');
        assert.equal(res.data.source, 'mock');
      }
    }
    assert.equal(fetch.mock.callCount(), 0);
  });
}

test('only valid bounded JSON can reach auth, store or provider', async () => {
  const store = fakeStore();
  let checks = 0;
  const app = instance(store, {
    verify: () => {
      checks++;
      return principal('alice');
    },
  });
  const pad = 4000 - Buffer.byteLength(json);
  for (const invalid of [
    'null',
    '{',
    JSON.stringify({ ...body, ids: Array(9).fill(body.ids[0]) }),
    JSON.stringify({ ...body, query: 'x'.repeat(201) }),
    JSON.stringify({ ...body, related: 'true' }),
    JSON.stringify({ ...body, subject: 'admin' }),
    JSON.stringify({ ...body, provider: 'other' }),
    JSON.stringify({ ...body, lang: 'fa' }),
    JSON.stringify({ ...body, total: 0 }),
  ])
    assert.equal((await app.post(invalid)).status, 400);
  assert.equal(
    (await app.post(body, 'a', { headers: { 'content-type': 'text/plain' } }))
      .status,
    415,
  );
  assert.equal(
    (await app.post(body, 'a', { body: Uint8Array.of(34, 255, 34) })).status,
    400,
  );
  const stream = new ReadableStream({
    start(controller) {
      const bytes = Buffer.from(json + ' '.repeat(pad + 1));
      controller.enqueue(bytes.subarray(0, 4000));
      controller.enqueue(bytes.subarray(4000));
      controller.close();
    },
  });
  assert.equal(
    (
      await app.post(body, 'a', {
        body: stream,
        duplex: 'half',
        headers: { ...spoof, 'content-length': '20' },
      })
    ).status,
    413,
  );
  const { req, res } = nodePair(json + ' '.repeat(pad + 1));
  await app.serveOverview(req, res);
  assert.equal(res.status, 413);
  assert.equal(checks, 0);
  assert.equal(store.state.sequence, 0);
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal((await decode(app.post(json + ' '.repeat(pad)))).source, 'ai');
  assert.equal(checks, 1);
});

test('cancelling a stalled request, auth or a queued reservation never dispatches', async () => {
  const store = fakeStore();
  const controller = new AbortController();
  let cancelled = false;
  const pending = instance(store).post(body, 'alice', {
    body: new ReadableStream({
      cancel() {
        cancelled = true;
      },
    }),
    duplex: 'half',
    signal: controller.signal,
  });
  await tick();
  controller.abort();
  assert.equal((await pending).status, 408);
  assert.equal(cancelled, true);

  for (const phase of ['auth', 'reservation']) {
    const begun = Promise.withResolvers(),
      release = Promise.withResolvers();
    const c = new AbortController();
    const wait = () => {
      begun.resolve();
      return release.promise;
    };
    const app =
      phase === 'auth'
        ? instance(store, {
            verify: async () => {
              await wait();
              return principal('a');
            },
          })
        : instance({
            atomic: async (update) => {
              await wait();
              return store.atomic(update);
            },
          });
    const stopped = app.post(body, 'a', { signal: c.signal });
    await begun.promise;
    c.abort();
    assert.equal((await decode(stopped)).source, 'mock');
    release.resolve();
    await tick();
  }
  assert.equal(store.state.sequence, 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test('expiry while awaiting admission prevents dispatch even when the reservation committed', async (t) => {
  const store = fakeStore();
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  const app = instance({
    atomic: async (update) => {
      const value = await store.atomic(update);
      now += 60000;
      return value;
    },
  });
  assert.equal((await decode(app.post(body))).source, 'mock');
  assert.equal(store.state.sequence, 1);
  assert.equal(store.state.pending, false);
  assert.equal(fetch.mock.callCount(), 0);
});

test('one cancelled waiter does not cancel another or duplicate charges', async () => {
  const store = fakeStore(),
    app = instance(store);
  const finish = Promise.withResolvers();
  fetch.mock.mockImplementationOnce(() => finish.promise);
  const c = new AbortController();
  const first = app.post(body, 'alice', { signal: c.signal });
  const other = app.post(body);
  await tick();
  c.abort();
  assert.equal((await decode(first)).source, 'mock');
  finish.resolve(response());
  assert.equal((await decode(other)).source, 'ai');
  assert.equal((await decode(app.post(body))).source, 'ai');
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(store.state.sequence, 1);
});

test('Node disconnect suppresses writes and late success cannot populate cache or refund a call', async () => {
  const store = fakeStore(),
    app = instance(store);
  const start = Promise.withResolvers(),
    finish = Promise.withResolvers();
  fetch.mock.mockImplementationOnce(() => {
    start.resolve();
    return finish.promise;
  });
  const { req, res } = nodePair();
  const serving = app.serveOverview(app.attest(req, 'alice'), res);
  await start.promise;
  res.emit('close');
  await serving;
  assert.equal(res.status, undefined);
  assert.equal(res.listenerCount('close'), 0);
  assert.equal(store.state.pending, true);
  finish.resolve(response());
  await tick();
  assert.equal(store.state.pending, false);
  assert.equal(store.state.sequence, 1);
  assert.equal((await decode(app.post(body))).source, 'ai');
  assert.equal(fetch.mock.callCount(), 2);
});

test('separate deadlines stop stalled bodies and upstream work without a real timeout', async (t) => {
  const controls = new Map();
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    const c = new AbortController();
    controls.set(ms, c);
    return c.signal;
  });
  const store = fakeStore(),
    app = instance(store);
  const pending = app.post(body, 'a', {
    body: new ReadableStream(),
    duplex: 'half',
  });
  await tick();
  controls.get(5000).abort();
  assert.equal((await pending).status, 408);
  assert.equal(fetch.mock.callCount(), 0);
  fetch.mock.mockImplementationOnce(
    (_, { signal }) =>
      new Promise((_, reject) => {
        signal.addEventListener(
          'abort',
          () => reject(Error('private-marker')),
          { once: true },
        );
      }),
  );
  const result = app.post(body);
  await tick();
  controls.get(15000).abort();
  assert.equal((await decode(result)).source, 'mock');
  assert.equal(store.state.cooldownUntil, 60000);
  assert.equal(store.state.pending, false);
  assert.equal(fetch.mock.callCount(), 1);
});

test('503 cooldown is shared and a retry is never dispatched automatically', async () => {
  const store = fakeStore();
  fetch.mock.mockImplementationOnce(
    () => new Response(null, { status: 503, headers: { 'retry-after': '90' } }),
  );
  const first = await instance(store).post(body);
  assert.equal(first.headers.get('retry-after'), '90');
  assert.equal((await first.json()).note, 'fallback');
  store.now += 60_000;
  const second = await instance(store).post(body, 'other');
  assert.equal(second.headers.get('retry-after'), '30');
  assert.equal(fetch.mock.callCount(), 1);
});

test('a caller leaving as the reservation commits cannot dispatch or recover the charge', async () => {
  const store = fakeStore();
  const c = new AbortController();
  const app = instance({
    async atomic(update) {
      const result = await store.atomic(update);
      c.abort();
      return result;
    },
  });
  assert.equal(
    (await decode(app.post(body, 'alice', { signal: c.signal }))).source,
    'mock',
  );
  await tick();
  assert.equal(store.state.pending, false);
  assert.equal(store.state.sequence, 1);
  assert.equal(fetch.mock.callCount(), 0);
});
