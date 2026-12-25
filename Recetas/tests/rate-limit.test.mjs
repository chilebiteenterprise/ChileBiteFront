import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkMemoryRateLimit,
  clearRateLimitStore,
  getClientIp,
  getRateLimitRule,
} from '../src/lib/rateLimit.js';

test('getRateLimitRule asigna límites diferenciados para IA, pagos, analytics, SSR y omite estáticos', () => {
  assert.equal(getRateLimitRule('/_astro/app.js', 'GET'), null);
  assert.equal(getRateLimitRule('/images/hero.webp', 'GET'), null);

  const copilotPost = getRateLimitRule('/api/copilot', 'POST');
  assert.equal(copilotPost.bucket, 'api:copilot');
  assert.equal(copilotPost.limit, 15);
  assert.equal(copilotPost.maxBodyBytes, 128 * 1024);

  const payCreate = getRateLimitRule('/api/payments/create', 'POST');
  assert.equal(payCreate.bucket, 'api:payments:write');
  assert.equal(payCreate.limit, 15);

  const analyticsPost = getRateLimitRule('/api/analytics/event', 'POST');
  assert.equal(analyticsPost.bucket, 'api:analytics');
  assert.equal(analyticsPost.limit, 60);

  const homeSsr = getRateLimitRule('/', 'GET');
  assert.equal(homeSsr.bucket, 'ssr:page');
  assert.equal(homeSsr.limit, 120);
});

test('getClientIp prioriza cabeceras de proxy reales y normaliza listas', () => {
  const req = new Request('http://localhost:4321/', {
    headers: {
      'x-vercel-forwarded-for': '198.51.100.10, 10.0.0.1',
      'x-forwarded-for': '203.0.113.5',
    },
  });
  assert.equal(getClientIp(req, '127.0.0.1'), '198.51.100.10');

  const reqNoHeaders = new Request('http://localhost:4321/');
  assert.equal(getClientIp(reqNoHeaders, '127.0.0.1'), '127.0.0.1');
});

test('checkMemoryRateLimit bloquea exceso dentro de ventana y reinicia al expirar', () => {
  clearRateLimitStore();
  const baseNow = 1_700_000_000_000;
  const rule = { limit: 3, windowMs: 10_000 };

  for (let i = 1; i <= 3; i++) {
    const res = checkMemoryRateLimit('api:copilot:ip1', rule, baseNow + i * 100);
    assert.equal(res.allowed, true);
    assert.equal(res.remaining, 3 - i);
  }

  const blocked = checkMemoryRateLimit('api:copilot:ip1', rule, baseNow + 500);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSec >= 9);

  // Al vencer la ventana, vuelve a permitir
  const reset = checkMemoryRateLimit('api:copilot:ip1', rule, baseNow + 10_500);
  assert.equal(reset.allowed, true);
  assert.equal(reset.remaining, 2);
});
