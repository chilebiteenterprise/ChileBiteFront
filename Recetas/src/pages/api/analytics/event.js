import { createClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/shared/utils/geminiClient';
import { getStoredConsent } from '@/lib/cookies';

export const prerender = false;

export const MAX_BATCH_EVENTS = 50;

const ALLOWED_EVENT_TYPES = new Set([
  'session_start',
  'recipe_view',
  'recipe_portions_change',
  'calculator_interaction',
  'copilot_interaction',
  'recipe_save',
  'recipe_like',
]);

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

function isMissingAnalyticsTable(error) {
  const msg = String(error?.message || error?.code || '');
  return (
    error?.code === '42P01' ||
    error?.code === 'PGRST205' ||
    msg.includes('analytics_events') ||
    msg.includes('schema cache')
  );
}

function sanitizeEventTimestamp(rawOccurredAt) {
  if (!rawOccurredAt) return null;
  const ts = Date.parse(rawOccurredAt);
  if (!Number.isFinite(ts)) return null;
  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const fiveMinMs = 5 * 60 * 1000;
  if (ts < now - sevenDaysMs || ts > now + fiveMinMs) return null;
  return new Date(ts).toISOString();
}

export function normalizeAnalyticsBatch(body, userId = null) {
  const rawEvents = Array.isArray(body?.events)
    ? body.events
    : body && typeof body === 'object' && body.eventType
    ? [body]
    : [];

  if (rawEvents.length === 0 || rawEvents.length > MAX_BATCH_EVENTS) {
    return { error: `Lote inválido: se esperan entre 1 y ${MAX_BATCH_EVENTS} eventos.`, rows: [] };
  }

  const rows = [];
  for (const item of rawEvents) {
    const sessionId = typeof item?.sessionId === 'string' ? item.sessionId.trim().slice(0, 120) : '';
    const eventType = typeof item?.eventType === 'string' ? item.eventType.trim() : '';
    if (!sessionId || !ALLOWED_EVENT_TYPES.has(eventType)) continue;

    const pagePath = typeof item?.pagePath === 'string' ? item.pagePath.trim().slice(0, 200) : '/';
    const rawRecetaId =
      item?.recetaId !== null && item?.recetaId !== undefined ? Number(item.recetaId) : null;
    const recetaId = Number.isInteger(rawRecetaId) && rawRecetaId > 0 ? rawRecetaId : null;
    const metadata =
      item?.metadata && typeof item.metadata === 'object' && !Array.isArray(item.metadata)
        ? item.metadata
        : {};
    const createdAt = sanitizeEventTimestamp(item?.occurredAt);

    const row = {
      session_id: sessionId,
      user_id: userId,
      event_type: eventType,
      page_path: pagePath,
      receta_id: recetaId,
      metadata,
    };
    if (createdAt) {
      row.created_at = createdAt;
    }
    rows.push(row);
  }

  if (rows.length === 0) {
    return { error: 'Ningún evento válido en el lote.', rows: [] };
  }

  return { error: null, rows };
}

export const POST = async ({ request }) => {
  try {
    const storedConsent = getStoredConsent(request.headers.get('cookie') || '');
    if (storedConsent && storedConsent.analytics === false) {
      return jsonResponse({ ok: true, skipped: true, reason: 'analytics_consent_declined' }, 200);
    }

    const body = await request.json().catch(() => ({}));

    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();

    const supabaseUrl = getServerEnv('PUBLIC_SUPABASE_URL');
    const supabaseKey = getServerEnv('PUBLIC_SUPABASE_ANON_KEY');

    // Validar estructura del lote antes de consultar Supabase
    const precheck = normalizeAnalyticsBatch(body, null);
    if (precheck.error) {
      return jsonResponse({ ok: false, error: precheck.error }, 400);
    }

    if (!supabaseUrl || !supabaseKey) {
      return jsonResponse({ ok: false, skipped: true }, 200);
    }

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

    const { rows } = normalizeAnalyticsBatch(body, userId);

    // Único bulk INSERT para todo el lote de eventos
    const { error } = await supabaseServer.from('analytics_events').insert(rows);

    if (error) {
      if (isMissingAnalyticsTable(error)) {
        return jsonResponse({ ok: false, pendingMigration: true, accepted: 0 }, 200);
      }
      console.warn('[Analytics Batch] Error guardando lote:', error.message);
      return jsonResponse({ ok: false, accepted: 0 }, 200);
    }

    return jsonResponse({ ok: true, accepted: rows.length }, 201);
  } catch (err) {
    console.warn('[Analytics Batch] Excepción controlada:', err?.message);
    return jsonResponse({ ok: false }, 200);
  }
};
