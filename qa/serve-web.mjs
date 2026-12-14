import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

if (!process.env.QA_WEB_ROOT) throw new Error('QA_WEB_ROOT is required');
const root = path.resolve(process.env.QA_WEB_ROOT);
const require = createRequire(path.join(root, 'package.json'));
const load = async name => import(pathToFileURL(require.resolve(name)).href);
const { createServer } = await load('vite');
const { default: react } = await load('@vitejs/plugin-react');
const { default: tailwind } = await load('@tailwindcss/vite');
const temporary = await mkdtemp(path.join(tmpdir(), 'gausatva-browser-'));
// Do not load the application's .env files or existing Vite proxy configuration.
const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  base: '/admin-dashboard/', plugins: [react(), tailwind()],
  define: {'import.meta.env.VITE_API_BASE_URL': JSON.stringify('http://127.0.0.1:1')},
  resolve: { alias: {'@': path.join(root, 'src')} },
  server: { host: '127.0.0.1', port: 4179, strictPort: true, ws: false },
});
await server.listen();
async function stop() { await server.close(); await rm(temporary, {recursive:true, force:true}); process.exit(0); }
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
