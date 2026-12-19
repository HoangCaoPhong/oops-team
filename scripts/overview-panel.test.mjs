// Exercise the panel effect in Node without a DOM, browser, or real provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import ts from 'typescript';
import {
  fakeStore,
  instance,
  fakeOpenAI,
  holdSettlement,
} from './summary-fixture.mjs';
import data from '../src/data/competitions.json' with { type: 'json' };
import * as rules from '../server/mockOverview.mjs';
import * as deadlines from '../server/deadlines.mjs';
import { overviewSelection, searchCompetitions } from '../src/lib/search.ts';
import * as retryAfter from '../server/retryAfter.mjs';

const byId = new Map(data.competitions.map((c) => [c.id, c]));
const ids = ['diamond-challenge-2026-2027', 'blue-ocean-2027'];
const diamondCutoff = Date.parse('2027-01-15T05:00:00+07:00');
const retryTime = Date.parse('2027-01-12T12:00:00+07:00');
const flush = () => new Promise((resolve) => setImmediate(resolve));

function load(file, imports, env = {}) {
  const src = readFileSync(
    new URL('../src/features/search/' + file, import.meta.url),
    'utf8',
  );
  const js = ts.transpile(
    src.replaceAll('import.meta.env', 'env'),
    {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
    file,
  );
  const exports = {};
  compileFunction(js, ['exports', 'require', 'env'])(
    exports,
    (id) => imports[id],
    env,
  );
  return exports;
}

// Keep hook state for one keyed Overview. Only commit effects when their inputs change.
function panel() {
  let cursor, slots, key, location, action, view, retry;
  let effects = [];
  const retryRef = { current: null };
  const parent = [];
  const env = {};
  const state = [];
  const useState = (initial) => {
    const index = cursor++;
    const values = slots;
    if (!(index in values))
      values[index] = typeof initial === 'function' ? initial() : initial;
    return [
      values[index],
      (value) => {
        values[index] =
          typeof value === 'function' ? value(values[index]) : value;
      },
    ];
  };
  const jsx = (type, props, key) => {
    if (type === 'button' && props.children?.includes('Thử lại'))
      retry = props.onClick;
    return { type, props, key };
  };
  const imports = {
    '../../data': { byId, SNAPSHOT_DATE: data.snapshotDate },
    '../../../server/mockOverview.mjs': rules,
    '../../../server/deadlines.mjs': deadlines,
    '../../lib/search': { overviewSelection },
    '../../../server/retryAfter.mjs': retryAfter,
    '../../lib/i18n': { useT: () => ({ lang: 'vi', t: (s) => s }) },
    'react-router-dom': {
      useLocation: () => location,
      useNavigationType: () => action,
    },
    'lucide-react': {},
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: {
      useState,
      useMemo: (create) => create(),
      useCallback: (fn) => fn,
      useRef: (initial) => useState({ current: initial })[0],
      useImperativeHandle: (ref, create, deps) =>
        imports.react.useEffect(() => {
          if (!ref) return;
          ref.current = create();
          return () => {
            ref.current = null;
          };
        }, [ref, ...deps]),
      useEffect: (fn, next) => {
        const i = cursor++;
        const prev = state[i];
        if (!prev || next.some((v, n) => !Object.is(v, prev.deps[n]))) {
          effects.push(() => {
            prev?.cleanup?.();
            state[i] = { deps: next, cleanup: fn() };
          });
        }
      },
    },
  };
  imports['./overviewAnswer'] = load('overviewAnswer.ts', imports);
  const Panel = load('AiOverviewPanel.tsx', imports, env).default;
  function close() {
    state.forEach((slot) => slot?.cleanup?.());
    assert.equal(retryRef.current, null);
    state.length = 0;
  }
  function render(
    query,
    filter = '',
    navigation,
    related = false,
    results = ids.map((id) => byId.get(id)),
  ) {
    const url = '?q=' + query + filter;
    if (url !== location?.search || navigation) {
      action = navigation ?? 'PUSH';
      location = { pathname: '/', search: url, key: (location?.key ?? 0) + 1 };
    }
    slots = parent;
    cursor = 0;
    const outer = Panel({
      query,
      results,
      related,
      retryRef,
    });
    if (key !== outer.key) {
      close();
      key = outer.key;
    }
    effects = [];
    retry = undefined;
    slots = state;
    cursor = 0;
    view = outer.type(outer.props);
    for (const commit of effects) commit();
    assert.equal(retryRef.current, retry ?? null, 'Enter and Retry must agree');
    return JSON.stringify(view);
  }
  return {
    render,
    env,
    toggle: () => view.props.children[0].props.onClick(),
    retry: () => retry,
    submit: () => retryRef.current?.(),
    close,
  };
}

test('P2-07/08: displayed and pending summaries survive equivalent filter inputs and roll over', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  const document = new EventTarget();
  Object.assign(globalThis, { window, document });
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  let now;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(performance, 'now', () => now - diamondCutoff + 60000);
  const fetch = t.mock.method(globalThis, 'fetch', () => {
    throw Error('Unexpected request');
  });
  const { render, close, toggle, env } = panel();
  const ai = () =>
    Response.json({
      source: 'ai',
      provider: 'gemini',
      axis: 'team',
      asOf: '2027-01-15',
      serverStartedAt: now,
      picks: ids.map((id) => ({ id })),
    });
  const filter = '&status=Open';
  for (const mode of [
    'offline',
    'timeout',
    429,
    408,
    504,
    'invalid',
    'malformed',
    'memory',
    'ai',
  ]) {
    await t.test(
      mode === 'ai' ? 'P2-08: filter preserving IDs' : 'P2-07: ' + mode,
      async () => {
        env.VITE_ROUTER = mode === 'memory' ? 'memory' : undefined;
        now = diamondCutoff - (mode === 'timeout' ? 19000 : 1000);
        fetch.mock.resetCalls();
        let release;
        fetch.mock.mockImplementation(async () => {
          if (mode === 'offline') throw Error('offline');
          if (mode === 'timeout' || fetch.mock.callCount() > 1)
            return new Promise((resolve) => {
              release = resolve;
            });
          if (mode === 'invalid') return new Response('!json');
          if (mode === 'malformed') return Response.json({});
          return mode === 'ai' ? ai() : new Response(null, { status: mode });
        });
        const query = 'Marketing ' + mode;
        render(query);
        await flush();
        if (mode === 'timeout') {
          now += 18000;
          t.mock.timers.tick(18000);
          await flush();
        }
        const nextFilter = mode === 'ai' ? filter : '';
        assert.ok(
          render(query, nextFilter).includes('/c/' + ids[0]),
          String(mode),
        );
        if (mode === 429 || mode === 'ai') {
          toggle();
          render(query, nextFilter);
          now += 2000;
          toggle();
        } else {
          now += 2000;
          t.mock.timers.tick(2000);
        }
        const after = render(query, nextFilter);
        release?.(ai());
        await flush();
        assert.ok(
          !after.includes('/c/' + ids[0]) && after.includes('/c/' + ids[1]),
          String(mode),
        );
        if (mode === 'ai') assert.ok(after.includes(filter));
        assert.equal(render(query, nextFilter), after);
        if (mode === 429) assert.match(after, /Đã đạt giới hạn/);
        if (mode === 'timeout' || mode === 408 || mode === 504)
          assert.match(after, /AI phản hồi quá hạn/);
        if (['offline', 'invalid', 'malformed'].includes(mode))
          assert.match(after, /AI tạm thời không khả dụng/);
        assert.equal(getEventListeners(document, 'visibilitychange').length, 1);
        assert.equal(fetch.mock.callCount(), mode === 'memory' ? 0 : 1);
      },
    );
  }

  // An equivalent filter keeps the pending request. A new query must retire it.
  fetch.mock.resetCalls();
  const held = Promise.withResolvers();
  fetch.mock.mockImplementation(() => ({ ok: true, json: () => held.promise }));
  render('pending');
  await flush();
  render('pending', filter);
  assert.equal(fetch.mock.callCount(), 1);
  const pending = fetch.mock.calls[0].arguments[1].signal;
  assert.equal(pending.aborted, false);
  fetch.mock.mockImplementation(() => new Response(null, { status: 429 }));
  render('changed');
  assert.equal(pending.aborted, true);
  await flush();
  held.resolve(await ai().json());
  await flush();
  assert.match(render('changed'), /Đã đạt giới hạn/);
  assert.equal(fetch.mock.callCount(), 2);
  close();
  assert.equal(getEventListeners(document, 'visibilitychange').length, 0);
  assert.equal(getEventListeners(window, 'focus').length, 0);
  assert.equal(getEventListeners(window, 'pageshow').length, 0);
});

function retryPanel(t) {
  t.mock.method(Date, 'now', () => retryTime);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  Object.assign(globalThis, { window, document: new EventTarget() });
  const ui = panel();
  t.after(() => {
    ui.close();
    delete globalThis.window;
    delete globalThis.document;
  });
  return ui;
}

test('quota exhaustion explains both views without a retry button or same-query retry', async (t) => {
  const ui = retryPanel(t);
  const fetch = t.mock.method(globalThis, 'fetch', () =>
    Response.json({
      source: 'mock',
      note: 'quota-exhausted',
      picks: [],
      serverStartedAt: retryTime,
    }),
  );
  for (const related of [false, true]) {
    const render = (nav) => ui.render('Marketing', '', nav, related);
    render();
    await flush();
    assert.match(render(), /Dịch vụ AI đã hết hạn mức sử dụng/);
    assert.equal(ui.retry(), undefined);
    t.mock.timers.tick(121_000);
    ui.submit();
    render('PUSH');
    assert.doesNotMatch(render(), /thử lại|OpenAI|Claude|Gemini/i);
    await flush();
    assert.equal(fetch.mock.callCount(), related ? 2 : 1);
  }
});

test('related retries do not replay on navigation, query changes or remount', async (t) => {
  const ui = retryPanel(t);
  const calls = [];
  t.mock.method(globalThis, 'fetch', (_, options) => {
    calls.push(JSON.parse(options.body).query);
    return new Response(null, {
      status: 503,
      headers: { 'retry-after': '180' },
    });
  });
  const render = (query, nav) => ui.render(query, '', nav, true);
  render('Alpha');
  await flush();
  t.mock.timers.tick(179_999);
  ui.submit();
  render('Alpha');
  t.mock.timers.tick(1);
  render('Alpha', 'POP');
  render('Alpha', 'PUSH');
  await flush();
  assert.deepEqual(calls, ['Alpha']);
  ui.submit();
  render('Alpha');
  await flush();
  assert.deepEqual(calls, ['Alpha', 'Alpha']);
  render('Beta', 'PUSH');
  await flush();
  t.mock.timers.tick(30_000);
  render('Beta');
  ui.close();
  render('Beta');
  await flush();
  // One fresh POST. The first mount's deadline must not unlock the second.
  t.mock.timers.tick(150_000);
  render('Beta');
  ui.submit();
  render('Beta');
  await flush();
  assert.deepEqual(calls, ['Alpha', 'Alpha', 'Beta', 'Beta']);
  assert.equal(ui.retry(), undefined);
  t.mock.timers.tick(30_000);
  render('Beta');
  assert.equal(typeof ui.retry(), 'function');
});

test('503 with an identical filtered payload survives Back/Forward; stale Retry and Enter stop after the last cutoff', async (t) => {
  const ui = retryPanel(t);
  // Diamond has already ended. Blue Ocean closes everywhere at UTC-12.
  const cutoff = Date.parse('2027-02-22T18:59:00+07:00');
  let now = cutoff - 1000;
  Date.now.mock.mockImplementation(() => now);
  t.mock.method(performance, 'now', () => now - cutoff + 2000);
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    () => new Response(null, { status: 503 }),
  );
  const render = (filter = '', nav) => ui.render('Marketing', filter, nav);
  const sameIds = '&openTo=High+School+Student';
  render();
  await flush();
  render(sameIds, 'PUSH');
  render('', 'POP');
  render(sameIds, 'POP');
  await flush();
  assert.equal(fetch.mock.callCount(), 1);
  const retry = ui.retry();
  assert.equal(typeof retry, 'function');
  // The browser can dispatch a click before its overdue timer or focus event.
  now = cutoff;
  retry();
  ui.submit();
  t.mock.timers.tick(1000);
  render(sameIds);
  await flush();
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(ui.retry(), undefined);
  ui.submit();
  render(sameIds);
  await flush();
  assert.equal(fetch.mock.callCount(), 1);
});

test('a delayed 429 ACK keeps Enter and Retry locked through same-ID filter history', async (t) => {
  const ui = retryPanel(t);
  const store = fakeStore();
  const release = holdSettlement(t, store);
  const app = instance(store, { openai: fakeOpenAI() });
  Date.now.mock.mockImplementation(() => retryTime + store.now);
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  });
  process.env.AI_PROVIDER = 'openai';
  t.after(() => {
    delete process.env.AI_PROVIDER;
  });
  let posts = 0;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url !== '/api/ai-overview')
      return new Response(null, {
        status: 429,
        headers: { 'retry-after': '180' },
      });
    posts++;
    return app.post(JSON.parse(options.body));
  });
  const render = (filter = '', nav) => ui.render('Marketing', filter, nav);
  const sameIds = '&openTo=High+School+Student';
  render();
  await flush();
  store.now = 17_000;
  t.mock.timers.tick(17_000);
  await flush();
  assert.match(render(), /Đã đạt giới hạn/);
  release();
  render(sameIds, 'PUSH');
  render('', 'POP');
  render(sameIds, 'POP');
  store.now += 162_999;
  t.mock.timers.tick(162_999);
  render(sameIds);
  assert.equal(ui.retry(), undefined);
  ui.submit();
  render(sameIds);
  await flush();
  assert.equal(posts, 1);
  store.now++;
  t.mock.timers.tick(1);
  render(sameIds);
  assert.equal(typeof ui.retry(), 'function');
  ui.submit();
  ui.retry()();
  render(sameIds);
  await flush();
  assert.equal(posts, 2);
  assert.equal(store.state.sequence, 2);
});

for (const [status, seconds, hint = String(seconds), revoke = false] of [
  ['TimeoutError', 60],
  ['AbortError', 60],
  [429, 120],
  [503, 180],
  [429, 180, 'Sunday, 06-Nov-94 08:49:37 GMT'],
  [503, 180, 'Sun Nov  6 08:49:37 1994', true],
]) {
  test(`OpenAI ${status} through the Web handler locks manual retry for ${seconds} seconds (${hint})`, async (t) => {
    const ui = retryPanel(t);
    process.env.AI_PROVIDER = 'openai';
    const store = fakeStore();
    const app = instance(store, { openai: fakeOpenAI() });
    let admitted = true;
    let requests = 0;
    t.after(() => {
      delete process.env.AI_PROVIDER;
    });
    let calls = 0;
    t.mock.method(globalThis, 'fetch', (url, options) => {
      if (url === '/api/ai-overview') {
        requests++;
        const req = new Request('https://demo.invalid' + url, options);
        if (admitted) app.attest(req, 'alice');
        return app.handleOverviewRequest(req);
      }
      calls++;
      if (typeof status === 'string' && calls === 1)
        throw new DOMException('private', status);
      if (status !== 429 && calls === 2)
        return Response.json({
          status: 'completed',
          output: [
            {
              type: 'message',
              role: 'assistant',
              status: 'completed',
              content: [
                {
                  type: 'output_text',
                  text: JSON.stringify({ axis: 'team', order: [1] }),
                },
              ],
            },
          ],
        });
      return new Response(null, {
        status,
        headers: { date: 'Sun, 06 Nov 1994 08:46:37 GMT', 'retry-after': hint },
      });
    });
    const query = 'Marketing';
    ui.render(query);
    await flush();
    assert.match(
      ui.render(query),
      status === 429
        ? /Đã đạt giới hạn/
        : status === 'TimeoutError'
          ? /quá hạn/
          : /tạm thời không khả dụng/,
    );
    assert.equal(ui.retry(), undefined);
    const steps = seconds === 60 ? [59_000] : [60_000, (seconds - 61) * 1000];
    for (const step of steps) {
      t.mock.timers.tick(step);
      ui.submit();
      ui.render(query, '', 'PUSH');
      ui.render(query);
      await flush();
      assert.equal(calls, 1);
      assert.equal(ui.retry(), undefined);
    }
    t.mock.timers.tick(999);
    ui.submit();
    ui.render(query);
    assert.equal(ui.retry(), undefined);
    t.mock.timers.tick(1);
    assert.match(ui.render(query), /Bạn có thể thử lại ngay/);
    assert.equal(calls, 1);
    assert.equal(store.state.cooldownUntil, seconds * 1000);
    store.now += seconds * 1000;
    if (revoke) admitted = false;
    ui.submit();
    ui.retry()();
    ui.render(query);
    await flush();
    assert.equal(requests, 2);
    assert.equal(calls, revoke ? 1 : 2);
    assert.equal(store.state.sequence, calls);
    if (revoke) assert.doesNotMatch(ui.render(query), /OpenAI/);
    else if (status !== 429) assert.match(ui.render(query), /OpenAI/);
  });
}

test('a five-digit year leaves 503 retry available and retains the 429 default wait', async (t) => {
  const ui = retryPanel(t);
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    (_, options) =>
      new Response(null, {
        status: JSON.parse(options.body).query === 'busy' ? 503 : 429,
        headers: { 'retry-after': 'Sat, 01 Jan 10000 00:00:00 GMT' },
      }),
  );
  ui.render('busy');
  await flush();
  ui.render('busy');
  assert.equal(typeof ui.retry(), 'function');
  ui.render('limited');
  await flush();
  t.mock.timers.tick(59_999);
  ui.render('limited');
  assert.equal(ui.retry(), undefined);
  t.mock.timers.tick(1);
  ui.render('limited');
  assert.equal(typeof ui.retry(), 'function');
  assert.equal(fetch.mock.callCount(), 2);
});

test('invalid 200 bodies retain retry hints without rendering unverified picks', async (t) => {
  const ui = retryPanel(t);
  const limited = { source: 'mock', note: 'rate-limited', picks: null };
  const fetch = t.mock.method(globalThis, 'fetch', () =>
    assert.fail('Unexpected request'),
  );
  for (const [body, hint, seconds] of [
    [limited, '180', 180],
    [{ ...limited, picks: [{ id: 'forged' }] }, 'invalid', 60],
    [{ ...limited, note: 'fallback' }, '120', 120],
    ['{', '90', 90],
  ]) {
    const query = 'Marketing ' + seconds;
    const headers = { 'retry-after': hint };
    fetch.mock.mockImplementation(() =>
      typeof body === 'string'
        ? new Response(body, { headers })
        : Response.json(body, { headers }),
    );
    const before = fetch.mock.callCount();
    ui.render(query);
    await flush();
    t.mock.timers.tick(seconds * 1000 - 1);
    const view = ui.render(query);
    assert.doesNotMatch(view, /forged|aiOverview/);
    if (body.note === 'rate-limited') assert.match(view, /Đã đạt giới hạn/);
    assert.equal(ui.retry(), undefined);
    ui.submit();
    ui.render(query);
    await flush();
    assert.equal(fetch.mock.callCount(), before + 1);
    t.mock.timers.tick(1);
    ui.render(query);
    assert.equal(typeof ui.retry(), 'function');
  }
  // A stray header on a valid result must not offer another request.
  fetch.mock.mockImplementation(() =>
    Response.json(
      { source: 'mock', note: 'rules', picks: [] },
      { headers: { 'retry-after': '10' } },
    ),
  );
  ui.render('success');
  await flush();
  t.mock.timers.tick(10_000);
  ui.render('success');
  assert.equal(ui.retry(), undefined);
});

test('a stalled 200 body preserves Retry-After on timeout and ignores late data', async (t) => {
  const ui = retryPanel(t);
  const body = Promise.withResolvers();
  const fetch = t.mock.method(globalThis, 'fetch', () => ({
    ok: true,
    headers: new Headers({ 'retry-after': '120' }),
    json: () => body.promise,
  }));
  ui.render('Marketing');
  await flush();
  t.mock.timers.tick(18_000);
  assert.match(ui.render('Marketing'), /AI phản hồi quá hạn/);
  assert.equal(ui.retry(), undefined);
  body.resolve({ source: 'mock', note: 'rules', picks: [] });
  await flush();
  t.mock.timers.tick(119_999);
  assert.match(ui.render('Marketing'), /AI phản hồi quá hạn/);
  assert.equal(ui.retry(), undefined);
  t.mock.timers.tick(1);
  ui.render('Marketing');
  assert.equal(typeof ui.retry(), 'function');
  assert.equal(fetch.mock.callCount(), 1);
});

test('503 without Retry-After allows immediate manual retry via Enter or button', async (t) => {
  const ui = retryPanel(t);
  const fetch = t.mock.method(globalThis, 'fetch', () =>
    Response.json({ source: 'mock', note: 'fallback', picks: [] }),
  );
  fetch.mock.mockImplementationOnce(() => new Response(null, { status: 503 }));
  const render = () => ui.render('Marketing');
  render();
  for (const calls of [1, 2]) {
    await flush();
    render();
    assert.equal(fetch.mock.callCount(), calls);
    assert.equal(typeof ui.retry(), 'function');
    ui.submit();
    ui.submit();
    render();
  }
  await flush();
  t.mock.timers.tick(180_000);
  render();
  assert.equal(fetch.mock.callCount(), 3);
  ui.retry()();
  ui.submit();
  render();
  await flush();
  assert.equal(fetch.mock.callCount(), 4);
});

test('direct 503 honors legacy HTTP dates, cancels old timers and permits manual resubmit', async (t) => {
  const ui = retryPanel(t);
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    () =>
      new Response(null, {
        status: 503,
        headers: {
          date: 'Sun Nov  6 08:46:37 1994',
          'retry-after': 'Sunday, 06-Nov-94 08:49:37 GMT',
        },
      }),
  );
  ui.render('Alpha');
  await flush();
  t.mock.timers.tick(60_000);
  ui.render('Alpha');
  assert.equal(ui.retry(), undefined);
  ui.render('Beta');
  await flush();
  t.mock.timers.tick(179_000);
  ui.render('Beta');
  assert.equal(ui.retry(), undefined);
  t.mock.timers.tick(1000);
  ui.render('Beta');
  assert.equal(typeof ui.retry(), 'function');
  assert.equal(fetch.mock.callCount(), 2);
  fetch.mock.mockImplementation(() => new Response(null, { status: 503 }));
  ui.submit();
  ui.render('Beta');
  await flush();
  ui.render('Beta');
  assert.equal(fetch.mock.callCount(), 3);
  assert.equal(typeof ui.retry(), 'function');
});

for (const status of [429, 200]) {
  test(`manual recovery after ${status} rate limit keeps identical inputs deduplicated`, async (t) => {
    const ui = retryPanel(t);
    const query = 'Marketing';
    const filter = '&openTo=High+School+Student';
    const body = {
      asOf: '2027-01-12',
      serverStartedAt: retryTime,
      picks: ids.map((id) => ({ id })),
    };
    const limited = (headers = {}) =>
      status === 429
        ? new Response(null, { status, headers })
        : Response.json(
            { ...body, source: 'mock', note: 'rate-limited' },
            { headers },
          );
    const ok = () =>
      Response.json({
        ...body,
        source: 'ai',
        axis: 'team',
        provider: status === 429 ? 'gemini' : 'openai',
      });
    const fetch = t.mock.method(globalThis, 'fetch', () => limited());
    // Exercise setup/cleanup/setup before the first request microtask.
    ui.render(query);
    ui.close();
    ui.render(query);
    await flush();
    assert.match(ui.render(query), /Đã đạt giới hạn/);
    assert.doesNotMatch(ui.render(query), /OpenAI|Claude|Gemini/);
    t.mock.timers.tick(59000);
    ui.submit();
    ui.render(query, '', 'PUSH');
    ui.render(query);
    assert.equal(ui.retry(), undefined);
    t.mock.timers.tick(2000);
    ui.render(query, filter);
    ui.render(query, filter, 'POP');
    ui.render(query, filter, 'PUSH');
    ui.render(query, filter);
    await flush();
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(typeof ui.retry(), 'function');

    // Resubmit the same search, then repeat it while the provider is still busy.
    const held = Promise.withResolvers();
    fetch.mock.mockImplementation(() => held.promise);
    ui.submit();
    ui.render(query, filter);
    await flush();
    ui.submit();
    ui.render(query, filter);
    await flush();
    assert.equal(fetch.mock.callCount(), 2);
    assert.equal(
      fetch.mock.calls[0].arguments[1].body,
      fetch.mock.calls[1].arguments[1].body,
    );
    held.resolve(ok());
    await flush();
    assert.match(ui.render(query, filter), /aiOverview/);
    assert.match(
      ui.render(query, filter),
      status === 429 ? /Gemini/ : /OpenAI/,
    );
    ui.submit();
    ui.render(query, filter);
    await flush();
    assert.equal(fetch.mock.callCount(), 2);

    // A fresh limit also recovers from the button, with no automatic request.
    fetch.mock.mockImplementation(() =>
      limited({
        date: new Date(0).toUTCString(),
        'retry-after': status === 429 ? '90' : new Date(90_000).toUTCString(),
      }),
    );
    ui.render('Marketing 2');
    await flush();
    t.mock.timers.tick(61000);
    ui.submit();
    ui.render('Marketing 2', '', 'PUSH');
    ui.render('Marketing 2');
    assert.equal(ui.retry(), undefined);
    t.mock.timers.tick(29_000);
    ui.render('Marketing 2');
    assert.equal(fetch.mock.callCount(), 3);
    fetch.mock.mockImplementation(ok);
    const retry = ui.retry();
    retry();
    retry();
    ui.render('Marketing 2');
    await flush();
    assert.match(ui.render('Marketing 2'), /aiOverview/);
    assert.equal(fetch.mock.callCount(), 4);
  });
}

for (const status of [429, 503]) {
  test(`midnight during a ${status} keeps the committed Retry-After for Retry and Enter`, async (t) => {
    const ui = retryPanel(t);
    const store = fakeStore();
    const start = Date.parse('2026-12-19T23:59:59+07:00');
    Date.now.mock.mockImplementation(() => start + store.now);
    t.mock.method(performance, 'now', () => store.now);
    const advance = (ms) => {
      store.now += ms;
      t.mock.timers.tick(ms);
    };
    process.env.AI_PROVIDER = 'openai';
    t.after(() => {
      delete process.env.AI_PROVIDER;
    });
    const app = instance(store, { openai: fakeOpenAI() });
    const hints = [];
    let calls = 0;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      if (url === '/api/ai-overview') {
        const response = await app.post(JSON.parse(options.body));
        hints.push(response.headers.get('retry-after'));
        return response;
      }
      if (++calls === 1) advance(2_000);
      return new Response(null, { status, headers: { 'retry-after': '180' } });
    });
    const render = () => ui.render('Marketing');
    render();
    await flush();
    assert.equal(store.state.cooldownUntil - store.now, 180_000);
    assert.deepEqual(hints, ['180']);
    assert.match(
      render(),
      status === 429 ? /Đã đạt giới hạn/ : /tạm thời không khả dụng/,
    );
    advance(179_999);
    render();
    assert.equal(ui.retry(), undefined);
    ui.submit();
    render();
    await flush();
    assert.equal(hints.length, 1);
    advance(1);
    assert.match(render(), /Bạn có thể thử lại ngay/);
    assert.equal(calls, 1);
    ui.retry()();
    ui.submit();
    render();
    await flush();
    assert.deepEqual([hints.length, calls, store.state.sequence], [2, 2, 2]);
  });
}

for (const jump of [0, 60_000, -60_000]) {
  test(`an HTTP-date without Date survives a slow body and a ${jump}ms wall clock jump`, async (t) => {
    const ui = retryPanel(t);
    const body = Promise.withResolvers();
    const start = Date.parse('2026-12-19T09:00:00Z');
    let elapsed = 0;
    Date.now.mock.mockImplementation(
      () => start + elapsed + (elapsed >= 10_000 ? jump : 0),
    );
    t.mock.method(performance, 'now', () => elapsed);
    const advance = (ms) => {
      elapsed += ms;
      t.mock.timers.tick(ms);
    };
    const fetch = t.mock.method(globalThis, 'fetch', () => ({
      ok: true,
      headers: new Headers({
        'retry-after': new Date(start + 30_000).toUTCString(),
      }),
      json: () => body.promise,
    }));
    ui.render('Diamond');
    await flush();
    advance(10_000);
    body.resolve({ source: 'mock', note: 'rate-limited', picks: [] });
    await flush();
    ui.render('Diamond');
    ui.submit();
    ui.render('Diamond');
    await flush();
    assert.equal(fetch.mock.callCount(), 1, 'Enter at 10s');
    assert.equal(ui.retry(), undefined);
    advance(19_999);
    ui.render('Diamond');
    assert.equal(ui.retry(), undefined);
    ui.submit();
    advance(1);
    ui.render('Diamond');
    assert.equal(typeof ui.retry(), 'function');
    assert.equal(fetch.mock.callCount(), 1);
    ui.retry()();
    ui.submit();
    ui.render('Diamond');
    await flush();
    assert.equal(fetch.mock.callCount(), 2);
  });
}

for (const single of [true, false]) {
  test(
    'server clock wins over a fast client for ' +
      (single ? 'one entry' : 'reordered IDs'),
    async (t) => {
      const ui = retryPanel(t);
      const query = single ? 'Animayo' : 'Marketing';
      const cutoff = single
        ? Date.parse('2027-01-01T06:59:00+07:00')
        : diamondCutoff;
      const serverStartedAt = cutoff - 120_000;
      let elapsed = 0;
      Date.now.mock.mockImplementation(
        () => cutoff + (single ? 1000 : -1000) + elapsed,
      );
      t.mock.method(performance, 'now', () => elapsed);
      const fetch = t.mock.method(globalThis, 'fetch', (_, init) => {
        const records = JSON.parse(init.body).ids.map((id) => byId.get(id));
        return Response.json({
          ...rules.mockOverview(
            query,
            records,
            'vi',
            rules.today(serverStartedAt),
            serverStartedAt,
          ),
          source: 'mock',
          note: 'rules',
          serverStartedAt,
        });
      });
      const results = () => searchCompetitions(data.competitions, query);
      const render = () => ui.render(query, '', undefined, false, results());
      const initial = results().map((c) => c.id);
      assert.deepEqual(initial, single ? ['animayo-2027-poster'] : ids);
      render();
      await flush();
      const advance = (ms) => {
        elapsed += ms;
        t.mock.timers.tick(ms);
        return render();
      };
      const before = advance(2_000);
      if (!single)
        assert.deepEqual(
          results().map((c) => c.id),
          [...ids].reverse(),
        );
      assert.doesNotMatch(before, /Đã đóng dự thi/);
      assert.ok(before.includes('/c/' + initial[0]));
      assert.ok(advance(117_999).includes('/c/' + initial[0]));
      const after = advance(1);
      if (single) assert.match(after, /Đã đóng dự thi/);
      else {
        assert.ok(!after.includes('/c/' + ids[0]));
        assert.ok(after.includes('/c/' + ids[1]));
      }
      await flush();
      assert.equal(fetch.mock.callCount(), 1);
    },
  );
}

for (const failure of ['network', '503', 'timeout', 'invalid']) {
  test(`manual retry with ${failure} keeps the last server clock until the real cutoff`, async (t) => {
    const ui = retryPanel(t);
    const start = Date.parse('2027-01-01T06:58:00+07:00');
    let elapsed = 0;
    Date.now.mock.mockImplementation(() => start + elapsed + 120_000);
    t.mock.method(performance, 'now', () => elapsed);
    const results = [byId.get('animayo-2027-poster')];
    const render = () => ui.render('Animayo', '', undefined, false, results);
    const advance = (ms) => {
      elapsed += ms;
      t.mock.timers.tick(ms);
      return render();
    };
    const fetch = t.mock.method(globalThis, 'fetch', () => {
      if (failure === '503') return new Response(null, { status: 503 });
      if (failure === 'timeout') return new Promise(() => {});
      if (failure === 'invalid')
        return Response.json({ serverStartedAt: start + 500_000 });
      throw Error('offline');
    });
    fetch.mock.mockImplementationOnce(() =>
      Response.json(
        {
          source: 'mock',
          note: 'rate-limited',
          serverStartedAt: start,
          picks: [{ id: results[0].id }],
        },
        { headers: { 'retry-after': '30' } },
      ),
    );
    render();
    await flush();
    assert.doesNotMatch(render(), /Đã đóng dự thi/);
    advance(30_000);
    if (failure === 'network') ui.retry()();
    else ui.submit();
    render();
    await flush();
    if (failure === 'timeout') advance(18_000);
    assert.equal(fetch.mock.callCount(), 2);
    assert.doesNotMatch(render(), /Đã đóng dự thi/);
    assert.equal(typeof ui.retry(), 'function');
    assert.doesNotMatch(advance(59_999 - elapsed), /Đã đóng dự thi/);
    assert.match(advance(1), /Đã đóng dự thi/);
    assert.equal(ui.retry(), undefined);
    ui.submit();
    render();
    await flush();
    assert.equal(fetch.mock.callCount(), 2);
  });
}
