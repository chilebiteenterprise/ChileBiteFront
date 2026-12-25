import { createClient } from '@supabase/supabase-js';
import { CHILEBITE_PLANS, verifySubscriptionRecord } from '@/lib/webpayService';
import {
  COPILOT_MESSAGES,
  cleanIngredientQuery,
  extractIngredientWords,
  extractMissingIngredientNamesFromNotice,
  findBestIngredientMatch,
  formatMissingIngredientsMessage,
  isMissingIngredientNotice,
  normalizeCopilotPayload,
  parseGeminiJson,
} from '@/shared/utils/copilotHelpers';
import { callGeminiStructured, getServerEnv } from '@/shared/utils/geminiClient';

export const prerender = false;

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;
const catalogCache = new Map();
const inFlightQuotaByUser = new Map();
const userQuotaLockQueue = new Map();

async function withUserQuotaLock(userId, fn) {
  const prev = userQuotaLockQueue.get(userId) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  userQuotaLockQueue.set(userId, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (userQuotaLockQueue.get(userId) === next) {
      userQuotaLockQueue.delete(userId);
    }
  }
}

export function clearIngredientCatalogCache() {
  catalogCache.clear();
}

const COPILOT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    tipo: { type: 'STRING', enum: ['texto', 'opciones'] },
    mensaje: { type: 'STRING' },
    ingredientes_faltantes: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    opciones: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          nombre: { type: 'STRING' },
          descripcion: { type: 'STRING' },
          ingredientes: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                nombre: { type: 'STRING' },
                cantidad: { type: 'NUMBER' },
                unidad: { type: 'STRING' },
              },
              required: ['nombre', 'cantidad', 'unidad'],
            },
          },
          pasos: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
        },
        required: ['nombre', 'descripcion', 'ingredientes', 'pasos'],
      },
    },
  },
  required: ['tipo'],
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

async function getIngredientCatalog(supabaseServer, supabaseUrl) {
  const bypassCache = !supabaseUrl || supabaseUrl.includes('mock.supabase.co');
  const now = Date.now();

  if (!bypassCache) {
    const cached = catalogCache.get(supabaseUrl);
    if (cached && cached.expiresAt > now) {
      return { catalog: cached.data, error: null };
    }
  }

  const { data, error } = await supabaseServer
    .from('core_ingrediente')
    .select('id, nombre')
    .order('nombre')
    .limit(1000);

  if (error) {
    return { catalog: null, error };
  }

  const catalog = Array.isArray(data) ? data : [];
  if (!bypassCache && catalog.length > 0) {
    catalogCache.set(supabaseUrl, {
      data: catalog,
      expiresAt: now + CATALOG_CACHE_TTL_MS,
    });
  }

  return { catalog, error: null };
}

async function recordMissingIngredientRequests(supabaseServer, userId, names, userMessage) {
  const uniqueEntries = new Map();
  for (const rawName of names || []) {
    const display = String(rawName || '').trim();
    const normalized = cleanIngredientQuery(display);
    if (!normalized || normalized.length < 2) continue;
    if (!uniqueEntries.has(normalized)) {
      uniqueEntries.set(normalized, display);
    }
  }

  if (uniqueEntries.size === 0) return;

  for (const [normalized, display] of uniqueEntries.entries()) {
    try {
      const { data: existing, error: selectErr } = await supabaseServer
        .from('ingredient_requests')
        .select('id, total_solicitudes, estado')
        .eq('nombre_normalizado', normalized)
        .maybeSingle();

      if (selectErr) {
        if (selectErr.code === '42P01' || selectErr.code === 'PGRST205') return;
        console.warn('[Copilot] Error leyendo ingredient_requests:', selectErr.message);
        continue;
      }

      if (existing) {
        const { error: updateErr } = await supabaseServer
          .from('ingredient_requests')
          .update({
            total_solicitudes: (Number(existing.total_solicitudes) || 0) + 1,
            ultima_consulta: userMessage.slice(0, 240),
            last_requested_by: userId,
            estado: existing.estado === 'descartado' ? 'pendiente' : existing.estado,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existing.id);
        if (updateErr) {
          console.warn('[Copilot] Error actualizando ingredient_requests:', updateErr.message);
        }
      } else {
        const { error: insertErr } = await supabaseServer.from('ingredient_requests').insert({
          nombre_normalizado: normalized,
          nombre_ejemplo: display.slice(0, 100),
          total_solicitudes: 1,
          ultima_consulta: userMessage.slice(0, 240),
          last_requested_by: userId,
          estado: 'pendiente',
        });
        if (insertErr) {
          console.warn('[Copilot] Error insertando ingredient_requests:', insertErr.message);
        }
      }
    } catch {
      // Nunca fallar el flujo principal del chat por telemetría
    }
  }
}

export const GET = async ({ request }) => {
  try {
    const authHeader = request.headers.get('Authorization') || request.headers.get('X-Supabase-Auth');
    if (!authHeader) return jsonResponse({ usage: 0, max: 10, isPro: false }, 200);

    const token = authHeader.replace(/^Bearer\s+/i, '');
    const supabaseUrl = getServerEnv('PUBLIC_SUPABASE_URL');
    const supabaseKey = getServerEnv('PUBLIC_SUPABASE_ANON_KEY');
    if (!supabaseUrl || !supabaseKey) {
      return jsonResponse({ usage: 0, max: 10, isPro: false }, 200);
    }

    const supabaseServer = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data: { user }, error: authError } = await supabaseServer.auth.getUser(token);
    if (authError || !user) return jsonResponse({ usage: 0, max: 10, isPro: false }, 200);

    const aiSubRecord = user.user_metadata?.chilebite_subscriptions?.ai_pro;
    const isSubscribed = verifySubscriptionRecord(user.id, aiSubRecord);
    const maxRequests = isSubscribed ? CHILEBITE_PLANS.ai_pro.monthlyAiLimit : 10;

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const { data: usageLogs } = await supabaseServer
      .from('ai_usage_log')
      .select('id')
      .eq('user_id', user.id)
      .gte('created_at', startOfMonth.toISOString());

    return jsonResponse(
      {
        usage: usageLogs?.length || 0,
        max: maxRequests,
        isPro: isSubscribed,
        isSubscribed,
        period: 'mensual',
      },
      200
    );
  } catch (err) {
    console.error('[Copilot GET Error]:', err);
    return jsonResponse({ usage: 0, max: 10, isPro: false }, 200);
  }
};

export const POST = async ({ request }) => {
  try {
    const authHeader = request.headers.get('Authorization') || request.headers.get('X-Supabase-Auth');
    if (!authHeader) {
      return jsonResponse({ error: COPILOT_MESSAGES.AUTH_MISSING }, 401);
    }

    const token = authHeader.replace(/^Bearer\s+/i, '');
    const supabaseUrl = getServerEnv('PUBLIC_SUPABASE_URL');
    const supabaseKey = getServerEnv('PUBLIC_SUPABASE_ANON_KEY');
    if (!supabaseUrl || !supabaseKey) {
      console.error('[Copilot POST] Variables de Supabase faltantes en el servidor.');
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 500);
    }

    const supabaseServer = createClient(supabaseUrl, supabaseKey, {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });

    const { data: { user }, error: authError } = await supabaseServer.auth.getUser(token);
    if (authError || !user) {
      return jsonResponse({ error: COPILOT_MESSAGES.AUTH_INVALID }, 401);
    }

    const aiSubRecord = user.user_metadata?.chilebite_subscriptions?.ai_pro;
    const isPro = verifySubscriptionRecord(user.id, aiSubRecord);
    const MAX_REQUESTS = isPro ? CHILEBITE_PLANS.ai_pro.monthlyAiLimit : 10;

    let quotaReserved = false;
    let currentUsage = 0;

    // Verificar y reservar cuota mensual de forma atómica por usuario (evita TOCTOU)
    const quotaCheck = await withUserQuotaLock(user.id, async () => {
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const { data: usageLogs, error: usageError } = await supabaseServer
        .from('ai_usage_log')
        .select('id')
        .eq('user_id', user.id)
        .gte('created_at', startOfMonth.toISOString());

      if (usageError) {
        console.error('[Copilot POST] Error verificando ai_usage_log:', usageError);
        return { errorResponse: jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 500) };
      }

      const persistedUsage = usageLogs?.length || 0;
      const inFlight = inFlightQuotaByUser.get(user.id) || 0;

      if (persistedUsage + inFlight >= MAX_REQUESTS) {
        return {
          errorResponse: jsonResponse(
            {
              error: isPro
                ? `Has alcanzado tu límite mensual de ${MAX_REQUESTS} consultas de tu Suscripción Chef IA.`
                : 'Has alcanzado el límite gratuito de 10 consultas mensuales. Activa tu Suscripción Chef IA por $1.000/mes para contar con 150 consultas mensuales.',
              isPro,
            },
            429
          ),
        };
      }

      inFlightQuotaByUser.set(user.id, inFlight + 1);
      quotaReserved = true;
      return { persistedUsage };
    });

    if (quotaCheck.errorResponse) {
      return quotaCheck.errorResponse;
    }
    currentUsage = quotaCheck.persistedUsage;

    try {

    let body = null;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: COPILOT_MESSAGES.INVALID_INPUT }, 400);
    }

    const history = Array.isArray(body?.history) ? body.history : [];
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (!message) {
      return jsonResponse({ error: COPILOT_MESSAGES.INVALID_INPUT }, 400);
    }

    const { catalog, error: ingredientsError } = await getIngredientCatalog(supabaseServer, supabaseUrl);
    if (ingredientsError || !catalog) {
      console.error('[Copilot POST] Error cargando core_ingrediente:', ingredientsError);
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 503);
    }

    const messageWords = extractIngredientWords(message, { forChat: true });
    const matchedCatalog = [];
    const seenIds = new Set();

    if (messageWords.length > 0) {
      for (const word of messageWords) {
        for (const item of catalog) {
          if (seenIds.has(item.id)) continue;
          if (findBestIngredientMatch(word, [item])) {
            seenIds.add(item.id);
            matchedCatalog.push(item);
          }
        }
      }
    }

    const otherCatalog = catalog.filter((item) => !seenIds.has(item.id));
    const promptCatalog = [...matchedCatalog, ...otherCatalog].slice(0, 1000).map((i) => i.nombre);

    const systemPrompt = `Eres el "Chef IA" de ChileBite, un experto culinario y nutricionista chileno e internacional.
Debes responder SIEMPRE respetando el esquema JSON estructurado.

Si el usuario pregunta algo general o si falta algún ingrediente solicitado, responde:
{"tipo":"texto", "mensaje":"tu respuesta aquí en markdown", "ingredientes_faltantes": ["..."]}

Si el usuario pide qué cocinar o solicita una receta, sugiere SIEMPRE AL MENOS 2 o 3 recetas distintas en este formato (con descripciones breves de 1-2 frases):
{"tipo":"opciones", "opciones": [{"nombre":"...","descripcion":"...", "ingredientes":[{"nombre":"nombre exacto del ingrediente en db","cantidad":2,"unidad":"unidad"}, {"nombre":"otro ingrediente","cantidad":1.5,"unidad":"taza"}], "pasos":["Paso 1: ...", "Paso 2: ...", "Paso 3: ..."]}]}

REGLA ESTRICTA DE DISPONIBILIDAD DE INGREDIENTES:
- Para recetas ("tipo": "opciones"), utiliza ÚNICAMENTE ingredientes del catálogo oficial de ChileBite listado abajo, priorizando su nombre exacto.
- Si el usuario pide explícitamente una receta, preparación o datos nutricionales centrados en un ingrediente específico que NO existe en el catálogo oficial listado abajo, NO inventes recetas con ese ingrediente faltante. En su lugar, responde con "tipo": "texto", incluye ese nombre en "ingredientes_faltantes" y di amablemente:
  "Lo lamento, no tenemos [nombre del ingrediente] en nuestra base de datos por ahora, pero lo agregaremos en próximas actualizaciones. ¿Te gustaría probar con otro ingrediente disponible?"
- Si el usuario hace una consulta abierta (ej. "qué puedo almorzar hoy", "desayuno alto en proteína") sin pedir un ingrediente ausente, elige libremente ingredientes que sí estén en el catálogo.

REGLA ESTRICTA DE UNIDADES Y MEDIDAS (CONTABLES VS. INCONTABLES):
Las unidades válidas que puedes sugerir son: "g", "kg", "ml", "l", "unidad", "cda" y "taza".
- Para líquidos y bebibles (leche, agua, aceite, caldo, jugo, vinagre, salsas líquidas): usa "ml", "l", "cda" o "taza" (ej. 200 ml de leche, 1 cda de aceite, 1 taza de caldo). NUNCA uses "unidad" para líquidos.
- Para ingredientes contables en piezas enteras (huevos, manzanas, paltas, plátanos, cebollas, tomates, limones): usa "unidad" (ej. 2 unidad de huevo, 1 unidad de palta).
- Para sólidos y masas pesables (harina, carnes, legumbres, arroz, avena, azúcar, frutos secos): usa "g", "kg" o medidas caseras como "taza" o "cda" (ej. 150 g de pechuga de pollo, 80 g de arroz, 1 taza de avena).

REGLA ESTRICTA DE PASOS:
Cada receta de las opciones DEBE incluir un arreglo "pasos" con entre 3 a 6 instrucciones detalladas y secuenciales para la preparación de la receta.

REGLA ESTRICTA DE PORCIONES:
¡PROHIBIDO usar siempre 100 gramos! Debes asignar pesos y medidas lógicas y reales para 1 sola persona según el ingrediente. Ejemplo: Proteínas (150g-200g), Carbohidratos secos (60g-80g), Aceites/Salsas (10ml-20ml / 1 cda), Verduras (100g-250g o 1-2 unidades). Varía los números de forma realista.

Catálogo oficial completo de ingredientes disponibles en ChileBite (${promptCatalog.length}): ${promptCatalog.join(', ')}.`;

    const geminiKey = getServerEnv('GEMINI_API_KEY') || getServerEnv('PUBLIC_GEMINI_API_KEY');
    if (!geminiKey) {
      console.error('[Copilot POST] GEMINI_API_KEY no configurada en el servidor.');
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 500);
    }

    const sanitizedHistory = history
      .slice(-20)
      .map((m) => {
        if (!m || typeof m !== 'object') return null;
        const text = typeof m.content === 'string' ? m.content.trim() : JSON.stringify(m.content || '');
        if (!text) return null;
        return {
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text }],
        };
      })
      .filter(Boolean);

    const {
      res,
      geminiData,
      parsedPayload,
      safetyBlocked,
      lastError,
      timedOut,
    } = await callGeminiStructured({
      apiKey: geminiKey,
      systemPrompt,
      contents: [
        ...sanitizedHistory,
        { role: 'user', parts: [{ text: message }] },
      ],
      responseSchema: COPILOT_RESPONSE_SCHEMA,
      parsePayload: (rawText) => normalizeCopilotPayload(parseGeminiJson(rawText)),
      temperature: 0.5,
      maxOutputTokens: 4096,
      timeoutMs: 15000,
      logTag: '[Copilot Gemini]',
    });

    if (safetyBlocked) {
      return jsonResponse(
        {
          response: { tipo: 'texto', mensaje: COPILOT_MESSAGES.SAFETY_BLOCK, esError: true },
          usage: currentUsage,
          max: MAX_REQUESTS,
          isPro,
        },
        200
      );
    }

    if (timedOut && !parsedPayload) {
      return jsonResponse({ error: COPILOT_MESSAGES.TIMEOUT_ERROR }, 504);
    }

    if (lastError) {
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 502);
    }

    if (!res?.ok || !geminiData || geminiData.error) {
      const errMsg = geminiData?.error?.message || `HTTP ${res?.status || 500}`;
      console.error('[Gemini API Error]:', errMsg);

      if (
        res?.status === 429 ||
        res?.status === 503 ||
        /quota|demand|limit|overloaded/i.test(errMsg)
      ) {
        return jsonResponse({ error: COPILOT_MESSAGES.HIGH_DEMAND }, 429);
      }
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 502);
    }

    let parsedResponse = parsedPayload;
    if (!parsedResponse) {
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 502);
    }

    const missingToLog = [];

    // Validación posterior contra core_ingrediente cuando devuelve recetas
    if (parsedResponse.tipo === 'opciones' && catalog.length > 0) {
      let totalMatched = 0;
      const missingAcrossAll = [];

      for (const option of parsedResponse.opciones) {
        const optionMissing = [];
        for (const ing of option.ingredientes) {
          if (findBestIngredientMatch(ing.nombre, catalog)) {
            totalMatched += 1;
          } else {
            optionMissing.push(ing.nombre);
            missingAcrossAll.push(ing.nombre);
          }
        }
        if (optionMissing.length > 0) {
          option.ingredientes_no_disponibles = optionMissing;
        }
      }

      if (missingAcrossAll.length > 0) {
        missingToLog.push(...missingAcrossAll);
      }

      if (totalMatched === 0 && missingAcrossAll.length > 0) {
        parsedResponse = {
          tipo: 'texto',
          mensaje: formatMissingIngredientsMessage(missingAcrossAll),
          esError: true,
        };
      }
    }

    const isNoResultNotice =
      parsedResponse.tipo === 'texto' &&
      (Boolean(parsedResponse.esError) ||
        isMissingIngredientNotice(parsedResponse.mensaje) ||
        (Array.isArray(parsedResponse.ingredientes_faltantes) &&
          parsedResponse.ingredientes_faltantes.length > 0));

    if (parsedResponse.tipo === 'texto') {
      if (Array.isArray(parsedResponse.ingredientes_faltantes)) {
        missingToLog.push(...parsedResponse.ingredientes_faltantes);
      }
      if (isMissingIngredientNotice(parsedResponse.mensaje)) {
        missingToLog.push(...extractMissingIngredientNamesFromNotice(parsedResponse.mensaje));
      }
    }

    if (missingToLog.length > 0) {
      await recordMissingIngredientRequests(supabaseServer, user.id, missingToLog, message);
    }

    if (isNoResultNotice) {
      const { ingredientes_faltantes: _omit, ...cleanNotice } = parsedResponse;
      return jsonResponse(
        {
          response: { ...cleanNotice, esError: true },
          usage: currentUsage,
          max: MAX_REQUESTS,
          isPro,
        },
        200
      );
    }

    // Registrar uso en ai_usage_log solo si el usuario recibió un resultado válido
    try {
      await supabaseServer.from('ai_usage_log').insert({
        user_id: user.id,
        tokens_used: geminiData.usageMetadata?.totalTokenCount || 0,
      });
    } catch (logErr) {
      console.warn('[Copilot POST] No se pudo registrar uso de IA:', logErr?.message);
    }

    return jsonResponse(
      {
        response: parsedResponse,
        usage: currentUsage + 1,
        max: MAX_REQUESTS,
        isPro,
      },
      200
    );
    } finally {
      if (quotaReserved) {
        const remainingInFlight = (inFlightQuotaByUser.get(user.id) || 1) - 1;
        if (remainingInFlight > 0) {
          inFlightQuotaByUser.set(user.id, remainingInFlight);
        } else {
          inFlightQuotaByUser.delete(user.id);
        }
      }
    }
  } catch (err) {
    console.error('[Copilot API Error]:', err);
    return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 500);
  }
};
