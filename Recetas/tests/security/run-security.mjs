import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ensureDevServer, RECETAS_ROOT } from '../lib/server-helper.mjs';

const RESULTS_DIR = path.join(RECETAS_ROOT, 'test-results');
fs.mkdirSync(RESULTS_DIR, { recursive: true });

function runCmd(cmd, args) {
  const isWin = process.platform === 'win32';
  const res = spawnSync(cmd, args, {
    cwd: RECETAS_ROOT,
    encoding: 'utf8',
    shell: isWin,
    maxBuffer: 10 * 1024 * 1024,
  });
  return {
    status: res.status ?? 1,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}

async function main() {
  const server = await ensureDevServer();
  let exitCode = 0;

  try {
    console.log('\n[1/3] Ejecutando pruebas dinámicas/SAST de seguridad (api-security.test.mjs)...');
    const apiSec = runCmd('node', ['--test', 'tests/security/api-security.test.mjs']);
    console.log(apiSec.stdout);
    if (apiSec.stderr) console.error(apiSec.stderr);
    if (apiSec.status !== 0) exitCode = 1;

    console.log('\n[2/3] Ejecutando ESLint Security SAST (eslint.security.config.mjs)...');
    const eslintRes = runCmd('npx', ['eslint', '-c', 'eslint.security.config.mjs', 'src', '--format', 'json']);
    let eslintSummary = { filesScanned: 0, errors: 0, warnings: 0, findings: [] };
    try {
      const parsed = JSON.parse(eslintRes.stdout || '[]');
      eslintSummary.filesScanned = parsed.length;
      for (const file of parsed) {
        eslintSummary.errors += file.errorCount || 0;
        eslintSummary.warnings += file.warningCount || 0;
        for (const msg of file.messages || []) {
          eslintSummary.findings.push({
            file: path.relative(RECETAS_ROOT, file.filePath),
            line: msg.line,
            severity: msg.severity === 2 ? 'error' : 'warning',
            ruleId: msg.ruleId,
            message: msg.message,
          });
        }
      }
    } catch {
      eslintSummary.parseError = eslintRes.stderr || eslintRes.stdout.slice(0, 500);
    }
    fs.writeFileSync(path.join(RESULTS_DIR, 'eslint-security.json'), JSON.stringify(eslintSummary, null, 2), 'utf8');
    console.log(`ESLint Security: ${eslintSummary.filesScanned} archivos, ${eslintSummary.errors} errores, ${eslintSummary.warnings} warnings.`);
    if (eslintSummary.errors > 0) exitCode = 1;

    console.log('\n[3/3] Ejecutando npm audit --json...');
    const auditRes = runCmd('npm', ['audit', '--json']);
    let auditSummary = { total: 0, critical: 0, high: 0, moderate: 0, low: 0, advisories: [] };
    try {
      const parsed = JSON.parse(auditRes.stdout || '{}');
      const v = parsed.metadata?.vulnerabilities || {};
      auditSummary = {
        total: v.total || 0,
        critical: v.critical || 0,
        high: v.high || 0,
        moderate: v.moderate || 0,
        low: v.low || 0,
        topPackages: Object.values(parsed.vulnerabilities || {})
          .filter((pkg) => pkg.severity === 'critical' || pkg.severity === 'high')
          .slice(0, 20)
          .map((pkg) => ({
            name: pkg.name,
            severity: pkg.severity,
            isDirect: pkg.isDirect,
            fixAvailable: Boolean(pkg.fixAvailable),
          })),
      };
    } catch {
      auditSummary.parseError = auditRes.stderr || 'No se pudo parsear npm audit --json';
    }
    fs.writeFileSync(path.join(RESULTS_DIR, 'npm-audit.json'), JSON.stringify(auditSummary, null, 2), 'utf8');
    console.log(`npm audit: total=${auditSummary.total} (critical=${auditSummary.critical}, high=${auditSummary.high}, moderate=${auditSummary.moderate}, low=${auditSummary.low})`);

    const summary = {
      generatedAt: new Date().toISOString(),
      apiSecurityExitCode: apiSec.status,
      eslintSecurity: {
        filesScanned: eslintSummary.filesScanned,
        errors: eslintSummary.errors,
        warnings: eslintSummary.warnings,
      },
      npmAudit: {
        total: auditSummary.total,
        critical: auditSummary.critical,
        high: auditSummary.high,
        moderate: auditSummary.moderate,
        low: auditSummary.low,
      },
    };
    fs.writeFileSync(path.join(RESULTS_DIR, 'security-summary.json'), JSON.stringify(summary, null, 2), 'utf8');
  } finally {
    await server.stop();
  }

  process.exit(exitCode);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
