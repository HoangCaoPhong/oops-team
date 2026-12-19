// Minimal production server for a VPS: serves the built site (dist/) and POST /api/ai-overview.
//   npm run build && PORT=8080 node server/serve.mjs
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveExpertRequests } from './expert-requests.mjs';
import { serveOverview } from './overview.mjs';
import { servePromotions } from './promotions.mjs';
import { serveRoadmap } from './roadmap.mjs';
import { serveTalentSearch } from './talent.mjs';
import { serveRecruitment } from './recruitment.mjs';
import { serveOrgVerification } from './org-verification.mjs';
import { serveSponsorship } from './sponsorship.mjs';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../dist',
);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.webp': 'image/webp',
};

/** @param {import('./expert-requests.mjs').ExpertOptions} [experts] */
export function createServer(experts) {
  return http.createServer((req, res) => {
    // any failure (client abort mid-body, read error, bug) answers 500 instead of crashing the process
    handle(req, res, experts).catch(() => {
      console.error('request failed');
      if (!res.headersSent) res.writeHead(500).end('Server error');
      else res.end();
    });
  });
}

export const server = createServer();

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8080;
  const host = process.env.HOST || '127.0.0.1';
  server.listen(port, host, () =>
    console.log(`hustly-react on http://${host}:${port}`),
  );
}

async function handle(req, res, experts) {
  const url = new URL(req.url || '/', 'http://x');
  if (url.pathname === '/api/expert-requests')
    return serveExpertRequests(req, res, experts);
  if (url.pathname === '/api/ai-overview') return serveOverview(req, res);
  if (url.pathname === '/api/contest-promotions')
    return servePromotions(req, res);
  if (url.pathname === '/api/personal-roadmap') return serveRoadmap(req, res);
  if (url.pathname === '/api/talent-search') return serveTalentSearch(req, res);
  if (url.pathname === '/api/recruitment-invitations')
    return serveRecruitment(req, res);
  if (url.pathname === '/api/organization-verification')
    return serveOrgVerification(req, res);
  if (url.pathname === '/api/sponsorship-requests')
    return serveSponsorship(req, res);
  if (url.pathname.startsWith('/api/')) {
    res.writeHead(404).end('Not found');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  // static files, falling back to index.html for client-side routes
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end('Bad request');
    return;
  }
  let file = path.join(
    root,
    path.normalize(pathname).replace(/^(\.\.[/\\])+/, ''),
  );
  if (file !== root && !file.startsWith(root + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
  } catch {
    // a missing asset is a real 404; anything else is a client-side route
    if (pathname.startsWith('/assets/')) {
      res.writeHead(404).end('Not found');
      return;
    }
    file = path.join(root, 'index.html');
  }
  try {
    const body = await readFile(file);
    res
      .writeHead(200, {
        'content-type': types[path.extname(file)] || 'application/octet-stream',
      })
      .end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}
