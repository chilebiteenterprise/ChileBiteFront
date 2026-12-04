import { createClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/shared/utils/geminiClient';
import {
  auditIngredientsCatalog,
  auditRecipesNutrition,
  buildKpiSummary,
  buildMonthlyCatalogTimeline,
} from '@/shared/utils/dashboardAnalytics';

export const prerender = false;

export const DASHBOARD_BATCH_MODE = 'daily';
const snapshotCache = new Map();

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

export function getChileDateKey(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getNextDateKey(dateKey) {
  const parts = String(dateKey || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const utc = Date.UTC(parts[0], parts[1] - 1, parts[2] + 1);
  return new Date(utc).toISOString().slice(0, 10);
}

export function clearDashboardBatchCache() {
  snapshotCache.clear();
}

async function fetchRecentFeedbackWithRecipe(supabaseServer) {
  const res = await supabaseServer
    .from('user_feedback')
    .select('id, context, csat_score, sus_score, comment, receta_id, recipe_name, created_at')
    .order('created_at', { ascending: false })
    .limit(8);

  if (!res.error) return res.data || null;

  const msg = String(res.error?.message || '');
  if (res.error?.code === '42703' || res.error?.code === 'PGRST204' || msg.includes('receta_id')) {
    const legacy = await supabaseServer
      .from('user_feedback')
      .select('id, context, csat_score, sus_score, comment, created_at')
      .order('created_at', { ascending: false })
      .limit(8);
    return !legacy.error ? legacy.data || null : null;
  }

  return null;
}

async function fetchRpcWithBatchFallback(supabaseServer, windowDays, forceRefresh) {
  const twoArg = await supabaseServer.rpc('get_admin_dashboard_analytics', {
    days_back: windowDays,
    force_refresh: forceRefresh,
  });

  if (!twoArg.error) {
    return twoArg;
  }

  // Compatibilidad si en Supabase ya existe la firma de 1 argumento sin force_refresh
  const msg = String(twoArg.error?.message || '');
  if (twoArg.error?.code === 'PGRST202' || msg.includes('force_refresh')) {
    return await supabaseServer.rpc('get_admin_dashboard_analytics', {
      days_back: windowDays,
    });
  }

  return twoArg;
}

export const GET = async ({ request, url }) => {
  try {
    const authHeader = request.headers.get('Authorization') || request.headers.get('X-Supabase-Auth');
    if (!authHeader) {
      return jsonResponse({ error: 'Debes iniciar sesión como administrador.' }, 401);
    }

    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const supabaseUrl = getServerEnv('PUBLIC_SUPABASE_URL');
    const supabaseKey = getServerEnv('PUBLIC_SUPABASE_ANON_KEY');

    if (!supabaseUrl || !supabaseKey) {
      return jsonResponse({ error: 'Configuración de Supabase no disponible.' }, 500);
    }

    const supabaseServer = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data: { user }, error: authError } = await supabaseServer.auth.getUser(token);
    if (authError || !user) {
      return jsonResponse({ error: 'Sesión inválida o expirada.' }, 401);
    }

    const { data: profile } = await supabaseServer
      .from('profiles')
      .select('role, rol')
      .eq('id', user.id)
      .maybeSingle();

    const isAdmin = profile?.role === 'admin' || profile?.rol === 'admin';
    if (!isAdmin) {
      return jsonResponse({ error: 'Permisos insuficientes: se requiere rol de administrador.' }, 403);
    }

    const rawDays = Number(url.searchParams.get('days') || 30);
    const windowDays = Number.isFinite(rawDays) ? Math.max(7, Math.min(365, Math.round(rawDays))) : 30;
    const forceRefresh = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
    const todayKey = getChileDateKey();

    // Retornar snapshot diario vigente si la migración ya está activa (salvo recálculo manual)
    const cachedEntry = snapshotCache.get(windowDays);
    if (
      !forceRefresh &&
      cachedEntry &&
      cachedEntry.snapshotDate === todayKey &&
      cachedEntry.payload?.migrationStatus?.installed
    ) {
      return jsonResponse(
        {
          ...cachedEntry.payload,
          batchStatus: {
            ...cachedEntry.payload.batchStatus,
            cached: true,
          },
        },
        200
      );
    }

    const sinceIso = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString();

    const [
      recipesRes,
      recipeIngRes,
      ingredientsRes,
      likesRes,
      commentsRes,
      countriesRes,
      dishTypesRes,
      lifestylesRes,
      profilesRes,
      requestsRes,
      rpcRes,
      recentFeedbackRows,
    ] = await Promise.all([
      supabaseServer
        .from('core_receta')
        .select('id, nombre, fecha_creacion, contador_likes, total_calorias, total_proteinas, total_carbohidratos, total_grasas, pais_id, tipo_plato_id, numero_porcion, dificultad'),
      supabaseServer
        .from('core_recetaingrediente')
        .select('id, receta_id, ingrediente_id, cantidad, unidad'),
      supabaseServer
        .from('core_ingrediente')
        .select('id, nombre, categoria, tipo_medida, calorias_por_100g, proteinas_por_100g, carbohidratos_por_100g, grasas_por_100g, fibra_por_100g, peso_por_unidad_gramos, peso_por_taza_gramos, peso_por_cucharada_gramos')
        .limit(2000),
      supabaseServer
        .from('core_recetalike')
        .select('id, receta_id, created_at'),
      supabaseServer
        .from('core_comentarioreceta')
        .select('id, receta_id, fecha_creacion, estado, contador_likes'),
      supabaseServer.from('core_pais').select('id, nombre'),
      supabaseServer.from('core_tipoplato').select('id, nombre'),
      supabaseServer.from('core_estilovida').select('id, nombre'),
      supabaseServer.from('profiles').select('id, role, rol, updated_at'),
      supabaseServer
        .from('ingredient_requests')
        .select('id, nombre_ejemplo, total_solicitudes, estado, ultima_consulta, updated_at')
        .order('total_solicitudes', { ascending: false })
        .limit(30),
      fetchRpcWithBatchFallback(supabaseServer, windowDays, forceRefresh),
      fetchRecentFeedbackWithRecipe(supabaseServer),
    ]);

    if (recipesRes.error) {
      throw new Error(`Error cargando core_receta: ${recipesRes.error.message}`);
    }

    const recipes = recipesRes.data || [];
    const recipeIngredients = recipeIngRes.data || [];
    const ingredients = ingredientsRes.data || [];
    const likes = likesRes.data || [];
    const comments = commentsRes.data || [];
    const countries = countriesRes.data || [];
    const dishTypes = dishTypesRes.data || [];
    const lifestyles = lifestylesRes.data || [];
    const profiles = profilesRes.data || [];

    const migrationInstalled = !rpcRes.error && !!rpcRes.data;
    const rpcData = migrationInstalled ? rpcRes.data : null;

    const requestsList = !requestsRes.error && Array.isArray(requestsRes.data) ? requestsRes.data : [];
    const ingredientDemandFallback = {
      pending: requestsList.filter((r) => r.estado === 'pendiente').length,
      added: requestsList.filter((r) => r.estado === 'agregado').length,
      discarded: requestsList.filter((r) => r.estado === 'descartado').length,
      topPending: requestsList.filter((r) => r.estado === 'pendiente').slice(0, 6),
    };

    const nutritionAudit = auditRecipesNutrition(recipes, recipeIngredients, ingredients);
    const ingredientAudit = auditIngredientsCatalog(ingredients);
    const catalogTimeline = buildMonthlyCatalogTimeline(recipes, likes, comments);

    const likesByRecipe = new Map();
    for (const l of likes) {
      likesByRecipe.set(l.receta_id, (likesByRecipe.get(l.receta_id) || 0) + 1);
    }
    const commentsByRecipe = new Map();
    for (const c of comments) {
      commentsByRecipe.set(c.receta_id, (commentsByRecipe.get(c.receta_id) || 0) + 1);
    }
    const viewsByRecipe = new Map();
    for (const tv of rpcData?.telemetry?.topViewedRecipes || []) {
      viewsByRecipe.set(tv.receta_id, Number(tv.views) || 0);
    }

    const countryNameMap = new Map(countries.map((c) => [c.id, c.nombre]));
    const dishNameMap = new Map(dishTypes.map((t) => [t.id, t.nombre]));

    const rankedRecipes = recipes
      .map((r) => {
        const realLikes = Math.max(likesByRecipe.get(r.id) || 0, Number(r.contador_likes) || 0);
        const realComments = commentsByRecipe.get(r.id) || 0;
        const realViews = viewsByRecipe.get(r.id) || 0;
        return {
          id: r.id,
          nombre: r.nombre,
          pais: countryNameMap.get(r.pais_id) || 'Sin país',
          tipoPlato: dishNameMap.get(r.tipo_plato_id) || 'General',
          likes: realLikes,
          comments: realComments,
          views: realViews,
          score: realViews * 2 + realLikes * 3 + realComments * 4,
        };
      })
      .sort((a, b) => b.score - a.score);

    const topRecipes = rankedRecipes.slice(0, 6);

    const dishCounts = new Map();
    const countryCounts = new Map();
    for (const r of recipes) {
      const dish = dishNameMap.get(r.tipo_plato_id) || 'Otros';
      const country = countryNameMap.get(r.pais_id) || 'Sin asignar';
      dishCounts.set(dish, (dishCounts.get(dish) || 0) + 1);
      countryCounts.set(country, (countryCounts.get(country) || 0) + 1);
    }

    const kpis = buildKpiSummary({
      rpcData,
      nutritionAudit,
      likesCount: likes.length,
      commentsCount: comments.length,
    });

    const likesInWindow = likes.filter((l) => l.created_at && l.created_at >= sinceIso).length;
    const commentsInWindow = comments.filter((c) => c.fecha_creacion && c.fecha_creacion >= sinceIso).length;

    const recipeNameMap = new Map(recipes.map((r) => [Number(r.id), r.nombre]));
    const baseFeedback = rpcData?.feedback || {
      totalResponses: 0,
      favorableCount: 0,
      avgCsat: null,
      avgSus: null,
      byContext: [],
      distribution: [1, 2, 3, 4, 5].map((score) => ({ score, total: 0 })),
      recent: [],
    };
    const rawRecentFeedback =
      Array.isArray(recentFeedbackRows) && recentFeedbackRows.length > 0
        ? recentFeedbackRows
        : baseFeedback.recent || [];
    const enrichedRecentFeedback = rawRecentFeedback.map((fb) => {
      const numericRecipeId = fb?.receta_id ? Number(fb.receta_id) : null;
      return {
        ...fb,
        receta_id: numericRecipeId,
        recipe_name:
          (numericRecipeId ? recipeNameMap.get(numericRecipeId) : null) ||
          fb?.recipe_name ||
          null,
      };
    });

    const computedAt = rpcData?.batchInfo?.computedAt || new Date().toISOString();
    const snapshotDate = rpcData?.batchInfo?.snapshotDate || todayKey;
    const nextBatchDate = rpcData?.batchInfo?.nextBatchDate || getNextDateKey(snapshotDate);
    const responsePayload = {
      generatedAt: computedAt,
      windowDays,
      batchStatus: {
        mode: 'daily',
        snapshotDate,
        nextBatchDate,
        cached: Boolean(rpcData?.batchInfo?.cached),
        computedAt,
      },
      migrationStatus: {
        installed: migrationInstalled,
        rpcError: rpcRes.error ? rpcRes.error.message : null,
      },
      kpis,
      overview: {
        totalRecipes: recipes.length,
        totalIngredients: ingredients.length,
        totalCountries: countries.length,
        totalDishTypes: dishTypes.length,
        totalLifestyles: lifestyles.length,
        totalProfiles: profiles.length,
        adminProfiles: profiles.filter((p) => p.role === 'admin' || p.rol === 'admin').length,
        totalLikes: likes.length,
        totalComments: comments.length,
        likesInWindow,
        commentsInWindow,
      },
      timelines: {
        catalogMonthly: catalogTimeline,
        telemetryDaily: rpcData?.telemetry?.dailySeries || [],
        aiDaily: rpcData?.ai?.dailySeries || [],
        savedMonthly: rpcData?.collections?.monthlySeries || [],
      },
      nutritionAudit,
      ingredientAudit,
      topRecipes,
      allRecipesRanking: rankedRecipes,
      taxonomiesBreakdown: {
        byDishType: [...dishCounts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
        byCountry: [...countryCounts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      },
      feedback: {
        ...baseFeedback,
        recent: enrichedRecentFeedback,
      },
      ingredientDemand: rpcData?.ingredientDemand || ingredientDemandFallback,
      subscriptions: rpcData?.subscriptions || {
        activeAiPro: 0,
        activeLocaleMarketplace: 0,
      },
    };

    if (migrationInstalled) {
      snapshotCache.set(windowDays, {
        snapshotDate,
        payload: responsePayload,
      });
    } else {
      snapshotCache.delete(windowDays);
    }

    return jsonResponse(responsePayload, 200);
  } catch (err) {
    console.error('[Admin Dashboard API Error]:', err);
    return jsonResponse({ error: 'No se pudieron cargar las analíticas del Dashboard.' }, 500);
  }
};
