import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Serves POST /api/ai-overview during `npm run dev`, using the same code as production.
function aiOverviewDevApi(): Plugin {
  return {
    name: 'ai-overview-dev-api',
    configureServer: installOverview,
    configurePreviewServer: installOverview,
  };
}

function installOverview(
  server: import('vite').ViteDevServer | import('vite').PreviewServer,
) {
  server.middlewares.use(async (req, res, next) => {
    if (req.url?.split('?')[0] !== '/api/ai-overview') return next();
    try {
      const { serveOverview } = await import('./server/overview.mjs');
      await serveOverview(req, res);
    } catch (err) {
      next(err);
    }
  });
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), tailwindcss(), aiOverviewDevApi()],
    build: {
      assetsInlineLimit: env.VITE_ROUTER === 'memory' ? Infinity : undefined,
      rolldownOptions:
        env.VITE_ROUTER === 'memory'
          ? { output: { codeSplitting: false } }
          : undefined,
    },
  };
});
