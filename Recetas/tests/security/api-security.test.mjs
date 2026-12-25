import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RECETAS_ROOT, DEFAULT_BASE_URL } from '../lib/server-helper.mjs';

const BASE_URL = DEFAULT_BASE_URL;
const SRC_ROOT = path.join(RECETAS_ROOT, 'src');

function readSrc(relPath) {
  return fs.readFileSync(path.join(SRC_ROOT, relPath), 'utf8');
}

test('Auth Bypass: endpoints protegidos rechazan peticiones sin sesión o con token manipulado', async () => {
  const protectedCalls = [
    { method: 'POST', path: '/api/copilot', body: { message: 'hola' } },
    { method: 'GET', path: '/api/admin/dashboard' },
    { method: 'POST', path: '/api/admin/autocomplete-ingredient', body: { nombre: 'pollo' } },
    { method: 'POST', path: '/api/payments/create', body: { planId: 'ai_pro' } },
    { method: 'POST', path: '/api/payments/commit', body: { token_ws: 'fake_token' } },
    { method: 'POST', path: '/api/payments/locale', body: { name: 'Local Test' } },
  ];

  const badTokens = [
    null,
    'Bearer invalid.jwt.token',
    'Bearer eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJyb2xlIjoiYWRtaW4ifQ.',
  ];

  for (const call of protectedCalls) {
    for (const auth of badTokens) {
      const headers = { 'Content-Type': 'application/json' };
      if (auth) {
        headers.Authorization = auth;
        headers['X-Supabase-Auth'] = auth;
      }

      const res = await fetch(`${BASE_URL}${call.path}`, {
        method: call.method,
        headers,
        body: call.body ? JSON.stringify(call.body) : undefined,
      });

      assert.equal(
        res.status,
        401,
        `${call.method} ${call.path} con auth=${auth || 'none'} debe retornar 401 y retornó ${res.status}`
      );
    }
  }
});

test('SQLi / XSS / Path Traversal: rutas SSR y APIs no devuelven 500 ni reflejan XSS sin escapar', async () => {
  const maliciousSegments = [
    "' OR 1=1--",
    '1 UNION SELECT null,null--',
    '<script>alert(1)</script>',
    '../../etc/passwd',
    '${7*7}',
  ];

  for (const payload of maliciousSegments) {
    const encoded = encodeURIComponent(payload);
    const res = await fetch(`${BASE_URL}/recipes/${encoded}`);
    assert.ok(res.status < 500, `SSR /recipes/${payload} no debe devolver 5xx (status=${res.status})`);
    const html = await res.text();
    assert.equal(
      html.includes('<script>alert(1)</script>'),
      false,
      `SSR /recipes/${payload} reflejó <script> sin escapar`
    );
    assert.equal(
      /postgres|syntax error at or near|stack trace/i.test(html),
      false,
      `SSR /recipes/${payload} expuso detalle técnico de BD`
    );
  }

  const sqliBodies = [
    { eventType: 'session_start', sessionId: "' OR '1'='1", pagePath: '/<script>alert(1)</script>' },
    { events: 'not-an-array' },
    { eventType: "'; DROP TABLE analytics_events;--" },
  ];

  for (const body of sqliBodies) {
    const res = await fetch(`${BASE_URL}/api/analytics/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.ok(res.status < 500, `/api/analytics/event devolvió ${res.status} ante payload malicioso`);
  }

  const feedbackPayloads = [
    { sessionId: "' OR 1=1--", csatScore: 99, comment: '<img src=x onerror=alert(1)>' },
    { sessionId: '', csatScore: '1 OR 1=1' },
  ];
  for (const body of feedbackPayloads) {
    const res = await fetch(`${BASE_URL}/api/analytics/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 400, `/api/analytics/feedback debe rechazar con 400 payload inválido (fue ${res.status})`);
  }
});

test('Cabeceras de seguridad HTTP mínimas presentes en páginas públicas', async () => {
  const res = await fetch(`${BASE_URL}/`);
  const missing = [];
  if (!res.headers.get('x-content-type-options')) missing.push('X-Content-Type-Options');
  if (!res.headers.get('x-frame-options') && !(res.headers.get('content-security-policy') || '').includes('frame-ancestors')) {
    missing.push('X-Frame-Options / CSP frame-ancestors');
  }
  if (!res.headers.get('referrer-policy')) missing.push('Referrer-Policy');
  if (!res.headers.get('content-security-policy')) missing.push('Content-Security-Policy');

  assert.deepEqual(missing, [], `Faltan cabeceras de seguridad HTTP en GET /: ${missing.join(', ')}`);
});

test('Rate Limiting anti-bot: ráfaga sobre API devuelve HTTP 429 con Retry-After y X-RateLimit-*', async () => {
  const testIp = `203.0.113.${Math.floor(Math.random() * 200) + 10}`;
  let saw429 = false;
  let last429Headers = null;

  for (let i = 0; i < 65; i++) {
    const res = await fetch(`${BASE_URL}/api/payments/status`, {
      headers: { 'x-forwarded-for': testIp },
    });
    assert.ok(res.status === 200 || res.status === 429, `Status inesperado en ráfaga: ${res.status}`);
    if (res.status === 429) {
      saw429 = true;
      last429Headers = res.headers;
      break;
    }
  }

  assert.equal(saw429, true, 'El middleware de rate limiting debió bloquear la ráfaga con HTTP 429');
  assert.ok(Number(last429Headers.get('retry-after')) >= 1, 'Falta cabecera Retry-After en respuesta 429');
  assert.ok(last429Headers.get('x-ratelimit-limit'), 'Falta cabecera X-RateLimit-Limit en respuesta 429');
});

test('Seguridad en código fuente: sin secretos fallback, sin open-redirect Webpay, ni rutas 404 de auth', () => {
  const webpay = readSrc('lib/webpayService.js');
  assert.equal(
    webpay.includes('chilebite-webpay3g-default-server-secret'),
    false,
    'webpayService.js contiene secreto HMAC por defecto hardcoded'
  );

  const payCreate = readSrc('pages/api/payments/create.js');
  assert.equal(
    /body\.returnOrigin\s*\|\|/.test(payCreate) && !/ALLOWED_ORIGINS|allowlist/i.test(payCreate),
    false,
    'api/payments/create.js acepta body.returnOrigin sin validar contra lista blanca (Open Redirect)'
  );

  const payLocale = readSrc('pages/api/payments/locale.js');
  assert.equal(
    /\^https\?:|new URL\(/i.test(payLocale),
    true,
    'api/payments/locale.js debe validar explícitamente protocolo https/http para body.image'
  );

  const loginJsx = readSrc('features/auth/components/Login.jsx');
  const navbarJsx = readSrc('shared/layout/Navbar.jsx');
  assert.equal(loginJsx.includes('/RecuperarPassword'), false, 'Login.jsx apunta a /RecuperarPassword (404)');
  assert.equal(navbarJsx.includes('/RecuperarPassword'), false, 'Navbar.jsx apunta a /RecuperarPassword (404)');

  const sitemapPath = path.join(RECETAS_ROOT, 'dist', 'client', 'sitemap-0.xml');
  if (fs.existsSync(sitemapPath)) {
    const sitemap = fs.readFileSync(sitemapPath, 'utf8');
    assert.equal(sitemap.includes('/admin/dashboard'), false, 'sitemap-0.xml expone rutas /admin/*');
    assert.equal(sitemap.includes('/profile'), false, 'sitemap-0.xml expone rutas /profile/*');
  }
});
