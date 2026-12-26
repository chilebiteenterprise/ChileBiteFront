/**
 * Motor centralizado de cookies first-party y consentimiento granular para ChileBite.
 *
 * Compatible con:
 * - Navegador (document.cookie + eventos globales)
 * - Astro SSR y API Routes (Cookie / Set-Cookie headers)
 * - Tests unitarios nativos de Node.js (sin dependencias externas ni alias)
 *
 * Presupuesto total de cabecera Cookie: < 380 bytes.
 */

export const COOKIE_NAMES = Object.freeze({
  CONSENT: 'cb_consent',
  THEME: 'cb_theme',
  CALC_PLATE: 'chilebite_calc_plate',
  SUB_TIER: 'cb_sub_tier',
  NAV_HINT: 'cb_nav_hint',
  MP_REGION: 'cb_mp_region',
  GEO_PREF: 'cb_geo_pref',
  ANALYTICS_SID: 'cb_sid',
});

export const COOKIE_MAX_AGE = Object.freeze({
  CONSENT: 15552000, // 180 días
  THEME: 31536000, // 365 días
  CALC_PLATE: 604800, // 7 días
  SUB_TIER: 86400, // 24 horas
  NAV_HINT: 2592000, // 30 días
  MP_REGION: 2592000, // 30 días
  GEO_PREF: 2592000, // 30 días
  ANALYTICS_SID: 1800, // 30 minutos renovables
});

export const COOKIE_CATEGORIES = Object.freeze([
  {
    id: 'essential',
    title: 'Esenciales para funcionar',
    shortTitle: 'Esenciales',
    locked: true,
    defaultValue: true,
    description:
      'Son necesarias para que ChileBite funcione correctamente: mantienen tu sesión abierta, recuerdan si usas modo claro u oscuro y guardan tus preferencias de privacidad.',
    items: [
      {
        title: 'Tu sesión iniciada',
        purpose:
          'Permite mantener tu cuenta abierta de forma segura mientras navegas por distintas páginas sin pedirte contraseña a cada paso.',
      },
      {
        title: 'Modo claro u oscuro',
        purpose:
          'Recuerda la apariencia visual que elegiste para mostrarla de inmediato cuando abres ChileBite.',
      },
      {
        title: 'Tus preferencias de privacidad',
        purpose:
          'Guarda las opciones que eliges en este panel para respetarlas y no mostrarte el aviso de cookies en cada visita.',
      },
    ],
  },
  {
    id: 'functional',
    title: 'Personalización y comodidad',
    shortTitle: 'Personalización',
    locked: false,
    defaultValue: true,
    description:
      'Recuerdan lo que estabas haciendo en la página para que tu experiencia sea más cómoda cuando vuelvas.',
    items: [
      {
        title: 'Tu plato en la Calculadora de Macros',
        purpose:
          'Guarda los ingredientes y porciones que estabas armando para que no se pierdan si cierras o recargas la página.',
      },
      {
        title: 'Tu región en el Marketplace',
        purpose:
          'Recuerda la región que filtraste para mostrarte directamente las ferias y locales de tu zona.',
      },
    ],
  },
  {
    id: 'geolocation',
    title: 'Ubicación cercana',
    shortTitle: 'Ubicación',
    locked: false,
    defaultValue: false,
    description:
      'Permite mostrarte qué ferias libres, verdulerías y locales están más cerca de ti cuando decides usar tu ubicación.',
    items: [
      {
        title: 'Cercanía a locales y ferias',
        purpose:
          'Se utiliza solo en tu navegador para ordenar los locales más cercanos a tu zona y estimar la distancia. Si la desactivas, se borra al instante y puedes seguir buscando por región manualmente.',
      },
    ],
  },
  {
    id: 'analytics',
    title: 'Mejora del recetario',
    shortTitle: 'Mejora del sitio',
    locked: false,
    defaultValue: true,
    description:
      'Nos ayuda a entender qué recetas y herramientas se usan más para seguir mejorando ChileBite.',
    items: [
      {
        title: 'Uso general de recetas y herramientas',
        purpose:
          'Nos muestra de forma general qué preparaciones son las más consultadas y cómo funcionan nuestras herramientas culinarias.',
      },
      {
        title: 'Recomendaciones de recetas',
        purpose:
          'Recuerda las últimas recetas que visitaste para sugerirte platos parecidos que podrían gustarte.',
      },
    ],
  },
  {
    id: 'marketing',
    title: 'Publicidad',
    shortTitle: 'Publicidad',
    locked: false,
    defaultValue: true,
    description:
      'Permite mostrar anuncios mediante Google AdSense para financiar ChileBite y mantener gratuito el acceso al recetario.',
    items: [
      {
        title: 'Anuncios relevantes',
        purpose:
          'Ayuda a mostrar anuncios más acordes a tus intereses y a no repetir siempre el mismo aviso. Si la desactivas, verás anuncios generales sin personalizar.',
      },
    ],
  },
]);

function hasBrowserCookies() {
  return typeof document !== 'undefined' && typeof document.cookie === 'string';
}

function hasLocalStorage() {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

function hasSessionStorage() {
  try {
    return typeof window !== 'undefined' && Boolean(window.sessionStorage);
  } catch {
    return false;
  }
}

function isHttpsBrowser() {
  try {
    return typeof window !== 'undefined' && window.location?.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Parsea de forma segura un header `Cookie` o `document.cookie` en un mapa clave-valor.
 */
export function parseCookieHeader(cookieHeaderString = '') {
  const out = {};
  if (typeof cookieHeaderString !== 'string' || !cookieHeaderString.trim()) {
    return out;
  }

  const pairs = cookieHeaderString.split(';');
  for (const part of pairs) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const rawKey = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!rawKey) continue;
    try {
      out[rawKey] = decodeURIComponent(rawVal);
    } catch {
      out[rawKey] = rawVal;
    }
  }
  return out;
}

export function getCookie(name, cookieHeader) {
  if (!name) return null;
  if (typeof cookieHeader === 'string') {
    const map = parseCookieHeader(cookieHeader);
    return Object.prototype.hasOwnProperty.call(map, name) ? map[name] : null;
  }
  if (!hasBrowserCookies()) return null;
  const map = parseCookieHeader(document.cookie);
  return Object.prototype.hasOwnProperty.call(map, name) ? map[name] : null;
}

export function buildSetCookieHeader(
  name,
  value,
  { maxAge, path = '/', sameSite = 'Lax', secure = false, httpOnly = false } = {}
) {
  const parts = [`${name}=${encodeURIComponent(String(value ?? ''))}`, `Path=${path}`];
  if (typeof maxAge === 'number' && Number.isFinite(maxAge)) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`);
  }
  if (sameSite) {
    parts.push(`SameSite=${sameSite}`);
  }
  if (secure) {
    parts.push('Secure');
  }
  if (httpOnly) {
    parts.push('HttpOnly');
  }
  return parts.join('; ');
}

export function setCookie(name, value, { maxAge, path = '/', sameSite = 'Lax', secure } = {}) {
  if (!hasBrowserCookies() || !name) return false;
  try {
    const useSecure = typeof secure === 'boolean' ? secure : isHttpsBrowser();
    document.cookie = buildSetCookieHeader(name, value, {
      maxAge,
      path,
      sameSite,
      secure: useSecure,
    });
    return true;
  } catch {
    return false;
  }
}

export function deleteCookie(name, path = '/') {
  if (!hasBrowserCookies() || !name) return false;
  try {
    document.cookie = `${name}=; Path=${path}; Max-Age=0; SameSite=Lax`;
    return true;
  } catch {
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Consentimiento Granular (`cb_consent`)
// Formato compacto: v1:e1.f1.g0.a1.m1 (17 bytes)
// ─────────────────────────────────────────────────────────────────────────────

export function serializeConsent(prefs = {}) {
  const f = prefs.functional ? 1 : 0;
  const g = prefs.geolocation ? 1 : 0;
  const a = prefs.analytics ? 1 : 0;
  const m = prefs.marketing ? 1 : 0;
  return `v1:e1.f${f}.g${g}.a${a}.m${m}`;
}

export function parseConsent(rawString) {
  if (typeof rawString !== 'string') return null;
  const match = rawString.trim().match(/^v1:e[01]\.f([01])\.g([01])\.a([01])\.m([01])$/);
  if (!match) return null;
  return {
    essential: true,
    functional: match[1] === '1',
    geolocation: match[2] === '1',
    analytics: match[3] === '1',
    marketing: match[4] === '1',
    decided: true,
  };
}

/**
 * Devuelve el consentimiento guardado explícitamente por el usuario, o `null` si aún no decide.
 * Migra de forma transparente la clave legacy `localStorage.chilebite_cookie_consent`.
 */
export function getStoredConsent(cookieHeader) {
  const raw = getCookie(COOKIE_NAMES.CONSENT, cookieHeader);
  const parsed = parseConsent(raw);
  if (parsed) return parsed;

  // Migración legacy solo en navegador cuando no se pasó cookieHeader explícito
  if (typeof cookieHeader !== 'string' && hasLocalStorage()) {
    try {
      const legacy = window.localStorage.getItem('chilebite_cookie_consent');
      if (legacy === 'all') {
        const geoAccepted = window.localStorage.getItem('chilebite_geo_consent') === 'accepted';
        const migrated = {
          essential: true,
          functional: true,
          geolocation: geoAccepted,
          analytics: true,
          marketing: true,
          decided: true,
        };
        setCookie(COOKIE_NAMES.CONSENT, serializeConsent(migrated), {
          maxAge: COOKIE_MAX_AGE.CONSENT,
        });
        return migrated;
      }
      if (legacy === 'necessary') {
        const migrated = {
          essential: true,
          functional: false,
          geolocation: false,
          analytics: false,
          marketing: false,
          decided: true,
        };
        setCookie(COOKIE_NAMES.CONSENT, serializeConsent(migrated), {
          maxAge: COOKIE_MAX_AGE.CONSENT,
        });
        return migrated;
      }
    } catch {
      // ignorar errores de almacenamiento
    }
  }

  return null;
}

/**
 * Devuelve el consentimiento efectivo actual (guardado o valores por defecto previos a la decisión).
 */
export function getEffectiveConsent(cookieHeader) {
  const stored = getStoredConsent(cookieHeader);
  if (stored) return stored;

  return {
    essential: true,
    functional: true,
    geolocation: false,
    analytics: true,
    marketing: false,
    decided: false,
  };
}

export function getConsentSummaryLabel(prefs) {
  if (!prefs || !prefs.decided) return 'Sin configurar';
  const optionals = [prefs.functional, prefs.geolocation, prefs.analytics, prefs.marketing];
  if (optionals.every(Boolean)) return 'Todas activas';
  if (optionals.every((v) => !v)) return 'Solo esenciales';
  return 'Personalizado';
}

/**
 * Guarda las preferencias de consentimiento, purga cookies/almacenamiento de categorías desactivadas
 * y notifica a los componentes activos mediante el evento `chilebite:consent-updated`.
 */
export function saveConsentPreferences(partialPrefs = {}, { syncGeoStorage = true } = {}) {
  const prefs = {
    essential: true,
    functional: Boolean(partialPrefs.functional),
    geolocation: Boolean(partialPrefs.geolocation),
    analytics: Boolean(partialPrefs.analytics),
    marketing: Boolean(partialPrefs.marketing),
    decided: true,
  };

  setCookie(COOKIE_NAMES.CONSENT, serializeConsent(prefs), {
    maxAge: COOKIE_MAX_AGE.CONSENT,
  });

  if (hasLocalStorage()) {
    try {
      const legacyValue =
        prefs.functional && prefs.analytics && prefs.marketing
          ? 'all'
          : !prefs.functional && !prefs.geolocation && !prefs.analytics && !prefs.marketing
            ? 'necessary'
            : 'custom';
      window.localStorage.setItem('chilebite_cookie_consent', legacyValue);
    } catch {
      // silencioso
    }
  }

  // Purga activa de categorías desactivadas
  if (!prefs.functional) {
    deleteCookie(COOKIE_NAMES.CALC_PLATE);
    deleteCookie(COOKIE_NAMES.SUB_TIER);
    deleteCookie(COOKIE_NAMES.NAV_HINT);
    deleteCookie(COOKIE_NAMES.MP_REGION);
    if (hasLocalStorage()) {
      try {
        window.localStorage.removeItem('chilebite_nav_hint');
      } catch {}
    }
    if (hasSessionStorage()) {
      try {
        window.sessionStorage.removeItem('chilebite_calc_steps_v1');
      } catch {}
    }
  }

  if (syncGeoStorage) {
    if (!prefs.geolocation) {
      deleteCookie(COOKIE_NAMES.GEO_PREF);
      if (hasLocalStorage()) {
        try {
          window.localStorage.setItem('chilebite_geo_consent', 'declined');
          window.localStorage.setItem('chilebite_save_location', 'false');
          window.localStorage.removeItem('chilebite_user_coords');
        } catch {}
      }
      if (hasSessionStorage()) {
        try {
          window.sessionStorage.removeItem('chilebite_user_coords');
        } catch {}
      }
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        try {
          window.dispatchEvent(new CustomEvent('chilebite:location-changed', { detail: null }));
        } catch {}
      }
    } else {
      let existingCoords = null;
      if (hasLocalStorage()) {
        try {
          window.localStorage.setItem('chilebite_geo_consent', 'accepted');
          window.localStorage.setItem('chilebite_save_location', 'true');
          const rawCoords = window.localStorage.getItem('chilebite_user_coords');
          if (rawCoords) {
            const parsed = JSON.parse(rawCoords);
            if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
              existingCoords = parsed;
            }
          }
        } catch {}
      }
      writeGeoPrefCookie(true, existingCoords);
    }
  }

  if (!prefs.analytics) {
    deleteCookie(COOKIE_NAMES.ANALYTICS_SID);
    if (hasSessionStorage()) {
      try {
        window.sessionStorage.removeItem('cb_analytics_session_id');
        window.sessionStorage.removeItem('cb_analytics_session_started');
        window.sessionStorage.removeItem('cb_analytics_event_queue');
      } catch {}
    }
    if (hasLocalStorage()) {
      try {
        window.localStorage.removeItem('cb_viewed_recipes');
        window.localStorage.removeItem('cb_recipe_dwell_times');
      } catch {}
    }
  }

  if (typeof window !== 'undefined') {
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.requestNonPersonalizedAds = prefs.marketing ? 0 : 1;
    } catch {}
    if (typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('chilebite:consent-updated', { detail: prefs }));
      } catch {}
    }
  }

  return prefs;
}

export function openCookiePreferencesModal() {
  if (typeof window === 'undefined') return;
  if (typeof window.abrirPreferenciasCookies === 'function') {
    window.abrirPreferenciasCookies();
    return;
  }
  if (typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('chilebite:open-cookie-settings'));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers de dominio por cookie
// ─────────────────────────────────────────────────────────────────────────────

export function getThemeCookie(cookieHeader) {
  const val = getCookie(COOKIE_NAMES.THEME, cookieHeader);
  return val === 'dark' || val === 'light' ? val : null;
}

export function setThemeCookie(theme) {
  if (theme !== 'dark' && theme !== 'light') return false;
  return setCookie(COOKIE_NAMES.THEME, theme, { maxAge: COOKIE_MAX_AGE.THEME });
}

export function computeSubTier({ aiActive = false, localeActive = false } = {}) {
  if (aiActive && localeActive) return 'both';
  if (aiActive) return 'ai';
  if (localeActive) return 'locale';
  return 'free';
}

export function getSubTierCookie(cookieHeader) {
  const val = getCookie(COOKIE_NAMES.SUB_TIER, cookieHeader);
  return val === 'ai' || val === 'locale' || val === 'both' || val === 'free' ? val : null;
}

export function setSubTierCookie(tier) {
  if (!getEffectiveConsent().functional) {
    deleteCookie(COOKIE_NAMES.SUB_TIER);
    return false;
  }
  const normalized =
    tier === 'ai' || tier === 'locale' || tier === 'both' || tier === 'free' ? tier : 'free';
  return setCookie(COOKIE_NAMES.SUB_TIER, normalized, { maxAge: COOKIE_MAX_AGE.SUB_TIER });
}

export function clearSubTierCookie() {
  return deleteCookie(COOKIE_NAMES.SUB_TIER);
}

export function getNavUserHint(cookieHeader) {
  const rawCookie = getCookie(COOKIE_NAMES.NAV_HINT, cookieHeader);
  if (rawCookie) {
    try {
      const parsed = JSON.parse(rawCookie);
      if (parsed && typeof parsed === 'object') {
        return {
          displayName: parsed.n || parsed.displayName || 'Usuario',
          avatarUrl: parsed.a || parsed.avatarUrl || null,
        };
      }
    } catch {}
  }

  if (typeof cookieHeader !== 'string' && hasLocalStorage()) {
    try {
      const raw = window.localStorage.getItem('chilebite_nav_hint');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          displayName: parsed.displayName || parsed.n || 'Usuario',
          avatarUrl: parsed.avatarUrl || parsed.a || null,
        };
      }
    } catch {}
  }

  return null;
}

export function setNavUserHint({ avatarUrl = null, displayName = 'Usuario' } = {}) {
  if (!getEffectiveConsent().functional) {
    clearNavUserHint();
    return false;
  }
  const cleanName = String(displayName || 'Usuario').trim().slice(0, 24) || 'Usuario';
  const cleanAvatar =
    typeof avatarUrl === 'string' && /^https?:\/\/|^\//i.test(avatarUrl.trim())
      ? avatarUrl.trim()
      : null;

  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(
        'chilebite_nav_hint',
        JSON.stringify({ avatarUrl: cleanAvatar, displayName: cleanName })
      );
    } catch {}
  }

  // Solo escribir en cookie si el payload cabe dentro de 240 bytes codificados
  const compactObj = { n: cleanName, a: cleanAvatar };
  const serialized = JSON.stringify(compactObj);
  if (encodeURIComponent(serialized).length <= 240) {
    setCookie(COOKIE_NAMES.NAV_HINT, serialized, { maxAge: COOKIE_MAX_AGE.NAV_HINT });
  } else {
    const nameOnly = JSON.stringify({ n: cleanName, a: null });
    setCookie(COOKIE_NAMES.NAV_HINT, nameOnly, { maxAge: COOKIE_MAX_AGE.NAV_HINT });
  }
  return true;
}

export function clearNavUserHint() {
  deleteCookie(COOKIE_NAMES.NAV_HINT);
  if (hasLocalStorage()) {
    try {
      window.localStorage.removeItem('chilebite_nav_hint');
    } catch {}
  }
  return true;
}

export function getMpRegionCookie(cookieHeader) {
  const val = getCookie(COOKIE_NAMES.MP_REGION, cookieHeader);
  return val && val.trim() ? val.trim() : null;
}

export function setMpRegionCookie(region) {
  if (!getEffectiveConsent().functional) {
    deleteCookie(COOKIE_NAMES.MP_REGION);
    return false;
  }
  const clean = typeof region === 'string' ? region.trim() : '';
  if (!clean || clean === 'Todas') {
    deleteCookie(COOKIE_NAMES.MP_REGION);
    return true;
  }
  return setCookie(COOKIE_NAMES.MP_REGION, clean.slice(0, 48), {
    maxAge: COOKIE_MAX_AGE.MP_REGION,
  });
}

/**
 * Lee la preferencia de geolocalización desde `cb_geo_pref`.
 * Formato compacto: "1" o "1:-33.4489,-70.6693" (4 decimales ~11m de precisión).
 */
export function readGeoPrefCookie(cookieHeader) {
  const raw = getCookie(COOKIE_NAMES.GEO_PREF, cookieHeader);
  if (!raw) return null;
  if (raw === '1') {
    return { enabled: true, coords: null };
  }
  if (raw.startsWith('1:')) {
    const [latStr, lngStr] = raw.slice(2).split(',');
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { enabled: true, coords: { lat, lng } };
    }
    return { enabled: true, coords: null };
  }
  return null;
}

export function writeGeoPrefCookie(enabled, coords = null) {
  if (!enabled) {
    deleteCookie(COOKIE_NAMES.GEO_PREF);
    return true;
  }
  if (
    coords &&
    typeof coords.lat === 'number' &&
    typeof coords.lng === 'number' &&
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng)
  ) {
    const lat = Number(coords.lat.toFixed(4));
    const lng = Number(coords.lng.toFixed(4));
    return setCookie(COOKIE_NAMES.GEO_PREF, `1:${lat},${lng}`, {
      maxAge: COOKIE_MAX_AGE.GEO_PREF,
    });
  }
  return setCookie(COOKIE_NAMES.GEO_PREF, '1', { maxAge: COOKIE_MAX_AGE.GEO_PREF });
}

/**
 * Obtiene o renueva la cookie anónima de sesión analítica (`cb_sid`, 30 min deslizantes).
 * - Si el usuario rechazó analítica explícitamente -> `null`.
 * - Si el usuario aún no decide -> `'undecided'` (no escribe cookie; el cliente usa sessionStorage).
 * - Si el usuario aceptó analítica -> lee/genera y renueva `cb_sid`.
 */
export function getOrRefreshAnalyticsSidCookie(generatorFn) {
  const stored = getStoredConsent();
  if (stored && stored.analytics === false) {
    return null;
  }
  if (!stored) {
    return 'undecided';
  }
  let sid = getCookie(COOKIE_NAMES.ANALYTICS_SID);
  if (!sid) {
    sid =
      typeof generatorFn === 'function'
        ? generatorFn()
        : `cb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
  setCookie(COOKIE_NAMES.ANALYTICS_SID, sid, { maxAge: COOKIE_MAX_AGE.ANALYTICS_SID });
  return sid;
}
