import { getStoredConsent, getOrRefreshAnalyticsSidCookie } from './cookies.js';

const SESSION_ID_KEY = 'cb_analytics_session_id';
const SESSION_STARTED_KEY = 'cb_analytics_session_started';
const DEDUPE_PREFIX = 'cb_analytics_dedupe:';
const QUEUE_STORAGE_KEY = 'cb_analytics_event_queue';

export const ANALYTICS_BATCH_SIZE = 25;
export const ANALYTICS_MAX_QUEUE = 100;
export const ANALYTICS_MAX_SEND_BATCH = 50;

let memoryQueue = [];
let isFlushing = false;
let listenersBound = false;
let latestAuthToken = null;

function generateSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isAnalyticsAllowed() {
  const stored = getStoredConsent();
  if (stored && stored.analytics === false) return false;
  return true;
}

export function getAnalyticsSessionId() {
  if (typeof window === 'undefined' || !isAnalyticsAllowed()) return '';
  try {
    const cookieSid = getOrRefreshAnalyticsSidCookie(generateSessionId);
    if (cookieSid === null) return '';
    if (cookieSid && cookieSid !== 'undecided') {
      try {
        window.sessionStorage.setItem(SESSION_ID_KEY, cookieSid);
      } catch {}
      return cookieSid;
    }

    let existing = window.sessionStorage.getItem(SESSION_ID_KEY);
    if (!existing) {
      existing = generateSessionId();
      window.sessionStorage.setItem(SESSION_ID_KEY, existing);
    }
    return existing;
  } catch {
    return generateSessionId();
  }
}

function readQueueFromStorage() {
  if (typeof window === 'undefined') return [...memoryQueue];
  try {
    const raw = window.sessionStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [...memoryQueue];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryQueue = parsed;
      return parsed;
    }
  } catch {
    // Fallback a cola en memoria
  }
  return [...memoryQueue];
}

function writeQueueToStorage(queue) {
  const bounded = Array.isArray(queue) ? queue.slice(-ANALYTICS_MAX_QUEUE) : [];
  memoryQueue = bounded;
  if (typeof window === 'undefined') return;
  try {
    if (bounded.length === 0) {
      window.sessionStorage.removeItem(QUEUE_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(bounded));
    }
  } catch {
    // Fallback a cola en memoria
  }
}

export function getPendingAnalyticsQueue() {
  return readQueueFromStorage();
}

function hasSessionDedupeKey(dedupeKey) {
  if (!dedupeKey || typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(`${DEDUPE_PREFIX}${dedupeKey}`) === '1';
  } catch {
    return false;
  }
}

function markSessionDedupeKey(dedupeKey) {
  if (!dedupeKey || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`${DEDUPE_PREFIX}${dedupeKey}`, '1');
  } catch {
    // Non-fatal storage safeguard
  }
}

function bindLifecycleFlushers() {
  if (typeof window === 'undefined' || listenersBound) return;
  listenersBound = true;

  const handleHide = () => {
    if (readQueueFromStorage().length > 0) {
      flushAnalyticsQueue({ useBeacon: true });
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        handleHide();
      }
    });
  }
  window.addEventListener('pagehide', handleHide);
}

/**
 * Envía el lote acumulado en cola al endpoint `/api/analytics/event`.
 */
export async function flushAnalyticsQueue({ useBeacon = false } = {}) {
  if (typeof window === 'undefined' || isFlushing) return { flushed: 0 };

  const currentQueue = readQueueFromStorage();
  if (currentQueue.length === 0) return { flushed: 0 };

  const batch = currentQueue.slice(0, ANALYTICS_MAX_SEND_BATCH);
  const remaining = currentQueue.slice(batch.length);
  writeQueueToStorage(remaining);

  const payloadStr = JSON.stringify({ events: batch });

  if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([payloadStr], { type: 'application/json' });
      const queued = navigator.sendBeacon('/api/analytics/event', blob);
      if (queued) {
        return { flushed: batch.length, transport: 'beacon' };
      }
    } catch {
      // Continuar con fetch keepalive
    }
  }

  isFlushing = true;
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (latestAuthToken) {
      headers.Authorization = `Bearer ${latestAuthToken}`;
    }

    const res = await fetch('/api/analytics/event', {
      method: 'POST',
      headers,
      body: payloadStr,
      keepalive: true,
    });

    if (!res.ok) {
      // Reencolar solo en error transitorio de servidor (>= 500)
      if (res.status >= 500) {
        const latest = readQueueFromStorage();
        writeQueueToStorage([...batch, ...latest]);
      }
      return { flushed: 0, error: res.status };
    }

    return { flushed: batch.length, transport: 'fetch' };
  } catch {
    // Reencolar en caída de red
    const latest = readQueueFromStorage();
    writeQueueToStorage([...batch, ...latest]);
    return { flushed: 0, error: 'network' };
  } finally {
    isFlushing = false;
  }
}

/**
 * Encola un evento de telemetría para enviarlo por lotes sin sobrecargar la red ni Supabase.
 * Se vacía automáticamente al ocultar/cerrar la pestaña (`visibilitychange` / `pagehide`)
 * o al alcanzar `ANALYTICS_BATCH_SIZE` eventos en la misma sesión.
 */
export async function trackAnalyticsEvent({
  eventType,
  pagePath,
  recetaId = null,
  metadata = {},
  dedupeKey = null,
  token = null,
  immediate = false,
} = {}) {
  if (typeof window === 'undefined' || !eventType || !isAnalyticsAllowed()) return false;

  const resolvedPath = pagePath || window.location.pathname || '/';
  if (resolvedPath.startsWith('/admin')) return false;

  if (token) {
    latestAuthToken = token;
  }

  if (dedupeKey && hasSessionDedupeKey(dedupeKey)) {
    return false;
  }

  const sessionId = getAnalyticsSessionId();
  if (!sessionId) return false;

  if (dedupeKey) {
    markSessionDedupeKey(dedupeKey);
  }

  bindLifecycleFlushers();

  const queue = readQueueFromStorage();
  queue.push({
    sessionId,
    eventType,
    pagePath: resolvedPath.slice(0, 200),
    recetaId: recetaId ? Number(recetaId) : null,
    metadata: metadata && typeof metadata === 'object' ? metadata : {},
    occurredAt: new Date().toISOString(),
  });
  writeQueueToStorage(queue);

  if (immediate || queue.length >= ANALYTICS_BATCH_SIZE) {
    await flushAnalyticsQueue({ useBeacon: false });
  }

  return true;
}

/**
 * Registra `session_start` una sola vez por sesión de navegador (excluye `/admin`).
 */
export function initSessionTracking() {
  if (typeof window === 'undefined' || !isAnalyticsAllowed()) return;
  try {
    if (window.location.pathname.startsWith('/admin')) {
      if (readQueueFromStorage().length > 0) {
        flushAnalyticsQueue({ useBeacon: false });
      }
      return;
    }
    bindLifecycleFlushers();
    if (window.sessionStorage.getItem(SESSION_STARTED_KEY) === '1') return;
    window.sessionStorage.setItem(SESSION_STARTED_KEY, '1');

    trackAnalyticsEvent({
      eventType: 'session_start',
      pagePath: window.location.pathname,
      metadata: {
        referrer: typeof document !== 'undefined' && document.referrer ? document.referrer.slice(0, 120) : '',
      },
    });
  } catch {
    // No bloquear render ni navegación
  }
}

/**
 * Envía una respuesta real de satisfacción CSAT / SUS a `/api/analytics/feedback`.
 */
export async function submitUserFeedback({
  context = 'calculator',
  csatScore,
  susScore = null,
  comment = '',
  recetaId = null,
  recipeName = null,
  token = null,
} = {}) {
  const sessionId = getAnalyticsSessionId() || generateSessionId();
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/analytics/feedback', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      sessionId,
      context,
      csatScore,
      susScore,
      comment,
      recetaId: recetaId ? Number(recetaId) : null,
      recipeName: recipeName ? String(recipeName).trim() : null,
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || 'No se pudo registrar tu valoración.');
  }
  return payload;
}
