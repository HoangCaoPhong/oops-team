// Renders every route once on the server to catch crashes. Run: npm run smoke
import { createServer } from 'vite';
const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});
const { render } = await server.ssrLoadModule('/scripts/smoke-entry.tsx');
const routes = [
  '/',
  '/?q=startup',
  '/?q=qwzxv',
  '/projects',
  '/about',
  '/leaderboard',
  '/your-activities',
  '/me',
  '/u/linh.data',
  '/u/an.newbie',
  '/u/nobody',
  '/c/hack-at-hustly',
  '/c/factorz-tai-xinh-bo-mach',
  '/c/missing',
  '/zzz',
];
let fail = 0;
for (const r of routes) {
  try {
    const text = render(r)
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
    console.log('ok  ', r.padEnd(28), text.slice(0, 100));
  } catch (e) {
    fail++;
    console.log('FAIL', r, e.message);
  }
}
await server.close();
process.exit(fail ? 1 : 0);
