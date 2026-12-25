import { spawn, execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const RECETAS_ROOT = path.resolve(__dirname, '../..');
export const DEFAULT_BASE_URL = process.env.BASE_URL || 'http://localhost:4321';

export async function isServerAlive(baseUrl = DEFAULT_BASE_URL) {
  try {
    const res = await fetch(`${baseUrl}/privacidad`, { signal: AbortSignal.timeout(2500) });
    return res.status >= 200 && res.status < 500;
  } catch {
    return false;
  }
}

export async function ensureDevServer(baseUrl = DEFAULT_BASE_URL) {
  if (await isServerAlive(baseUrl)) {
    return {
      baseUrl,
      startedByUs: false,
      stop: async () => {},
    };
  }

  const isWin = process.platform === 'win32';
  const child = spawn(isWin ? 'npm.cmd' : 'npm', ['run', 'dev', '--', '--host', '127.0.0.1'], {
    cwd: RECETAS_ROOT,
    stdio: 'ignore',
    shell: isWin,
    detached: !isWin,
  });

  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (await isServerAlive(baseUrl)) {
      return {
        baseUrl,
        startedByUs: true,
        stop: async () => {
          try {
            if (isWin && child.pid) {
              execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
            } else if (child.pid) {
              process.kill(-child.pid, 'SIGTERM');
            }
          } catch {
            try {
              child.kill('SIGKILL');
            } catch {}
          }
        },
      };
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  try {
    if (isWin && child.pid) execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
    else child.kill('SIGKILL');
  } catch {}
  throw new Error(`El servidor Astro dev no respondió en ${baseUrl} tras 90s.`);
}

export async function resolveK6BaseUrl(baseUrl = DEFAULT_BASE_URL) {
  try {
    const parsed = new URL(baseUrl);
    if (parsed.hostname === 'localhost') {
      const port = parsed.port || '4321';
      const ipv4 = `${parsed.protocol}//127.0.0.1:${port}`;
      if (await isServerAlive(ipv4)) return ipv4;
      const ipv6 = `${parsed.protocol}//[::1]:${port}`;
      if (await isServerAlive(ipv6)) return ipv6;
    }
  } catch {}
  return baseUrl;
}
