import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ensureDevServer, isServerAlive, resolveK6BaseUrl, RECETAS_ROOT } from '../lib/server-helper.mjs';
import { runAutocannonSuite } from './autocannon-load.mjs';

const RESULTS_DIR = path.join(RECETAS_ROOT, 'test-results');
fs.mkdirSync(RESULTS_DIR, { recursive: true });

function findK6Binary() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'k6', 'k6.exe'),
    'C:\\Program Files\\k6\\k6.exe',
    'k6',
  ];
  for (const c of candidates) {
    if (c !== 'k6' && !fs.existsSync(c)) continue;
    const check = spawnSync(c, ['version'], { encoding: 'utf8', shell: false });
    if (check.status === 0) return c;
  }
  return null;
}

async function main() {
  const server = await ensureDevServer();
  let exitCode = 0;

  try {
    console.log('\n[1/3] Ejecutando pruebas de concurrencia y race conditions (concurrency.test.mjs)...');
    const conc = spawnSync('node', ['--test', 'tests/load/concurrency.test.mjs'], {
      cwd: RECETAS_ROOT,
      encoding: 'utf8',
      shell: process.platform === 'win32',
    });
    console.log(conc.stdout || '');
    if (conc.stderr) console.error(conc.stderr);
    if (conc.status !== 0) exitCode = 1;

    console.log('\n[2/3] Ejecutando pruebas de carga y saturación con Autocannon...');
    const autocannonResults = await runAutocannonSuite(server.baseUrl);

    console.log('\n[3/3] Buscando Grafana k6...');
    const k6Bin = findK6Binary();
    let k6Executed = false;
    let k6Status = null;
    let serverSurvivedAfterK6 = true;
    if (k6Bin) {
      const k6BaseUrl = await resolveK6BaseUrl(server.baseUrl);
      console.log(`k6 detectado en "${k6Bin}". Ejecutando tests/load/k6-load.js contra ${k6BaseUrl}...`);
      const k6Run = spawnSync(
        k6Bin,
        ['run', 'tests/load/k6-load.js', `--summary-export=${path.join('test-results', 'k6-summary.json')}`],
        {
          cwd: RECETAS_ROOT,
          stdio: 'inherit',
          shell: false,
          env: { ...process.env, BASE_URL: k6BaseUrl },
        }
      );
      k6Executed = true;
      k6Status = k6Run.status ?? 1;
      serverSurvivedAfterK6 = await isServerAlive(server.baseUrl);
      if (!serverSurvivedAfterK6) {
        console.error(`[k6] HALLAZGO CRÍTICO: El servidor local dejó de responder en ${server.baseUrl} durante la rampa de carga de k6.`);
        exitCode = 1;
      }
      if (k6Status !== 0) exitCode = 1;
    } else {
      console.log('k6 no está instalado aún en PATH ni en C:\\Program Files\\k6\\k6.exe; omitiendo paso k6 (Autocannon sí corrió completo).');
    }

    fs.writeFileSync(
      path.join(RESULTS_DIR, 'load-summary.json'),
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          concurrencyExitCode: conc.status,
          autocannonScenarios: autocannonResults.length,
          k6Executed,
          k6ExitCode: k6Status,
          serverSurvivedAfterK6,
        },
        null,
        2
      ),
      'utf8'
    );
  } finally {
    await server.stop();
  }

  process.exitCode = exitCode;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
