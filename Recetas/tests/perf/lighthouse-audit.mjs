import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import lighthouse from 'lighthouse';
import { ensureDevServer, RECETAS_ROOT } from '../lib/server-helper.mjs';

const RESULTS_DIR = path.join(RECETAS_ROOT, 'test-results');
fs.mkdirSync(RESULTS_DIR, { recursive: true });

function findBrowserExecutable() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  throw new Error('No se encontró Google Chrome ni Microsoft Edge para ejecutar Lighthouse.');
}

function inspectBuildBudgets() {
  const distClient = path.join(RECETAS_ROOT, 'dist', 'client');
  const budgets = {
    distBuilt: fs.existsSync(distClient),
    largeHtmlFiles: [],
    largeJsChunks: [],
    largePublicImages: [],
  };

  if (budgets.distBuilt) {
    const walk = (dir) => {
      const out = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walk(full));
        else out.push(full);
      }
      return out;
    };
    const files = walk(distClient);
    for (const f of files) {
      const sizeKB = Math.round((fs.statSync(f).size / 1024) * 10) / 10;
      const rel = path.relative(distClient, f).replace(/\\/g, '/');
      if (f.endsWith('.html') && sizeKB > 100) {
        budgets.largeHtmlFiles.push({ file: rel, sizeKB });
      }
      if (f.endsWith('.js') && sizeKB > 500) {
        budgets.largeJsChunks.push({ file: rel, sizeKB });
      }
    }
    budgets.largeHtmlFiles.sort((a, b) => b.sizeKB - a.sizeKB);
    budgets.largeJsChunks.sort((a, b) => b.sizeKB - a.sizeKB);
  }

  const publicImages = path.join(RECETAS_ROOT, 'public', 'images');
  if (fs.existsSync(publicImages)) {
    for (const name of fs.readdirSync(publicImages)) {
      const full = path.join(publicImages, name);
      if (fs.statSync(full).isFile()) {
        const sizeKB = Math.round((fs.statSync(full).size / 1024) * 10) / 10;
        if (sizeKB > 400) budgets.largePublicImages.push({ file: `public/images/${name}`, sizeKB });
      }
    }
  }

  return budgets;
}

async function runSingleLighthouse(url, formFactor, port) {
  const result = await lighthouse(url, {
    port,
    output: 'json',
    logLevel: 'error',
    onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
    formFactor,
    screenEmulation:
      formFactor === 'desktop'
        ? { mobile: false, width: 1440, height: 900, deviceScaleFactor: 1, disabled: false }
        : { mobile: true, width: 390, height: 844, deviceScaleFactor: 2, disabled: false },
    throttlingMethod: 'provided',
  });

  const { lhr } = result;
  const cats = lhr.categories;
  const audits = lhr.audits;
  return {
    url,
    formFactor,
    scores: {
      performance: Math.round((cats.performance?.score || 0) * 100),
      accessibility: Math.round((cats.accessibility?.score || 0) * 100),
      bestPractices: Math.round((cats['best-practices']?.score || 0) * 100),
      seo: Math.round((cats.seo?.score || 0) * 100),
    },
    metrics: {
      fcp: audits['first-contentful-paint']?.displayValue || null,
      lcp: audits['largest-contentful-paint']?.displayValue || null,
      tbt: audits['total-blocking-time']?.displayValue || null,
      cls: audits['cumulative-layout-shift']?.displayValue || null,
      speedIndex: audits['speed-index']?.displayValue || null,
    },
  };
}

async function main() {
  const server = await ensureDevServer();
  const executablePath = findBrowserExecutable();
  const port = 9226;

  const browser = await puppeteer.launch({
    executablePath,
    headless: 'new',
    args: [`--remote-debugging-port=${port}`, '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  try {
    const targets = [
      { route: '/', formFactor: 'mobile' },
      { route: '/', formFactor: 'desktop' },
      { route: '/recipes', formFactor: 'mobile' },
      { route: '/recipes', formFactor: 'desktop' },
      { route: '/calculadora', formFactor: 'mobile' },
      { route: '/marketplace', formFactor: 'mobile' },
      { route: '/blog', formFactor: 'mobile' },
    ];

    const audits = [];
    for (const t of targets) {
      console.log(`[Lighthouse] (${t.formFactor}) ${t.route}`);
      audits.push(await runSingleLighthouse(`${server.baseUrl}${t.route}`, t.formFactor, port));
    }

    const budgets = inspectBuildBudgets();
    const payload = {
      generatedAt: new Date().toISOString(),
      browserExecutable: executablePath,
      audits,
      budgets,
    };

    fs.writeFileSync(path.join(RESULTS_DIR, 'perf-results.json'), JSON.stringify(payload, null, 2), 'utf8');

    const mdLines = [
      '# Reporte de Rendimiento (Lighthouse + Presupuestos)',
      '',
      `Generado: ${payload.generatedAt}`,
      '',
      '| Ruta | Perfil | Perf | A11y | Best Pract. | SEO | FCP | LCP | TBT | CLS |',
      '|------|--------|------|------|-------------|-----|-----|-----|-----|-----|',
      ...audits.map(
        (a) =>
          `| ${a.url} | ${a.formFactor} | ${a.scores.performance} | ${a.scores.accessibility} | ${a.scores.bestPractices} | ${a.scores.seo} | ${a.metrics.fcp} | ${a.metrics.lcp} | ${a.metrics.tbt} | ${a.metrics.cls} |`
      ),
      '',
      `## Presupuestos de Build (${budgets.distBuilt ? 'dist/client analizado' : 'ejecuta npm run build para medir chunks'})`,
      `- HTML > 100 KB: ${budgets.largeHtmlFiles.length}`,
      `- Chunks JS > 500 KB: ${budgets.largeJsChunks.length}`,
      `- Imágenes públicas > 400 KB: ${budgets.largePublicImages.length}`,
    ];

    fs.writeFileSync(path.join(RESULTS_DIR, 'perf-report.md'), mdLines.join('\n'), 'utf8');

    const minPerf = Math.min(...audits.map((a) => a.scores.performance));
    console.log(`Lighthouse completo. Peor puntaje Performance: ${minPerf}/100`);
    if (minPerf < 75) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    await server.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
