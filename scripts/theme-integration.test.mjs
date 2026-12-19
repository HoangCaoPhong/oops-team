import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createServer } from 'vite';

const read = (path) =>
  readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('test:ui runs the theme regressions against the production build', () => {
  const steps = JSON.parse(read('package.json')).scripts['test:ui'].split(
    /\s*&&\s*/,
  );
  assert.ok(steps.includes('npm run build'));
  for (const script of ['ui', 'ui-discovery', 'ui-theme']) {
    assert.ok(
      steps.indexOf('node scripts/' + script + '.mjs') >
        steps.indexOf('npm run build'),
      script,
    );
  }
});

test('CI installs Chromium before running the UI suite', () => {
  const ci = read('.github/workflows/ci.yml');
  const install = ci.search(
    /^\s*- run: npx playwright install .*chromium\s*$/m,
  );
  const run = ci.search(/^\s*- run: npm run test:ui\s*$/m);
  assert.ok(install >= 0 && run > install);
});

test('the themed layout keeps Study, Profile and the current Search O-Rank chips', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
    logLevel: 'error',
  });
  t.after(() => vite.close());
  const { render } = await vite.ssrLoadModule('/scripts/smoke-entry.tsx');
  const home = render('/');
  const nav = home.match(/<nav id="site-nav".*?<\/nav>/s)?.[0] ?? '';
  assert.match(nav, /href="\/study"/);
  assert.match(home, /href="\/me"/);
  const chips = home.match(/<span title="O-Rank [^>]+>/g);
  assert.ok(chips?.length, 'Search renders O-Rank chips');
  for (const chip of chips) assert.match(chip, /var\(--rank-strength, 100%\)/);
  assert.match(render('/study'), /study-catalog-heading/);
});
