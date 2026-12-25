import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ensureDevServer, isServerAlive, RECETAS_ROOT } from './lib/server-helper.mjs';

const RESULTS_DIR = path.join(RECETAS_ROOT, 'test-results');
fs.mkdirSync(RESULTS_DIR, { recursive: true });

function parseArgList(prefix) {
  const arg = process.argv.find((a) => a.startsWith(prefix));
  if (!arg) return [];
  return arg
    .slice(prefix.length)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const onlyList = parseArgList('--only=');
const skipList = new Set(parseArgList('--skip='));

const STEPS = [
  { id: 'unit', label: 'Pruebas Unitarias (npm run test:unit)', cmd: 'npm', args: ['run', 'test:unit'], needsServer: false },
  { id: 'check', label: 'Chequeo Estático Astro/TS (npm run check)', cmd: 'npm', args: ['run', 'check'], needsServer: false },
  { id: 'security', label: 'Suite de Seguridad (npm run test:security)', cmd: 'npm', args: ['run', 'test:security'], needsServer: true },
  { id: 'e2e', label: 'E2E Navegador Chrome (npm run test:e2e)', cmd: 'npm', args: ['run', 'test:e2e'], needsServer: true },
  {
    id: 'a11y',
    label: 'Accesibilidad WCAG (npm run test:a11y)',
    cmd: 'npm',
    args: ['run', 'test:a11y'],
    needsServer: true,
    env: {
      PLAYWRIGHT_JSON_OUTPUT: 'test-results/playwright-a11y-results.json',
      PLAYWRIGHT_HTML_OUTPUT: 'playwright-report-a11y',
    },
  },
  { id: 'load', label: 'Carga, Estrés y Concurrencia (npm run test:load)', cmd: 'npm', args: ['run', 'test:load'], needsServer: true },
  { id: 'perf', label: 'Rendimiento Lighthouse (npm run test:perf)', cmd: 'npm', args: ['run', 'test:perf'], needsServer: true },
];

async function main() {
  let server = null;
  const report = [];
  let anyFailed = false;
  const baseUrl = process.env.BASE_URL || 'http://localhost:4321';

  try {
    const selected = STEPS.filter((s) => {
      if (onlyList.length > 0 && !onlyList.includes(s.id)) return false;
      if (skipList.has(s.id)) return false;
      return true;
    });

    let loadRan = false;
    for (const step of selected) {
      if (step.id === 'perf' && loadRan && server) {
        await server.stop();
        server = null;
      }
      if (step.needsServer && (!server || !(await isServerAlive(baseUrl)))) {
        if (server) await server.stop();
        server = await ensureDevServer(baseUrl);
      }
      if (step.id === 'load') {
        loadRan = true;
      }
      if (step.id === 'a11y') {
        fs.rmSync(path.join(RESULTS_DIR, 'a11y-violations.json'), { force: true });
      }
      console.log(`\n============================================================`);
      console.log(`▶ Ejecutando [${step.id}]: ${step.label}`);
      console.log(`============================================================`);

      const started = Date.now();
      const res = spawnSync(step.cmd, step.args, {
        cwd: RECETAS_ROOT,
        stdio: 'inherit',
        shell: process.platform === 'win32',
        env: { ...process.env, BASE_URL: server ? server.baseUrl : baseUrl, ...(step.env || {}) },
      });
      const durationSec = Math.round(((Date.now() - started) / 1000) * 10) / 10;
      const passed = res.status === 0;
      if (!passed) anyFailed = true;

      report.push({
        id: step.id,
        label: step.label,
        status: passed ? 'PASSED' : 'FAILED',
        exitCode: res.status ?? 1,
        durationSec,
      });
    }
  } finally {
    if (server) await server.stop();
  }

  const summaryJson = {
    generatedAt: new Date().toISOString(),
    baseUrl,
    overallStatus: anyFailed ? 'FAILED' : 'PASSED',
    steps: report,
  };
  fs.writeFileSync(path.join(RESULTS_DIR, 'summary.json'), JSON.stringify(summaryJson, null, 2), 'utf8');

  const md = [
    '# Reporte Maestro de Pruebas — ChileBiteFront (`Recetas`)',
    '',
    `- **Fecha:** ${summaryJson.generatedAt}`,
    `- **URL:** ${summaryJson.baseUrl}`,
    `- **Estado Global:** **${summaryJson.overallStatus}**`,
    '',
    '| Suite | Estado | Código | Duración |',
    '|-------|--------|--------|----------|',
    ...report.map((r) => `| ${r.label} | **${r.status}** | ${r.exitCode} | ${r.durationSec}s |`),
    '',
    '## Artefactos Detallados en `test-results/`',
    '- `test-results/playwright-results.json` y `playwright-report/` (E2E & trazas)',
    '- `test-results/a11y-violations.json` (WCAG 2.1 AA con axe-core)',
    '- `test-results/security-summary.json`, `eslint-security.json`, `npm-audit.json`',
    '- `test-results/autocannon-results.json`, `k6-summary.json`, `load-summary.json`',
    '- `test-results/perf-results.json`, `perf-report.md`',
  ].join('\n');

  fs.writeFileSync(path.join(RESULTS_DIR, 'summary-report.md'), md, 'utf8');
  console.log('\n' + md);
  process.exit(anyFailed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
