import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

import {
  COOKIE_NAMES,
  parseCookieHeader,
  serializeConsent,
  parseConsent,
  getStoredConsent,
  saveConsentPreferences,
  computeSubTier,
  writeGeoPrefCookie,
  readGeoPrefCookie,
  getConsentSummaryLabel,
} from '../src/lib/cookies.js';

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
          // siguiente
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const { POST: EventPOST } = await import('@/pages/api/analytics/event');

function createCookieJarMock() {
  const jar = new Map();
  const doc = {
    get cookie() {
      return Array.from(jar.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    },
    set cookie(raw) {
      const [pair, ...attrs] = String(raw).split(';');
      const idx = pair.indexOf('=');
      if (idx <= 0) return;
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      const isMaxAgeZero = attrs.some((a) => a.trim().toLowerCase() === 'max-age=0');
      if (isMaxAgeZero || val === '') {
        jar.delete(key);
      } else {
        jar.set(key, val);
      }
    },
  };
  return { jar, doc };
}

test('serializeConsent y parseConsent mantienen formato compacto v1 y essential siempre activo', () => {
  const encoded = serializeConsent({
    essential: false,
    functional: true,
    geolocation: false,
    analytics: true,
    marketing: false,
  });
  assert.equal(encoded, 'v1:e1.f1.g0.a1.m0');
  assert.ok(encoded.length <= 20);

  const parsed = parseConsent(encoded);
  assert.deepEqual(parsed, {
    essential: true,
    functional: true,
    geolocation: false,
    analytics: true,
    marketing: false,
    decided: true,
  });
  assert.equal(getConsentSummaryLabel(parsed), 'Personalizado');
  assert.equal(parseConsent('invalid'), null);
});

test('parseCookieHeader extrae cookies con codificacion URI de forma segura', () => {
  const parsed = parseCookieHeader(
    'cb_theme=dark; cb_consent=v1%3Ae1.f1.g0.a1.m0; cb_mp_region=Valpara%C3%ADso'
  );
  assert.equal(parsed.cb_theme, 'dark');
  assert.equal(parsed.cb_consent, 'v1:e1.f1.g0.a1.m0');
  assert.equal(parsed.cb_mp_region, 'Valparaíso');
});

test('computeSubTier clasifica free, ai, locale y both correctamente', () => {
  assert.equal(computeSubTier({ aiActive: false, localeActive: false }), 'free');
  assert.equal(computeSubTier({ aiActive: true, localeActive: false }), 'ai');
  assert.equal(computeSubTier({ aiActive: false, localeActive: true }), 'locale');
  assert.equal(computeSubTier({ aiActive: true, localeActive: true }), 'both');
});

test('writeGeoPrefCookie redondea coordenadas a 4 decimales y readGeoPrefCookie las restaura', () => {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const { jar, doc } = createCookieJarMock();
  globalThis.document = doc;
  globalThis.window = { location: { protocol: 'http:' } };

  try {
    writeGeoPrefCookie(true, { lat: -33.4488897, lng: -70.6692655 });
    const raw = jar.get(COOKIE_NAMES.GEO_PREF);
    assert.ok(raw);
    const decoded = readGeoPrefCookie();
    assert.deepEqual(decoded, {
      enabled: true,
      coords: { lat: -33.4489, lng: -70.6693 },
    });

    writeGeoPrefCookie(false);
    assert.equal(readGeoPrefCookie(), null);
  } finally {
    globalThis.document = origDoc;
    globalThis.window = origWin;
  }
});

test('saveConsentPreferences purga cookies no esenciales cuando el usuario elige solo esenciales', () => {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const { jar, doc } = createCookieJarMock();
  const localMap = new Map();
  const sessionMap = new Map();
  const dispatched = [];

  globalThis.document = doc;
  globalThis.window = {
    location: { protocol: 'http:' },
    localStorage: {
      getItem: (k) => (localMap.has(k) ? localMap.get(k) : null),
      setItem: (k, v) => localMap.set(k, String(v)),
      removeItem: (k) => localMap.delete(k),
    },
    sessionStorage: {
      getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
      setItem: (k, v) => sessionMap.set(k, String(v)),
      removeItem: (k) => sessionMap.delete(k),
    },
    dispatchEvent: (ev) => dispatched.push(ev.type),
  };

  try {
    // Sembrar cookies no esenciales + tema esencial
    doc.cookie = `${COOKIE_NAMES.THEME}=dark; Path=/`;
    doc.cookie = `${COOKIE_NAMES.CALC_PLATE}=test; Path=/`;
    doc.cookie = `${COOKIE_NAMES.SUB_TIER}=ai; Path=/`;
    doc.cookie = `${COOKIE_NAMES.NAV_HINT}=hint; Path=/`;
    doc.cookie = `${COOKIE_NAMES.MP_REGION}=Maule; Path=/`;
    doc.cookie = `${COOKIE_NAMES.GEO_PREF}=1%3A-33.44,-70.66; Path=/`;
    doc.cookie = `${COOKIE_NAMES.ANALYTICS_SID}=sid123; Path=/`;

    const saved = saveConsentPreferences({
      functional: false,
      geolocation: false,
      analytics: false,
      marketing: false,
    });

    assert.equal(saved.essential, true);
    assert.equal(jar.get(COOKIE_NAMES.THEME), 'dark'); // Esencial preservada
    assert.equal(jar.has(COOKIE_NAMES.CALC_PLATE), false);
    assert.equal(jar.has(COOKIE_NAMES.SUB_TIER), false);
    assert.equal(jar.has(COOKIE_NAMES.NAV_HINT), false);
    assert.equal(jar.has(COOKIE_NAMES.MP_REGION), false);
    assert.equal(jar.has(COOKIE_NAMES.GEO_PREF), false);
    assert.equal(jar.has(COOKIE_NAMES.ANALYTICS_SID), false);
    assert.equal(globalThis.window.adsbygoogle.requestNonPersonalizedAds, 1);
    assert.ok(dispatched.includes('chilebite:consent-updated'));
    assert.equal(getConsentSummaryLabel(getStoredConsent()), 'Solo esenciales');
  } finally {
    globalThis.document = origDoc;
    globalThis.window = origWin;
  }
});

test('/api/analytics/event omite recoleccion cuando cb_consent desactiva analitica (a0)', async () => {
  const req = new Request('http://localhost:4321/api/analytics/event', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: 'cb_consent=v1:e1.f1.g0.a0.m0',
    },
    body: JSON.stringify({
      events: [{ sessionId: 's-test', eventType: 'session_start', pagePath: '/' }],
    }),
  });

  const res = await EventPOST({ request: req });
  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.skipped, true);
  assert.equal(payload.reason, 'analytics_consent_declined');
});
