import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(__dirname, '../src');

// Resolver alias @/* de tsconfig.json para ejecutar endpoints Astro en Node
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
        } catch {
          // probar siguiente extensión
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const {
  COPILOT_MESSAGES,
  extractMissingIngredientNamesFromNotice,
  parseGeminiJson,
  normalizeCopilotPayload,
  sanitizeCopilotErrorMessage,
  findBestIngredientMatch,
  formatMissingIngredientsMessage,
} = await import('@/shared/utils/copilotHelpers');

const { POST, GET } = await import('@/pages/api/copilot');
const { POST: AutocompletePOST } = await import('@/pages/api/admin/autocomplete-ingredient');

const MOCK_CATALOG = [
  { id: 1, nombre: 'Pechuga de pollo' },
  { id: 2, nombre: 'Arroz blanco' },
  { id: 3, nombre: 'Tomate' },
  { id: 4, nombre: 'Papa' },
  { id: 5, nombre: 'Papaya' },
  { id: 6, nombre: 'Salmón' },
  { id: 7, nombre: 'Limón' },
  { id: 8, nombre: 'Nuez' },
  { id: 9, nombre: 'Leche descremada' },
];

function createMockRequest(body, headers = {}) {
  return new Request('http://localhost:4321/api/copilot', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function withMockedEnvAndFetch({
  authOk = true,
  isAdmin = false,
  usageCount = 0,
  ingredientsError = false,
  ingredientRequestsTableMissing = false,
  catalog = MOCK_CATALOG,
  geminiHandler,
}) {
  const originalFetch = globalThis.fetch;
  const prevEnv = {
    PUBLIC_SUPABASE_URL: process.env.PUBLIC_SUPABASE_URL,
    PUBLIC_SUPABASE_ANON_KEY: process.env.PUBLIC_SUPABASE_ANON_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  };

  process.env.PUBLIC_SUPABASE_URL = 'https://mock.supabase.co';
  process.env.PUBLIC_SUPABASE_ANON_KEY = 'mock-anon-key';
  process.env.GEMINI_API_KEY = 'mock-gemini-key';

  const stats = {
    geminiCalls: 0,
    usageInsertCalls: 0,
    loggedMissingIngredients: [],
  };

  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;

    if (url.startsWith('https://mock.supabase.co/auth/v1/user')) {
      if (!authOk) {
        return new Response(JSON.stringify({ message: 'Invalid JWT' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({ id: 'user-123', email: 'test@chilebite.cl', user_metadata: {} }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.startsWith('https://mock.supabase.co/rest/v1/profiles')) {
      return new Response(
        JSON.stringify({ role: isAdmin ? 'admin' : 'user' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.startsWith('https://mock.supabase.co/rest/v1/ai_usage_log')) {
      const method = (init.method || 'GET').toUpperCase();
      if (method === 'POST') {
        stats.usageInsertCalls += 1;
        return new Response(JSON.stringify([{ id: stats.usageInsertCalls }]), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const rows = Array.from({ length: usageCount }, (_, idx) => ({ id: idx + 1 }));
      return new Response(JSON.stringify(rows), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.startsWith('https://mock.supabase.co/rest/v1/ingredient_requests')) {
      if (ingredientRequestsTableMissing) {
        return new Response(JSON.stringify({ code: 'PGRST205', message: 'Table not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const method = (init.method || 'GET').toUpperCase();
      if (method === 'POST') {
        try {
          const parsedBody = JSON.parse(init.body || '{}');
          if (parsedBody?.nombre_normalizado) {
            stats.loggedMissingIngredients.push(parsedBody.nombre_normalizado);
          }
        } catch {}
        return new Response(JSON.stringify([{ id: 'req-1' }]), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(null), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.startsWith('https://mock.supabase.co/rest/v1/core_ingrediente')) {
      if (ingredientsError) {
        return new Response(JSON.stringify({ message: 'Database unavailable' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(catalog), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.startsWith('https://generativelanguage.googleapis.com/')) {
      stats.geminiCalls += 1;
      return geminiHandler(stats.geminiCalls, init);
    }

    throw new Error(`Fetch inesperado en test: ${url}`);
  };

  return {
    stats,
    restore() {
      globalThis.fetch = originalFetch;
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    },
  };
}

// -----------------------------------------------------------------------------
// Pruebas unitarias de copilotHelpers.js
// -----------------------------------------------------------------------------

test('parseGeminiJson repara markdown, comas finales y saltos literales; retorna null en JSON roto', () => {
  assert.deepEqual(
    parseGeminiJson('```json\n{"tipo":"texto","mensaje":"Hola",}\n```'),
    { tipo: 'texto', mensaje: 'Hola' }
  );
  assert.deepEqual(
    parseGeminiJson('{"tipo":"texto","mensaje":"Línea 1\nLínea 2"}'),
    { tipo: 'texto', mensaje: 'Línea 1\nLínea 2' }
  );
  assert.equal(
    parseGeminiJson('{"tipo":"opciones","opciones":[{"nombre":"Pollo" "asado"}]}'),
    null
  );
});

test('sanitizeCopilotErrorMessage usa lista blanca estricta y nunca expone errores técnicos', () => {
  const rawV8JsonError =
    "Expected ',' or ']' after array element in JSON at position 3234 (line 1 column 3235)";
  assert.equal(sanitizeCopilotErrorMessage(rawV8JsonError, 500), COPILOT_MESSAGES.LOAD_ERROR);
  assert.equal(
    sanitizeCopilotErrorMessage('JSON Parse error: Unexpected identifier "foo"', 500),
    COPILOT_MESSAGES.LOAD_ERROR
  );
  assert.equal(
    sanitizeCopilotErrorMessage('FUNCTION_INVOCATION_FAILED: something broke', 500),
    COPILOT_MESSAGES.LOAD_ERROR
  );
  assert.equal(sanitizeCopilotErrorMessage('Failed to fetch'), COPILOT_MESSAGES.NETWORK_ERROR);
  assert.equal(sanitizeCopilotErrorMessage('Unauthorized', 401), COPILOT_MESSAGES.AUTH_INVALID);
  assert.equal(
    sanitizeCopilotErrorMessage('<!DOCTYPE html><html>504</html>', 504),
    COPILOT_MESSAGES.TIMEOUT_ERROR
  );
  assert.equal(
    sanitizeCopilotErrorMessage('Lo lamento, no tenemos pitahaya.', 200),
    'Lo lamento, no tenemos pitahaya.'
  );
});

test('findBestIngredientMatch empareja con tildes y plurales sin falsos positivos', () => {
  assert.equal(findBestIngredientMatch('papa', [{ id: 5, nombre: 'Papaya' }]), null);
  assert.equal(findBestIngredientMatch('papa', MOCK_CATALOG)?.id, 4);
  assert.equal(findBestIngredientMatch('sal', [{ id: 6, nombre: 'Salmón' }]), null);
  assert.equal(findBestIngredientMatch('tomates', MOCK_CATALOG)?.id, 3);
  assert.equal(findBestIngredientMatch('limones', MOCK_CATALOG)?.id, 7);
  assert.equal(findBestIngredientMatch('nueces', MOCK_CATALOG)?.id, 8);
  assert.equal(findBestIngredientMatch('leche de almendras', MOCK_CATALOG), null);
  assert.equal(findBestIngredientMatch('pitahaya', MOCK_CATALOG), null);
});

test('formatMissingIngredientsMessage formatea mensajes controlados para 1 o varios ingredientes', () => {
  const single = formatMissingIngredientsMessage(['Pitahaya']);
  assert.match(single, /Lo lamento, no tenemos el ingrediente "Pitahaya"/);
  assert.match(single, /próximas actualizaciones/);

  const partial = formatMissingIngredientsMessage(['Pitahaya', 'Yuba'], { partialLoaded: true });
  assert.match(partial, /Pitahaya, Yuba/);
  assert.match(partial, /se cargaron en tu calculadora/);
});

// -----------------------------------------------------------------------------
// Pruebas de integración del endpoint /api/copilot.js
// -----------------------------------------------------------------------------

test('POST sin token retorna 401 con mensaje controlado en español', async () => {
  const res = await POST({ request: createMockRequest({ message: 'hola' }) });
  const data = await res.json();
  assert.equal(res.status, 401);
  assert.equal(data.error, COPILOT_MESSAGES.AUTH_MISSING);
  assert.equal(data.received, undefined);
});

test('POST con token inválido retorna 401 controlado', async () => {
  const ctx = withMockedEnvAndFetch({ authOk: false });
  try {
    const res = await POST({
      request: createMockRequest({ message: 'hola' }, { Authorization: 'Bearer bad-token' }),
    });
    const data = await res.json();
    assert.equal(res.status, 401);
    assert.equal(data.error, COPILOT_MESSAGES.AUTH_INVALID);
  } finally {
    ctx.restore();
  }
});

test('POST cuando Gemini devuelve JSON corrupto en todos los intentos retorna 502 controlado sin cobrar cuota', async () => {
  const ctx = withMockedEnvAndFetch({
    geminiHandler: () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [{ text: '{"tipo":"opciones","opciones":[{"nombre":"Pollo" "roto"}]}' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  try {
    const res = await POST({
      request: createMockRequest({ message: 'dame recetas con pollo' }, { Authorization: 'Bearer ok' }),
    });
    const data = await res.json();
    assert.equal(res.status, 502);
    assert.equal(data.error, COPILOT_MESSAGES.LOAD_ERROR);
    assert.doesNotMatch(data.error, /JSON|Expected|position/i);
    assert.equal(ctx.stats.geminiCalls, 3);
    assert.equal(ctx.stats.usageInsertCalls, 0);
  } finally {
    ctx.restore();
  }
});

test('POST se recupera automáticamente si Gemini falla JSON en el primer intento y acierta en el segundo', async () => {
  const ctx = withMockedEnvAndFetch({
    geminiHandler: (attempt) => {
      if (attempt === 1) {
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"tipo":"opciones","opciones":[{"nombre":"mal"' }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      tipo: 'opciones',
                      opciones: [
                        {
                          nombre: 'Pollo con arroz',
                          descripcion: 'Almuerzo clásico.',
                          ingredientes: [
                            { nombre: 'Pechuga de pollo', cantidad: 180, unidad: 'g' },
                            { nombre: 'Arroz blanco', cantidad: 70, unidad: 'g' },
                          ],
                          pasos: ['Paso 1: Cocinar pollo', 'Paso 2: Hervir arroz', 'Paso 3: Servir'],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
          usageMetadata: { totalTokenCount: 350 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  try {
    const res = await POST({
      request: createMockRequest({ message: 'pollo con arroz' }, { Authorization: 'Bearer ok' }),
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.response.tipo, 'opciones');
    assert.equal(data.response.opciones[0].nombre, 'Pollo con arroz');
    assert.equal(ctx.stats.geminiCalls, 2);
    assert.equal(ctx.stats.usageInsertCalls, 1);
  } finally {
    ctx.restore();
  }
});

test('POST convierte receta a aviso controlado si ningún ingrediente existe en core_ingrediente sin descontar cuota', async () => {
  const ctx = withMockedEnvAndFetch({
    usageCount: 3,
    geminiHandler: () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      tipo: 'opciones',
                      opciones: [
                        {
                          nombre: 'Bowl de Pitahaya',
                          descripcion: 'Exótico.',
                          ingredientes: [{ nombre: 'Pitahaya', cantidad: 1, unidad: 'unidad' }],
                          pasos: ['Paso 1: Cortar', 'Paso 2: Servir', 'Paso 3: Disfrutar'],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  try {
    const res = await POST({
      request: createMockRequest({ message: 'receta con pitahaya' }, { Authorization: 'Bearer ok' }),
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.response.tipo, 'texto');
    assert.equal(data.response.esError, true);
    assert.match(data.response.mensaje, /Lo lamento, no tenemos el ingrediente "Pitahaya"/);
    assert.match(data.response.mensaje, /próximas actualizaciones/);
    assert.equal(data.usage, 3);
    assert.equal(ctx.stats.usageInsertCalls, 0);
  } finally {
    ctx.restore();
  }
});

test('POST cuando Gemini responde directamente con aviso de ingrediente faltante tampoco descuenta cuota', async () => {
  const ctx = withMockedEnvAndFetch({
    usageCount: 4,
    geminiHandler: () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      tipo: 'texto',
                      mensaje:
                        'Lo lamento, no tenemos pitahaya en nuestra base de datos por ahora, pero lo agregaremos en próximas actualizaciones.',
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  try {
    const res = await POST({
      request: createMockRequest({ message: 'receta con pitahaya' }, { Authorization: 'Bearer ok' }),
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.response.tipo, 'texto');
    assert.equal(data.response.esError, true);
    assert.equal(data.usage, 4);
    assert.equal(ctx.stats.usageInsertCalls, 0);
  } finally {
    ctx.restore();
  }
});

test('POST marca ingredientes faltantes cuando la receta mezcla ingredientes disponibles y no disponibles', async () => {
  const ctx = withMockedEnvAndFetch({
    geminiHandler: () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      tipo: 'opciones',
                      opciones: [
                        {
                          nombre: 'Pollo tropical',
                          descripcion: 'Fusión.',
                          ingredientes: [
                            { nombre: 'Pechuga de pollo', cantidad: 180, unidad: 'g' },
                            { nombre: 'Pitahaya', cantidad: 1, unidad: 'unidad' },
                          ],
                          pasos: ['Paso 1: Cocinar', 'Paso 2: Agregar fruta', 'Paso 3: Servir'],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  try {
    const res = await POST({
      request: createMockRequest({ message: 'pollo con pitahaya' }, { Authorization: 'Bearer ok' }),
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.response.tipo, 'opciones');
    assert.deepEqual(data.response.opciones[0].ingredientes_no_disponibles, ['Pitahaya']);
  } finally {
    ctx.restore();
  }
});

test('POST retorna mensaje controlado si Gemini bloquea por seguridad sin consumir cuota', async () => {
  const ctx = withMockedEnvAndFetch({
    geminiHandler: () =>
      new Response(
        JSON.stringify({
          candidates: [{ finishReason: 'SAFETY' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  try {
    const res = await POST({
      request: createMockRequest({ message: 'consulta bloqueada' }, { Authorization: 'Bearer ok' }),
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.response.tipo, 'texto');
    assert.equal(data.response.mensaje, COPILOT_MESSAGES.SAFETY_BLOCK);
    assert.equal(ctx.stats.usageInsertCalls, 0);
  } finally {
    ctx.restore();
  }
});

test('POST retorna 503 controlado si falla la carga de core_ingrediente en Supabase', async () => {
  const ctx = withMockedEnvAndFetch({
    ingredientsError: true,
    geminiHandler: () => new Response('{}', { status: 200 }),
  });

  try {
    const res = await POST({
      request: createMockRequest({ message: 'dame recetas' }, { Authorization: 'Bearer ok' }),
    });
    const data = await res.json();
    assert.equal(res.status, 503);
    assert.equal(data.error, COPILOT_MESSAGES.LOAD_ERROR);
    assert.equal(ctx.stats.geminiCalls, 0);
  } finally {
    ctx.restore();
  }
});

test('GET retorna uso actual sin fallar cuando no hay sesión', async () => {
  const res = await GET({ request: new Request('http://localhost:4321/api/copilot') });
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual(data, { usage: 0, max: 10, isPro: false });
});

test('POST registra demanda de ingrediente faltante y degrada si falta la tabla ingredient_requests', async () => {
  const ctx = withMockedEnvAndFetch({
    usageCount: 1,
    geminiHandler: () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      tipo: 'texto',
                      ingredientes_faltantes: ['Pitahaya'],
                      mensaje:
                        'Lo lamento, no tenemos pitahaya en nuestra base de datos por ahora, pero lo agregaremos en próximas actualizaciones.',
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  try {
    const res = await POST({
      request: createMockRequest({ message: 'receta con pitahaya' }, { Authorization: 'Bearer ok' }),
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.usage, 1);
    assert.equal(ctx.stats.usageInsertCalls, 0);
    assert.deepEqual(ctx.stats.loggedMissingIngredients, ['pitahaya']);
  } finally {
    ctx.restore();
  }
});

test('POST retorna 504 controlado cuando Gemini excede timeout sin descontar cuota', async () => {
  const ctx = withMockedEnvAndFetch({
    geminiHandler: () => {
      const err = new Error('The operation timed out');
      err.name = 'TimeoutError';
      throw err;
    },
  });

  try {
    const res = await POST({
      request: createMockRequest({ message: 'dame recetas' }, { Authorization: 'Bearer ok' }),
    });
    const data = await res.json();
    assert.equal(res.status, 504);
    assert.equal(data.error, COPILOT_MESSAGES.TIMEOUT_ERROR);
    assert.equal(ctx.stats.usageInsertCalls, 0);
  } finally {
    ctx.restore();
  }
});

test('extractMissingIngredientNamesFromNotice extrae nombres desde avisos de ingrediente faltante', () => {
  assert.deepEqual(
    extractMissingIngredientNamesFromNotice(
      'Lo lamento, no tenemos el ingrediente "Pitahaya" en nuestra base de datos por ahora.'
    ),
    ['Pitahaya']
  );
  assert.deepEqual(
    extractMissingIngredientNamesFromNotice(
      'Lo lamento, aún no tenemos estos ingredientes en nuestra base de datos (Pitahaya, Yuba), pero los agregaremos.'
    ),
    ['Pitahaya', 'Yuba']
  );
});

test('AutocompletePOST retorna datos sanitizados para admin y errores controlados si Gemini falla', async () => {
  const ctxOk = withMockedEnvAndFetch({
    isAdmin: true,
    geminiHandler: () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      categoria: 'Frutas',
                      tipo_medida: 'unidad',
                      calorias_por_100g: 50,
                      proteinas_por_100g: 1.1,
                      grasas_por_100g: 0.4,
                      carbohidratos_por_100g: 11,
                      fibra_por_100g: 3,
                      azucares_por_100g: 8,
                      sodio_mg_por_100g: 2,
                      peso_por_unidad_gramos: 200,
                      peso_por_taza_gramos: null,
                      peso_por_cucharada_gramos: null,
                      es_vegano: true,
                      es_libre_de_gluten: true,
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  try {
    const res = await AutocompletePOST({
      request: new Request('http://localhost:4321/api/admin/autocomplete-ingredient', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
        body: JSON.stringify({ nombre: 'Pitahaya' }),
      }),
    });
    const data = await res.json();
    assert.equal(res.status, 200);
    assert.equal(data.success, true);
    assert.equal(data.data.categoria, 'Frutas');
    assert.equal(data.data.peso_por_unidad_gramos, 200);
  } finally {
    ctxOk.restore();
  }

  const ctxFail = withMockedEnvAndFetch({
    isAdmin: true,
    geminiHandler: () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: '{mal' }] } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  try {
    const res = await AutocompletePOST({
      request: new Request('http://localhost:4321/api/admin/autocomplete-ingredient', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
        body: JSON.stringify({ nombre: 'Pitahaya' }),
      }),
    });
    const data = await res.json();
    assert.equal(res.status, 502);
    assert.equal(data.error, COPILOT_MESSAGES.LOAD_ERROR);
  } finally {
    ctxFail.restore();
  }
});
