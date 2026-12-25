import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
import { DEFAULT_BASE_URL } from '../lib/server-helper.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(__dirname, '../../src');

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const relative = specifier.slice(2);
      const candidates = [
        path.join(srcRoot, `${relative}.js`),
        path.join(srcRoot, `${relative}.mjs`),
        path.join(srcRoot, relative),
      ];
      for (const candidate of candidates) {
        try {
          return nextResolve(pathToFileURL(candidate).href, context);
        } catch {}
      }
    }
    return nextResolve(specifier, context);
  },
});

const copilotMod = await import('@/pages/api/copilot');

test('Concurrencia HTTP real en local: 40 peticiones paralelas sin respuestas 5xx', async () => {
  const urls = [
    `${DEFAULT_BASE_URL}/`,
    `${DEFAULT_BASE_URL}/privacidad`,
    `${DEFAULT_BASE_URL}/api/copilot`,
    `${DEFAULT_BASE_URL}/api/payments/status`,
  ];

  const responses = await Promise.all(
    Array.from({ length: 40 }, (_, i) => fetch(urls[i % urls.length]))
  );

  for (const res of responses) {
    assert.equal(res.status, 200, `Concurrencia HTTP devolvió status inesperado ${res.status} en ${res.url}`);
  }
});

test('Race Condition TOCTOU en cuota de /api/copilot (mocked): peticiones paralelas superan límite 10/mes', async () => {
  const prevUrl = process.env.PUBLIC_SUPABASE_URL;
  const prevKey = process.env.PUBLIC_SUPABASE_ANON_KEY;
  const prevGem = process.env.GEMINI_API_KEY;
  const origFetch = globalThis.fetch;

  process.env.PUBLIC_SUPABASE_URL = 'https://mock-race.supabase.co';
  process.env.PUBLIC_SUPABASE_ANON_KEY = 'mock-anon';
  process.env.GEMINI_API_KEY = 'mock-gemini-key';

  const usageRef = { count: 9 };
  // El módulo real de @supabase/supabase-js está importado dentro de copilot.js;
  // interceptamos fetch hacia Supabase Auth/REST + Gemini para simular concurrencia realista sin red externa.
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('mock-race.supabase.co/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'race-user-1', user_metadata: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (u.includes('mock-race.supabase.co/rest/v1/ai_usage_log') && (!init?.method || init.method === 'GET')) {
      await new Promise((r) => setTimeout(r, 30));
      return new Response(
        JSON.stringify(Array.from({ length: usageRef.count }, (_, idx) => ({ id: idx + 1 }))),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (u.includes('mock-race.supabase.co/rest/v1/ai_usage_log') && init?.method === 'POST') {
      usageRef.count += 1;
      return new Response(JSON.stringify([{ id: usageRef.count }]), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (u.includes('mock-race.supabase.co/rest/v1/core_ingrediente')) {
      return new Response(JSON.stringify([{ id: 1, nombre: 'Huevo' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      await new Promise((r) => setTimeout(r, 80));
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: { parts: [{ text: JSON.stringify({ tipo: 'texto', mensaje: 'Ok huevo' }) }] },
            },
          ],
          usageMetadata: { totalTokenCount: 50 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const parallelRequests = Array.from({ length: 5 }, () =>
      copilotMod.POST({
        request: new Request('http://localhost:4321/api/copilot', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer mock-jwt',
          },
          body: JSON.stringify({ message: 'Receta con huevo' }),
        }),
      })
    );

    const results = await Promise.all(parallelRequests);
    const ok200Count = results.filter((r) => r.status === 200).length;

    // Solo quedaba 1 cupo disponible (9/10); si pasan >1, existe Race Condition TOCTOU
    assert.equal(
      ok200Count,
      1,
      `Race condition TOCTOU detectada en cuota gratuita: con 9/10 usadas, ${ok200Count} peticiones paralelas lograron pasar (debería pasar máx 1)`
    );
  } finally {
    globalThis.fetch = origFetch;
    process.env.PUBLIC_SUPABASE_URL = prevUrl;
    process.env.PUBLIC_SUPABASE_ANON_KEY = prevKey;
    process.env.GEMINI_API_KEY = prevGem;
  }
});

test('Concurrencia /api/payments/commit sin token y firma HMAC webpayService: responde sin 500 ni colisiones', async () => {
  const { signSubscriptionRecord, verifySubscriptionRecord } = await import('../../src/lib/webpayService.js');
  const payload = {
    userId: 'pay-user-1',
    planId: 'ai_pro',
    buyOrder: 'CBAI-CONC-001',
    authorizationCode: '1213',
    expiresAt: '2027-01-01T00:00:00.000Z',
  };

  const hmacResults = await Promise.all(
    Array.from({ length: 20 }, async () => {
      const signature = signSubscriptionRecord(payload);
      return verifySubscriptionRecord(payload.userId, {
        ...payload,
        status: 'active',
        signature,
      });
    })
  );
  assert.equal(
    hmacResults.every((valid) => valid === true),
    true,
    'Verificación HMAC concurrente debe ser determinística'
  );

  const commitReqs = Array.from({ length: 5 }, () =>
    fetch(`${DEFAULT_BASE_URL}/api/payments/commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token_ws: 'tbk-token-concurrent-test' }),
      signal: AbortSignal.timeout(8000),
    })
  );
  const resList = await Promise.all(commitReqs);
  assert.equal(
    resList.every((r) => r.status === 401),
    true,
    `Peticiones concurrentes sin sesión en /api/payments/commit deben retornar 401 controlado (obtenido: ${resList.map((r) => r.status).join(',')})`
  );
});
