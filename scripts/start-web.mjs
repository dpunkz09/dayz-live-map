import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { loadWebEnv, webRoot } from './load-web-env.mjs';

const require = createRequire(import.meta.url);
const mode = process.argv[2];
try {
  if (!['start', 'dev'].includes(mode) || process.argv.length !== 3) {
    throw new Error('Use npm start or npm run dev; configure PORT in .env.local or .env.');
  }
  const { port, localOrigin, appOrigin } = loadWebEnv(mode === 'dev');
  console.log(`[LiveMap] Starting on ${localOrigin}; allowed browser origin: ${appOrigin}`);
  const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), mode, '--hostname', '127.0.0.1', '--port', port], {
    cwd: webRoot, env: process.env, stdio: 'inherit', shell: false
  });
  // Forward termination when the launcher is stopped directly (e.g. a service).
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
    if (child.exitCode === null && child.signalCode === null) child.kill(signal);
  });
  child.on('error', err => { console.error(`[LiveMap] ${err.message}`); process.exitCode = 1; });
  child.on('exit', (code, signal) => { process.exitCode = code ?? (signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : 1); });
} catch (err) {
  console.error(`[LiveMap] ${err.message}`);
  process.exitCode = 1;
}
