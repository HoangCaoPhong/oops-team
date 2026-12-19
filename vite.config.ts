import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Use the production API handlers in Vite dev and preview.
function localApi(): Plugin {
  return {
    name: 'local-api',
    configureServer: installApi,
    configurePreviewServer: installApi,
  };
}

function installApi(
  server: import('vite').ViteDevServer | import('vite').PreviewServer,
) {
  server.middlewares.use(async (req, res, next) => {
    const path = req.url?.split('?')[0];
    if (path === '/api/expert-requests') {
      const { serveExpertRequests } =
        await import('./server/expert-requests.mjs');
      return serveExpertRequests(req, res);
    }
    if (path === '/api/contest-promotions') {
      try {
        const { servePromotions } = await import('./server/promotions.mjs');
        return await servePromotions(req, res);
      } catch (err) {
        return next(err);
      }
    }
    if (
      path !== '/api/ai-overview' &&
      path !== '/api/personal-roadmap' &&
      path !== '/api/talent-search' &&
      path !== '/api/recruitment-invitations' &&
      path !== '/api/organization-verification' &&
      path !== '/api/sponsorship-requests'
    )
      return next();
    try {
      if (path === '/api/talent-search') {
        const { serveTalentSearch } = await import('./server/talent.mjs');
        await serveTalentSearch(req, res);
      } else if (path === '/api/personal-roadmap') {
        const { serveRoadmap } = await import('./server/roadmap.mjs');
        await serveRoadmap(req, res);
      } else if (path === '/api/recruitment-invitations') {
        const { serveRecruitment } = await import('./server/recruitment.mjs');
        await serveRecruitment(req, res);
      } else if (path === '/api/organization-verification') {
        const { serveOrgVerification } =
          await import('./server/org-verification.mjs');
        await serveOrgVerification(req, res);
      } else if (path === '/api/sponsorship-requests') {
        const { serveSponsorship } = await import('./server/sponsorship.mjs');
        await serveSponsorship(req, res);
      } else {
        const { serveOverview } = await import('./server/overview.mjs');
        await serveOverview(req, res);
      }
    } catch (err) {
      next(err);
    }
  });
}

export default defineConfig(({ mode }) => {
  // make .env.local values (e.g. ANTHROPIC_API_KEY) visible to the dev API, never to the browser
  const env = loadEnv(mode, process.cwd(), '');
  for (const k of [
    'AI_PROVIDER',
    'ANTHROPIC_API_KEY',
    'AI_MODEL',
    'GEMINI_API_KEY',
    'GEMINI_MODEL',
  ])
    if (env[k] && !process.env[k]) process.env[k] = env[k];
  return {
    plugins: [react(), tailwindcss(), localApi()],
    build: {
      assetsInlineLimit: env.VITE_ROUTER === 'memory' ? Infinity : undefined,
      rolldownOptions:
        env.VITE_ROUTER === 'memory'
          ? { output: { codeSplitting: false } }
          : undefined,
    },
  };
});
