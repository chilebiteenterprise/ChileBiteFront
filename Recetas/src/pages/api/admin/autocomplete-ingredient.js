import { createClient } from '@supabase/supabase-js';
import { COPILOT_MESSAGES, parseGeminiJson } from '@/shared/utils/copilotHelpers';
import { callGeminiStructured, getServerEnv } from '@/shared/utils/geminiClient';

export const prerender = false;

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

const INGREDIENT_CATEGORIES = [
  'Vegetales',
  'Frutas',
  'Carnes y Aves',
  'Pescados y Mariscos',
  'Lácteos y Huevos',
  'Legumbres',
  'Cereales y Granos',
  'Frutos Secos y Semillas',
  'Grasas y Aceites',
  'Especias y Hierbas',
  'Dulces y Azúcares',
  'Bebidas',
  'Otros',
];

const AUTOCOMPLETE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    categoria: { type: 'STRING', enum: INGREDIENT_CATEGORIES },
    tipo_medida: { type: 'STRING', enum: ['peso', 'volumen', 'unidad'] },
    calorias_por_100g: { type: 'NUMBER' },
    proteinas_por_100g: { type: 'NUMBER' },
    grasas_por_100g: { type: 'NUMBER' },
    carbohidratos_por_100g: { type: 'NUMBER' },
    fibra_por_100g: { type: 'NUMBER' },
    azucares_por_100g: { type: 'NUMBER' },
    sodio_mg_por_100g: { type: 'NUMBER' },
    peso_por_unidad_gramos: { type: 'NUMBER', nullable: true },
    peso_por_taza_gramos: { type: 'NUMBER', nullable: true },
    peso_por_cucharada_gramos: { type: 'NUMBER', nullable: true },
    es_vegano: { type: 'BOOLEAN' },
    es_libre_de_gluten: { type: 'BOOLEAN' },
  },
  required: [
    'categoria',
    'tipo_medida',
    'calorias_por_100g',
    'proteinas_por_100g',
    'grasas_por_100g',
    'carbohidratos_por_100g',
    'fibra_por_100g',
    'azucares_por_100g',
    'sodio_mg_por_100g',
    'es_vegano',
    'es_libre_de_gluten',
  ],
};

function normalizeCategory(rawCat) {
  if (!rawCat) return 'Otros';
  const clean = String(rawCat).trim();
  const lower = clean.toLowerCase();

  if (lower === 'vegetales' || lower.includes('vegetal') || lower.includes('verdur') || lower === 'hortalizas') return 'Vegetales';
  if (lower === 'frutas' || (lower.includes('frut') && !lower.includes('seco'))) return 'Frutas';
  if (lower.includes('carne') || lower.includes('ave') || lower.includes('pollo') || lower.includes('vacuno') || lower.includes('cerdo')) return 'Carnes y Aves';
  if (lower.includes('pescado') || lower.includes('marisco') || lower.includes('mar') || lower.includes('atun') || lower.includes('atún') || lower.includes('salm')) return 'Pescados y Mariscos';
  if (lower.includes('lacteo') || lower.includes('lácteo') || lower.includes('leche') || lower.includes('queso') || lower.includes('huevo') || lower.includes('yogur')) return 'Lácteos y Huevos';
  if (lower.includes('legumbre') || lower.includes('poroto') || lower.includes('lenteja') || lower.includes('garbanzo') || lower.includes('arveja')) return 'Legumbres';
  if (lower.includes('panader') || lower.includes('pan') || lower.includes('harina') || lower.includes('cereal') || lower.includes('grano') || lower.includes('pasta') || lower.includes('arroz') || lower.includes('avena')) return 'Cereales y Granos';
  if (lower.includes('seco') || lower.includes('semilla') || lower.includes('nuez') || lower.includes('almendra') || lower.includes('chia') || lower.includes('maní')) return 'Frutos Secos y Semillas';
  if (lower.includes('grasa') || lower.includes('aceite') || lower.includes('manteca') || lower.includes('oliva')) return 'Grasas y Aceites';
  if (lower.includes('especia') || lower.includes('hierba') || lower.includes('condimento') || lower.includes('sal') || lower.includes('pimienta') || lower.includes('oregano') || lower.includes('orégano')) return 'Especias y Hierbas';
  if (lower.includes('dulce') || lower.includes('azucar') || lower.includes('azúcar') || lower.includes('miel') || lower.includes('chocolate') || lower.includes('sirope')) return 'Dulces y Azúcares';
  if (lower.includes('bebida') || lower.includes('jugo') || lower.includes('infusion') || lower.includes('infusión') || lower.includes('cafe') || lower.includes('café') || lower.includes('vino')) return 'Bebidas';

  const match = INGREDIENT_CATEGORIES.find((c) => c.toLowerCase() === lower);
  return match || 'Otros';
}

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
      console.error('[Autocomplete API] Variables de Supabase incompletas.');
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 500);
    }

    const supabaseServer = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data: { user }, error: authError } = await supabaseServer.auth.getUser(token);
    if (authError || !user) {
      return jsonResponse({ error: COPILOT_MESSAGES.AUTH_INVALID }, 401);
    }

    // Verify admin role
    const { data: profile } = await supabaseServer
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const isAdmin = profile?.role === 'admin' || profile?.rol === 'admin';
    if (!isAdmin) {
      return jsonResponse(
        { error: 'Permisos insuficientes: se requiere rol de administrador.' },
        403
      );
    }

    const body = await request.json().catch(() => ({}));
    const nombre = (body.nombre || '').trim();

    if (!nombre || nombre.length < 2) {
      return jsonResponse(
        { error: 'Por favor, proporciona un nombre válido de ingrediente (mínimo 2 caracteres).' },
        400
      );
    }

    const geminiKey = getServerEnv('GEMINI_API_KEY') || getServerEnv('PUBLIC_GEMINI_API_KEY');
    if (!geminiKey) {
      console.error('[Autocomplete API] GEMINI_API_KEY no configurada.');
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 500);
    }

    const systemPrompt = `Eres un asistente experto en nutrición, bromatología y gastronomía chilena e internacional para la plataforma ChileBite.
Tu tarea es estimar y proporcionar información nutricional, categoría oficial, tipo de medida, pesos aproximados y sellos para un ingrediente dado.

DEBES responder SIEMPRE respetando el esquema JSON estricto:
1. "categoria": una de las 13 categorías oficiales (${INGREDIENT_CATEGORIES.join(', ')}).
2. "tipo_medida": "volumen" (líquidos/aceites/salsas fluidas), "unidad" (piezas contables enteras como huevo, palta, manzana, tomate, cebolla) o "peso" (sólidos a granel).
3. Valores nutricionales POR CADA 100g (o 100ml en líquidos): "calorias_por_100g", "proteinas_por_100g", "grasas_por_100g", "carbohidratos_por_100g", "fibra_por_100g", "azucares_por_100g", "sodio_mg_por_100g".
4. Equivalencias caseras en gramos/ml ("peso_por_unidad_gramos", "peso_por_taza_gramos", "peso_por_cucharada_gramos", usando null si no aplica).
5. Certificaciones: "es_vegano" y "es_libre_de_gluten" (booleanos).`;

    const {
      res,
      geminiData,
      parsedPayload: rawParsed,
      safetyBlocked,
      lastError,
      timedOut,
    } = await callGeminiStructured({
      apiKey: geminiKey,
      systemPrompt,
      contents: [{ role: 'user', parts: [{ text: `Ingrediente: ${nombre}` }] }],
      responseSchema: AUTOCOMPLETE_RESPONSE_SCHEMA,
      parsePayload: (rawText) => {
        const parsed = parseGeminiJson(rawText);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
      },
      temperature: 0.3,
      maxOutputTokens: 2048,
      timeoutMs: 15000,
      logTag: '[Autocomplete Gemini]',
    });

    if (safetyBlocked) {
      return jsonResponse({ error: COPILOT_MESSAGES.SAFETY_BLOCK }, 422);
    }

    if (timedOut && !rawParsed) {
      return jsonResponse({ error: COPILOT_MESSAGES.TIMEOUT_ERROR }, 504);
    }

    if (lastError) {
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 502);
    }

    if (!res?.ok || !geminiData || geminiData.error) {
      const errMsg = geminiData?.error?.message || `HTTP ${res?.status || 500}`;
      console.error('[Autocomplete Gemini Error]:', errMsg);
      if (
        res?.status === 429 ||
        res?.status === 503 ||
        /quota|demand|limit|overloaded/i.test(errMsg)
      ) {
        return jsonResponse({ error: COPILOT_MESSAGES.HIGH_DEMAND }, 429);
      }
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 502);
    }

    if (!rawParsed) {
      return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 502);
    }

    const sanitized = {
      categoria: normalizeCategory(rawParsed.categoria),
      tipo_medida: ['peso', 'volumen', 'unidad'].includes(rawParsed.tipo_medida)
        ? rawParsed.tipo_medida
        : 'peso',
      calorias_por_100g: Math.max(0, Number(rawParsed.calorias_por_100g) || 0),
      proteinas_por_100g: Math.max(0, Number(rawParsed.proteinas_por_100g) || 0),
      grasas_por_100g: Math.max(0, Number(rawParsed.grasas_por_100g) || 0),
      carbohidratos_por_100g: Math.max(0, Number(rawParsed.carbohidratos_por_100g) || 0),
      fibra_por_100g: Math.max(0, Number(rawParsed.fibra_por_100g) || 0),
      azucares_por_100g: Math.max(0, Number(rawParsed.azucares_por_100g) || 0),
      sodio_mg_por_100g: Math.max(0, Number(rawParsed.sodio_mg_por_100g) || 0),
      peso_por_unidad_gramos:
        rawParsed.peso_por_unidad_gramos !== null &&
        rawParsed.peso_por_unidad_gramos !== undefined &&
        rawParsed.peso_por_unidad_gramos !== ''
          ? Math.max(0, Number(rawParsed.peso_por_unidad_gramos) || 0)
          : null,
      peso_por_taza_gramos:
        rawParsed.peso_por_taza_gramos !== null &&
        rawParsed.peso_por_taza_gramos !== undefined &&
        rawParsed.peso_por_taza_gramos !== ''
          ? Math.max(0, Number(rawParsed.peso_por_taza_gramos) || 0)
          : null,
      peso_por_cucharada_gramos:
        rawParsed.peso_por_cucharada_gramos !== null &&
        rawParsed.peso_por_cucharada_gramos !== undefined &&
        rawParsed.peso_por_cucharada_gramos !== ''
          ? Math.max(0, Number(rawParsed.peso_por_cucharada_gramos) || 0)
          : null,
      es_vegano: Boolean(rawParsed.es_vegano),
      es_libre_de_gluten: Boolean(rawParsed.es_libre_de_gluten),
    };

    try {
      await supabaseServer.from('ai_usage_log').insert({
        user_id: user.id,
        tokens_used: geminiData.usageMetadata?.totalTokenCount || 0,
      });
    } catch (logErr) {
      console.warn('[Autocomplete API] No se pudo registrar uso de IA:', logErr?.message);
    }

    return jsonResponse(
      {
        success: true,
        ingredient: nombre,
        data: sanitized,
      },
      200
    );
  } catch (err) {
    console.error('[Autocomplete API Error]:', err);
    return jsonResponse({ error: COPILOT_MESSAGES.LOAD_ERROR }, 500);
  }
};
