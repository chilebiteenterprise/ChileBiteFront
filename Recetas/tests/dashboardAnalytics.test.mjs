import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(__dirname, '../src');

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
  evaluateKpiStatus,
  computeMonthlyGrowthPct,
  computeIngredientGrams,
  auditRecipesNutrition,
  auditIngredientsCatalog,
  buildMonthlyCatalogTimeline,
  buildKpiSummary,
} = await import('@/shared/utils/dashboardAnalytics');

const { POST: EventPOST, normalizeAnalyticsBatch, MAX_BATCH_EVENTS } = await import('@/pages/api/analytics/event');
const { POST: FeedbackPOST } = await import('@/pages/api/analytics/feedback');
const { GET: DashboardGET, getChileDateKey, getNextDateKey } = await import('@/pages/api/admin/dashboard');
const {
  trackAnalyticsEvent,
  flushAnalyticsQueue,
  getPendingAnalyticsQueue,
  ANALYTICS_BATCH_SIZE,
} = await import('@/lib/analyticsClient');

test('evaluateKpiStatus clasifica meta, precaucion, peligro y sin_datos segun rubrica KPI', () => {
  assert.equal(evaluateKpiStatus('kpi1', null), 'sin_datos');
  assert.equal(evaluateKpiStatus('kpi1', 60), 'meta');
  assert.equal(evaluateKpiStatus('kpi1', 48), 'precaucion');
  assert.equal(evaluateKpiStatus('kpi1', 39.9), 'peligro');

  assert.equal(evaluateKpiStatus('kpi2', 3.5), 'meta');
  assert.equal(evaluateKpiStatus('kpi2', 2.2), 'precaucion');
  assert.equal(evaluateKpiStatus('kpi2', 1.4), 'peligro');

  assert.equal(evaluateKpiStatus('kpi3', 82), 'meta');
  assert.equal(evaluateKpiStatus('kpi3', 70), 'precaucion');
  assert.equal(evaluateKpiStatus('kpi3', 64), 'peligro');

  assert.equal(evaluateKpiStatus('kpi4', 100), 'meta');
  assert.equal(evaluateKpiStatus('kpi4', 96.5), 'precaucion');
  assert.equal(evaluateKpiStatus('kpi4', 81.8), 'peligro');
});

test('computeMonthlyGrowthPct calcula variacion mensual y retorna null sin base previa', () => {
  assert.equal(computeMonthlyGrowthPct(23, 20), 15);
  assert.equal(computeMonthlyGrowthPct(15, 20), -25);
  assert.equal(computeMonthlyGrowthPct(10, 0), null);
});

test('auditRecipesNutrition detecta recetas conformes (<=1%) y recetas con desvio real', () => {
  const ingredients = [
    {
      id: 1,
      nombre: 'Arroz blanco',
      tipo_medida: 'peso',
      calorias_por_100g: 365,
      proteinas_por_100g: 7,
      carbohidratos_por_100g: 80,
      grasas_por_100g: 0.7,
      peso_por_unidad_gramos: null,
      peso_por_cucharada_gramos: 15,
      peso_por_taza_gramos: 185,
    },
    {
      id: 2,
      nombre: 'Leche',
      tipo_medida: 'volumen',
      calorias_por_100g: 61,
      proteinas_por_100g: 3.2,
      carbohidratos_por_100g: 4.8,
      grasas_por_100g: 3.3,
      peso_por_unidad_gramos: null,
      peso_por_cucharada_gramos: 15,
      peso_por_taza_gramos: 240,
    },
  ];

  const recipes = [
    {
      id: 10,
      nombre: 'Receta Exacta',
      total_calorias: 243.5,
      total_proteinas: 6.7,
      total_carbohidratos: 44.8,
      total_grasas: 3.7,
    },
    {
      id: 11,
      nombre: 'Receta Desviada',
      total_calorias: 400,
      total_proteinas: 6.7,
      total_carbohidratos: 44.8,
      total_grasas: 3.7,
    },
  ];

  const recipeIngredients = [
    { receta_id: 10, ingrediente_id: 1, cantidad: 50, unidad: 'g' },
    { receta_id: 10, ingrediente_id: 2, cantidad: 100, unidad: 'ml' },
    { receta_id: 11, ingrediente_id: 1, cantidad: 50, unidad: 'g' },
    { receta_id: 11, ingrediente_id: 2, cantidad: 100, unidad: 'ml' },
  ];

  assert.equal(computeIngredientGrams(1, 'taza', ingredients[0]), 185);
  assert.equal(computeIngredientGrams(2, 'cda', ingredients[0]), 30);

  const audit = auditRecipesNutrition(recipes, recipeIngredients, ingredients);
  assert.equal(audit.totalRecipes, 2);
  assert.equal(audit.compliantCount, 1);
  assert.equal(audit.compliancePct, 50);
  assert.equal(audit.deviatingRecipes.length, 1);
  assert.equal(audit.deviatingRecipes[0].id, 11);
  assert.ok(audit.deviatingRecipes[0].calDeviationPct > 35);

  const exactRow = audit.rows.find((r) => r.id === 10);
  assert.ok(exactRow);
  assert.equal(exactRow.storedProt, 6.7);
  assert.equal(exactRow.calcProt, 6.7);
  assert.equal(exactRow.protDeviationPct, 0);
  assert.equal(exactRow.storedCarb, 44.8);
  assert.equal(exactRow.calcCarb, 44.8);
  assert.equal(exactRow.storedFat, 3.7);
  assert.equal(exactRow.calcFat, 3.7);
  assert.equal(exactRow.ingredientsBreakdown.length, 2);
  assert.equal(exactRow.ingredientsBreakdown[0].nombre, 'Arroz blanco');
  assert.equal(exactRow.ingredientsBreakdown[0].grams, 50);
  assert.equal(exactRow.ingredientsBreakdown[0].kcal, 182.5);
});

test('auditIngredientsCatalog y buildMonthlyCatalogTimeline agrupan datos reales correctamente', () => {
  const catalogAudit = auditIngredientsCatalog([
    {
      id: 1,
      categoria: 'Vegetales',
      tipo_medida: 'unidad',
      calorias_por_100g: 20,
      proteinas_por_100g: 1,
      carbohidratos_por_100g: 4,
      grasas_por_100g: 0.2,
      peso_por_unidad_gramos: 120,
    },
    {
      id: 2,
      categoria: 'Vegetales',
      tipo_medida: 'unidad',
      calorias_por_100g: 30,
      proteinas_por_100g: 1,
      carbohidratos_por_100g: 5,
      grasas_por_100g: null,
      peso_por_unidad_gramos: null,
    },
  ]);

  assert.equal(catalogAudit.totalIngredients, 2);
  assert.equal(catalogAudit.completeMacrosCount, 1);
  assert.equal(catalogAudit.missingMacrosCount, 1);
  assert.equal(catalogAudit.completenessPct, 50);
  assert.equal(catalogAudit.unitWeightReadyCount, 1);
  assert.equal(catalogAudit.missingUnitCount, 1);

  const timeline = buildMonthlyCatalogTimeline(
    [{ fecha_creacion: '2026-06-15T10:00:00Z' }],
    [{ created_at: '2026-06-20T10:00:00Z' }, { created_at: '2026-07-01T10:00:00Z' }],
    [{ fecha_creacion: '2026-06-21T10:00:00Z' }]
  );
  assert.equal(timeline.length, 2);
  assert.deepEqual(timeline[0], { month: '2026-06', recipes: 1, likes: 1, comments: 1 });
  assert.deepEqual(timeline[1], { month: '2026-07', recipes: 0, likes: 1, comments: 0 });
});

test('buildKpiSummary no inventa valores cuando no hay telemetria ni encuestas', () => {
  const summary = buildKpiSummary({
    rpcData: null,
    nutritionAudit: {
      totalRecipes: 11,
      compliantCount: 9,
      traceableCount: 11,
      compliancePct: 81.8,
      traceabilityPct: 100,
      avgCalDeviationPct: 3.47,
    },
    likesCount: 14,
    commentsCount: 5,
  });

  assert.equal(summary.kpi1.value, null);
  assert.equal(summary.kpi1.status, 'sin_datos');
  assert.equal(summary.kpi2.value, null);
  assert.equal(summary.kpi2.status, 'sin_datos');
  assert.equal(summary.kpi3.value, null);
  assert.equal(summary.kpi3.status, 'sin_datos');
  assert.equal(summary.kpi4.value, 81.8);
  assert.equal(summary.kpi4.status, 'peligro');
});

test('Endpoints analytics y admin validan entradas y autorizacion', async () => {
  const badEventReq = new Request('http://localhost:4321/api/analytics/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: 'abc', eventType: 'invalid_event' }),
  });
  const badEventRes = await EventPOST({ request: badEventReq });
  assert.equal(badEventRes.status, 400);

  const badFeedbackReq = new Request('http://localhost:4321/api/analytics/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: 'abc', csatScore: 9 }),
  });
  const badFeedbackRes = await FeedbackPOST({ request: badFeedbackReq });
  assert.equal(badFeedbackRes.status, 400);

  const unauthDashReq = new Request('http://localhost:4321/api/admin/dashboard');
  const unauthDashRes = await DashboardGET({
    request: unauthDashReq,
    url: new URL('http://localhost:4321/api/admin/dashboard'),
  });
  assert.equal(unauthDashRes.status, 401);
});

test('normalizeAnalyticsBatch valida lotes, limites y preserva timestamps validos', () => {
  const validTime = new Date(Date.now() - 60000).toISOString();
  const res = normalizeAnalyticsBatch(
    {
      events: [
        { sessionId: 's1', eventType: 'session_start', pagePath: '/', occurredAt: validTime },
        { sessionId: 's1', eventType: 'recipe_view', recetaId: 18, pagePath: '/recipes/18' },
        { sessionId: 's1', eventType: 'evento_desconocido', pagePath: '/' },
      ],
    },
    'user-uuid-1'
  );
  assert.equal(res.error, null);
  assert.equal(res.rows.length, 2);
  assert.equal(res.rows[0].user_id, 'user-uuid-1');
  assert.equal(res.rows[0].created_at, validTime);
  assert.equal(res.rows[1].receta_id, 18);

  const oversized = Array.from({ length: MAX_BATCH_EVENTS + 1 }, (_, idx) => ({
    sessionId: `s-${idx}`,
    eventType: 'session_start',
  }));
  const tooBig = normalizeAnalyticsBatch({ events: oversized });
  assert.ok(tooBig.error);
});

test('analyticsClient acumula eventos en cola y envia un unico lote al alcanzar ANALYTICS_BATCH_SIZE o flush', async () => {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origFetch = globalThis.fetch;

  const store = new Map();
  const fetchCalls = [];

  globalThis.window = {
    location: { pathname: '/recipes' },
    sessionStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    setInterval: () => 999,
    addEventListener: () => {},
  };
  globalThis.document = {
    visibilityState: 'visible',
    addEventListener: () => {},
  };
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 201 });
  };

  try {
    // Encolar menos eventos que ANALYTICS_BATCH_SIZE no debe disparar red todavía
    for (let i = 1; i <= 3; i += 1) {
      await trackAnalyticsEvent({
        eventType: 'recipe_view',
        recetaId: i,
        dedupeKey: `test_recipe_${i}`,
      });
    }
    assert.equal(fetchCalls.length, 0);
    assert.equal(getPendingAnalyticsQueue().length, 3);

    // Completar hasta ANALYTICS_BATCH_SIZE debe disparar 1 único lote con todos los eventos
    for (let i = 4; i <= ANALYTICS_BATCH_SIZE; i += 1) {
      await trackAnalyticsEvent({
        eventType: 'recipe_view',
        recetaId: i,
        dedupeKey: `test_recipe_${i}`,
      });
    }
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, '/api/analytics/event');
    assert.equal(fetchCalls[0].body.events.length, ANALYTICS_BATCH_SIZE);
    assert.equal(getPendingAnalyticsQueue().length, 0);

    // Un evento adicional queda en cola hasta invocar flushAnalyticsQueue
    await trackAnalyticsEvent({ eventType: 'calculator_interaction', dedupeKey: 'test_calc_once' });
    assert.equal(getPendingAnalyticsQueue().length, 1);
    await flushAnalyticsQueue();
    assert.equal(fetchCalls.length, 2);
    assert.equal(fetchCalls[1].body.events.length, 1);
    assert.equal(getPendingAnalyticsQueue().length, 0);
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDocument;
    globalThis.fetch = origFetch;
  }
});

test('getChileDateKey y getNextDateKey calculan cortes diarios consistentes', () => {
  const key = getChileDateKey(new Date('2026-12-03T23:30:00Z'));
  assert.match(key, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(getNextDateKey('2026-12-31'), '2027-01-01');
  assert.equal(getNextDateKey('2026-02-28'), '2026-03-01');
});
