import fs from 'node:fs';
import path from 'node:path';
import autocannon from 'autocannon';
import { RECETAS_ROOT, DEFAULT_BASE_URL } from '../lib/server-helper.mjs';

const RESULTS_DIR = path.join(RECETAS_ROOT, 'test-results');
fs.mkdirSync(RESULTS_DIR, { recursive: true });

function runScenario(opts) {
  return new Promise((resolve, reject) => {
    const instance = autocannon(opts, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    autocannon.track(instance, { renderProgressBar: false });
  });
}

function summarizeResult(name, res, allowedStatuses = [200]) {
  const statusCodes = res.statusCodeStats || {};
  const non2xxOrExpected = Object.entries(statusCodes)
    .filter(([code]) => !allowedStatuses.includes(Number(code)))
    .reduce((acc, [, v]) => acc + (v?.count || 0), 0);

  return {
    name,
    url: res.url,
    connections: res.connections,
    durationSec: res.duration,
    requestsTotal: res.requests?.total || 0,
    rpsAvg: Math.round((res.requests?.average || 0) * 10) / 10,
    rpsMin: res.requests?.min || 0,
    rpsMax: res.requests?.max || 0,
    latencyAvgMs: Math.round((res.latency?.average || 0) * 10) / 10,
    latencyP50Ms: res.latency?.p50 || 0,
    latencyP95Ms: res.latency?.p97_5 || res.latency?.p99 || 0,
    latencyP99Ms: res.latency?.p99 || 0,
    latencyMaxMs: res.latency?.max || 0,
    errors: res.errors || 0,
    timeouts: res.timeouts || 0,
    nonExpectedResponses: non2xxOrExpected,
    statusCodes: Object.fromEntries(
      Object.entries(statusCodes).map(([k, v]) => [k, v?.count || 0])
    ),
  };
}

export async function runAutocannonSuite(baseUrl = DEFAULT_BASE_URL) {
  const scenarios = [
    {
      name: 'Load sostenido SSR Home (25 conn, 8s)',
      allowedStatuses: [200, 429],
      opts: {
        url: `${baseUrl}/`,
        connections: 25,
        duration: 8,
        timeout: 10,
      },
    },
    {
      name: 'Load sostenido API Payments Status (25 conn, 8s)',
      allowedStatuses: [200, 429],
      opts: {
        url: `${baseUrl}/api/payments/status`,
        connections: 25,
        duration: 8,
        timeout: 10,
      },
    },
    {
      name: 'Stress / Saturación API Copilot GET (60 conn, 8s)',
      allowedStatuses: [200, 429],
      opts: {
        url: `${baseUrl}/api/copilot`,
        connections: 60,
        duration: 8,
        timeout: 10,
      },
    },
    {
      name: 'Stress Validación Analytics Event vacío -> 400 (60 conn, 8s)',
      allowedStatuses: [400, 429],
      opts: {
        url: `${baseUrl}/api/analytics/event`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        connections: 60,
        duration: 8,
        timeout: 10,
      },
    },
    {
      name: 'Burst Auth Rejection Admin Dashboard -> 401 (50 conn, 8s)',
      allowedStatuses: [401, 429],
      opts: {
        url: `${baseUrl}/api/admin/dashboard`,
        connections: 50,
        duration: 8,
        timeout: 10,
      },
    },
  ];

  const summaries = [];
  for (const s of scenarios) {
    console.log(`\n[Autocannon] ${s.name}...`);
    const raw = await runScenario(s.opts);
    const summary = summarizeResult(s.name, raw, s.allowedStatuses);
    summaries.push(summary);
    console.log(
      `  RPS=${summary.rpsAvg} req/s | p50=${summary.latencyP50Ms}ms | p99=${summary.latencyP99Ms}ms | errors=${summary.errors} | timeouts=${summary.timeouts} | codes=${JSON.stringify(summary.statusCodes)}`
    );
  }

  const outFile = path.join(RESULTS_DIR, 'autocannon-results.json');
  fs.writeFileSync(outFile, JSON.stringify({ generatedAt: new Date().toISOString(), scenarios: summaries }, null, 2), 'utf8');
  return summaries;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  runAutocannonSuite().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
