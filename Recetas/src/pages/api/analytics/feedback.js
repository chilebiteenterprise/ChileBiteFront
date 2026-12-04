import { createClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/shared/utils/geminiClient';

export const prerender = false;

const ALLOWED_CONTEXTS = new Set(['calculator', 'copilot', 'recipe', 'general']);
const JSON_HEADERS = { 'Content-Type': 'application/json' };

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

export const POST = async ({ request }) => {
  try {
    const body = await request.json().catch(() => ({}));
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim().slice(0, 120) : '';
    const context = ALLOWED_CONTEXTS.has(body?.context) ? body.context : 'calculator';
    const csatScore = Number(body?.csatScore);
    const rawSus = body?.susScore !== null && body?.susScore !== undefined && body?.susScore !== ''
      ? Number(body.susScore)
      : null;
    const susScore = rawSus !== null && Number.isFinite(rawSus) && rawSus >= 0 && rawSus <= 100
      ? Math.round(rawSus * 10) / 10
      : null;
    const comment = typeof body?.comment === 'string' ? body.comment.trim().slice(0, 500) : '';
    const rawRecetaId =
      body?.recetaId !== null && body?.recetaId !== undefined && body?.recetaId !== ''
        ? Number(body.recetaId)
        : null;
    const recetaId = Number.isInteger(rawRecetaId) && rawRecetaId > 0 ? rawRecetaId : null;
    const recipeName = typeof body?.recipeName === 'string' ? body.recipeName.trim().slice(0, 140) : '';

    if (!sessionId || !Number.isInteger(csatScore) || csatScore < 1 || csatScore > 5) {
      return jsonResponse({ error: 'Selecciona una calificación válida entre 1 y 5.' }, 400);
    }

    const supabaseUrl = getServerEnv('PUBLIC_SUPABASE_URL');
    const supabaseKey = getServerEnv('PUBLIC_SUPABASE_ANON_KEY');
    if (!supabaseUrl || !supabaseKey) {
      return jsonResponse({ error: 'Configuración de base de datos no disponible.' }, 500);
    }

    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();

    const supabaseServer = createClient(
      supabaseUrl,
      supabaseKey,
      token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : undefined
    );

    let userId = null;
    if (token) {
      const { data: { user } } = await supabaseServer.auth.getUser(token);
      if (user?.id) userId = user.id;
    }

    const baseRow = {
      session_id: sessionId,
      user_id: userId,
      context,
      csat_score: csatScore,
      sus_score: susScore,
      comment: comment || null,
    };

    const extendedRow =
      recetaId || recipeName
        ? { ...baseRow, receta_id: recetaId, recipe_name: recipeName || null }
        : baseRow;

    let { error } = await supabaseServer.from('user_feedback').insert(extendedRow);

    // Fallback seguro si aún no se aplican las columnas receta_id / recipe_name en Supabase
    if (error && (error.code === '42703' || error.code === 'PGRST204') && extendedRow !== baseRow) {
      ({ error } = await supabaseServer.from('user_feedback').insert(baseRow));
    }

    if (error) {
      const msg = String(error?.message || '');
      if (error?.code === '42P01' || error?.code === 'PGRST205' || msg.includes('user_feedback')) {
        return jsonResponse(
          { error: 'El servicio de opiniones no está disponible temporalmente. Intenta más tarde.' },
          503
        );
      }
      console.error('[Analytics Feedback] Error insertando feedback:', error);
      return jsonResponse({ error: 'No se pudo guardar tu valoración en este momento.' }, 500);
    }

    return jsonResponse({ ok: true, message: '¡Gracias por tu evaluación!' }, 201);
  } catch (err) {
    console.error('[Analytics Feedback] Excepción:', err);
    return jsonResponse({ error: 'No se pudo procesar tu valoración.' }, 500);
  }
};
