import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { instance, fakeStore, fakeOpenAI } from './summary-fixture.mjs';
import { handleOverviewRequest } from '../server/overview.mjs';

// Optional DOM coverage when linkedom is already available (including via
// NODE_PATH). No browser, app server, package download or real provider.
const require = createRequire(import.meta.url);
let dom;
try {
  dom = require.resolve('linkedom');
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

test(
  'Home + ACK: no history replay, manual cooldown, OpenAI and actual cutoffs',
  {
    skip: !dom && 'linkedom unavailable',
  },
  async (t) => {
    const { parseHTML } = require(dom);
    const { window } = parseHTML(
      '<html><body><div id="root"></div></body></html>',
    );
    Object.assign(globalThis, {
      window,
      document: window.document,
      IS_REACT_ACT_ENVIRONMENT: true,
    });
    window.location = {
      protocol: 'http:',
      origin: 'http://localhost',
      href: 'http://localhost/',
    };
    const { createRoot } = await import('react-dom/client');
    const { createElement: h, act, StrictMode } = await import('react');
    const { MemoryRouter, useNavigate } = await import('react-router-dom');
    const Home = await loadHome(t);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const el = window.document.getElementById('root');
    const retry = () =>
      [...el.querySelectorAll('button')].find(
        (b) => b.textContent.trim() === 'Thử lại',
      );
    process.env.AI_PROVIDER = 'openai';
    t.after(() => {
      delete process.env.AI_PROVIDER;
    });
    let now, navigate;
    t.mock.method(Date, 'now', () => now);
    t.mock.method(performance, 'now', () => now);
    function Search() {
      navigate = useNavigate();
      return h(Home);
    }
    const go = (url) => act(async () => navigate(url));
    const submit = () =>
      el
        .querySelector('form')
        .dispatchEvent(
          new window.Event('submit', { bubbles: true, cancelable: true }),
        );
    const tick = async (ms) => {
      now += ms;
      await act(async () => t.mock.timers.tick(ms));
    };
    for (const [kind, q, at] of [
      ['history', 'Marketing', '2026-12-19T23:59:59'],
      ['retry', 'Marketing', '2026-12-19T23:59:59'],
      ['closed', 'Animayo', '2027-01-01T06:57:59'],
      ['rank', 'design', '2026-12-31T22:58:59'],
      ['idea', 'Tôi muốn vẽ tranh minh họa', '2026-12-19T23:59:59'],
      ['zero', 'Animayo', '2027-01-01T06:58:59'],
    ]) {
      now = Date.parse(at + '+07:00');
      const store = fakeStore();
      const api = instance(store, { openai: fakeOpenAI() });
      const posts = [];
      let calls = 0;
      const mock = t.mock.method(globalThis, 'fetch', async (url, init) => {
        if (url === '/api/ai-overview') {
          posts.push(JSON.parse(init.body));
          return api.post(posts.at(-1));
        }
        assert.equal(url, 'https://api.openai.com/v1/responses');
        calls++;
        if (kind === 'closed' || (kind === 'history' && calls === 1))
          return new Response(null, { status: 503 });
        if (kind === 'retry' && calls === 1)
          return new Response(null, {
            status: 429,
            headers: { 'retry-after': '120' },
          });
        const plan =
          kind === 'idea'
            ? { index: 1 }
            : { axis: 'team', order: kind === 'rank' ? [2, 3] : [1] };
        return Response.json({
          status: 'completed',
          output: [
            {
              type: 'message',
              role: 'assistant',
              status: 'completed',
              content: [{ type: 'output_text', text: JSON.stringify(plan) }],
            },
          ],
        });
      });
      const url =
        '/?' +
        new URLSearchParams({
          q,
          ...(kind === 'zero' && { status: 'Ongoing' }),
        });
      const root = createRoot(el);
      try {
        await act(async () =>
          root.render(
            h(
              StrictMode,
              null,
              h(MemoryRouter, { initialEntries: [url] }, h(Search)),
            ),
          ),
        );
        const count = kind === 'zero' ? 0 : 1;
        assert.deepEqual([posts.length, calls], [count, count], kind);
        if (kind === 'history' || kind === 'closed') {
          assert.equal(retry(), undefined);
          await tick(60000);
          store.now = 60000;
        }
        if (kind === 'history' || kind === 'retry') {
          await go(url + '&openTo=High+School+Student');
          await go(-1);
          await go(1);
          if (kind === 'retry') {
            // POP after visiting a different payload must restore the cooldown too.
            await go('/?q=no-such-item-903');
            await go(-1);
          }
          assert.deepEqual([posts.length, calls], [1, 1]);
          if (kind === 'retry') {
            assert.equal(retry(), undefined);
            await tick(119999);
            await act(async () => {
              submit();
            });
            assert.deepEqual([posts.length, calls], [1, 1]);
            assert.equal(retry(), undefined);
            await tick(1);
            store.now = 120000;
            assert.ok(retry());
            await act(async () => retry().click());
          } else {
            assert.ok(retry());
            await act(async () => {
              submit();
              submit();
            });
          }
          assert.deepEqual([posts.length, calls], [2, 2], kind);
          assert.deepEqual(posts[1], posts[0]);
          assert.match(el.textContent, /OpenAI/);
          assert.equal(retry(), undefined);
          await act(async () => {
            submit();
          });
          assert.equal(posts.length, 2);
        } else {
          const button = retry();
          if (kind === 'closed') assert.ok(button);
          await tick(2000);
          if (kind === 'closed' || kind === 'zero') {
            assert.equal(retry(), undefined);
            await act(async () => {
              button?.click();
              submit();
            });
            assert.doesNotMatch(
              el.textContent,
              /OpenAI|Bạn có thể thử lại ngay/,
            );
          } else {
            assert.match(el.textContent, /OpenAI/);
            const links = el.querySelectorAll('#overview-body a[href^="/c/"]');
            assert.equal(links.length, 1);
            assert.match(
              links[0].getAttribute('href'),
              kind === 'rank' ? /animayo/ : /dao-canh/,
            );
          }
          assert.deepEqual([posts.length, calls], [count, count]);
        }
        // The default route has no trusted store, principal or transport.
        const res = await handleOverviewRequest(
          new Request('https://example.invalid/api/ai-overview', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              query: 'Marketing',
              ids: ['blue-ocean-2027'],
            }),
          }),
        );
        assert.equal((await res.json()).source, 'mock');
        assert.equal(calls, posts.length);
      } finally {
        await act(async () => root.unmount());
        mock.mock.restore();
      }
    }
  },
);
// Load the actual Home, clock and Summary in Node. Omit unrelated siblings,
// the persistent profile store and the map.
async function loadHome(t) {
  const { createServer } = await import('vite');
  const vite = await createServer({
    configFile: false,
    envDir: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
    plugins: [
      {
        name: 'overview-fixtures',
        enforce: 'pre',
        load(id) {
          if (id.endsWith('/src/lib/store.ts'))
            return 'export const actions = {}, useStore = fn => fn({lang:"vi"})';
          if (
            /\/(Suggestion|CompetitionCard|RightSidebar|FiltersSidebar)\.tsx$/.test(
              id,
            )
          )
            return 'export default function Stub() { return null }';
        },
      },
    ],
  });
  t.after(() => vite.close());
  return (await vite.ssrLoadModule('/src/features/search/Home.tsx')).default;
}
