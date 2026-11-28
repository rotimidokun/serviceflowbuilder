import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Serves `api/ai.ts` during `npm run dev`.
 *
 * Vercel picks up the `api/` folder automatically in production, but Vite
 * does not. This middleware loads the exact same handler so local dev and
 * the deployed app behave identically.
 */
function localApiPlugin(): Plugin {
  return {
    name: 'serviceflowbuilder:local-api',
    configureServer(server) {
      server.middlewares.use('/api/ai', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed.' }));
          return;
        }

        let raw = '';
        req.on('data', (chunk: Buffer) => {
          raw += chunk.toString();
        });
        req.on('end', () => {
          void (async () => {
            let body: unknown = {};
            try {
              body = raw ? JSON.parse(raw) : {};
            } catch {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Invalid JSON body.' }));
              return;
            }

            try {
              const mod = await server.ssrLoadModule('/api/ai.ts');
              const handler = mod.default as (
                request: unknown,
                response: unknown,
              ) => Promise<void>;

              let statusCode = 200;
              const adapter = {
                status(code: number) {
                  statusCode = code;
                  return adapter;
                },
                setHeader(name: string, value: string) {
                  res.setHeader(name, value);
                },
                json(payload: unknown) {
                  res.statusCode = statusCode;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify(payload));
                },
              };

              await handler({ method: req.method, body }, adapter);
            } catch (error) {
              console.error('Local API handler failed:', error);
              if (!res.headersSent) {
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Local API handler failed.' }));
              }
            }
          })();
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Vite only exposes VITE_-prefixed variables to import.meta.env. The API
  // key must stay unprefixed so it never reaches the browser bundle, so load
  // everything into process.env for the server-side handler.
  const env = loadEnv(mode, process.cwd(), '');
  for (const [key, value] of Object.entries(env)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }

  return {
    plugins: [react(), localApiPlugin()],
    build: {
      outDir: 'dist',
    },
  };
});
