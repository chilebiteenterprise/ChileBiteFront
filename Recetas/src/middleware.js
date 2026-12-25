import { defineMiddleware } from 'astro:middleware';
import { checkRateLimit, getClientIp, getRateLimitRule } from '@/lib/rateLimit';

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://unpkg.com https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://*.adtrafficquality.google https://www.tiktok.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://unpkg.com https://*.supabase.co wss://*.supabase.co https://basemaps.cartocdn.com https://*.basemaps.cartocdn.com https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://tiles.openfreemap.org https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://*.adtrafficquality.google",
  "frame-src 'self' https://www.google.com https://www.youtube.com https://www.youtube-nocookie.com https://www.tiktok.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google",
  "child-src 'self' blob:",
  "worker-src 'self' blob: https://unpkg.com",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
].join('; ');

function applySecurityHeaders(headers) {
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(self), payment=(self), compute-pressure=(self "https://www.youtube.com" "https://www.youtube-nocookie.com")'
  );
  headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
}

function applyRateLimitHeaders(headers, rlResult) {
  if (!rlResult) return;
  headers.set('X-RateLimit-Limit', String(rlResult.limit));
  headers.set('X-RateLimit-Remaining', String(rlResult.remaining));
  headers.set('X-RateLimit-Reset', String(Math.ceil(rlResult.resetAt / 1000)));
}

function withMutatedHeaders(response, rlResult) {
  try {
    applySecurityHeaders(response.headers);
    applyRateLimitHeaders(response.headers, rlResult);
    return response;
  } catch {
    const cloned = new Headers(response.headers);
    applySecurityHeaders(cloned);
    applyRateLimitHeaders(cloned, rlResult);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: cloned,
    });
  }
}

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) {
    const res = await next();
    return import.meta.env?.DEV ? withMutatedHeaders(res, null) : res;
  }

  const { request, url } = context;
  const method = String(request.method || 'GET').toUpperCase();
  const rule = getRateLimitRule(url.pathname, method);

  if (
    rule &&
    url.pathname.startsWith('/api/') &&
    (method === 'POST' || method === 'PUT' || method === 'PATCH')
  ) {
    const contentLength = Number(request.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > rule.maxBodyBytes) {
      const headers = new Headers({ 'Content-Type': 'application/json' });
      applySecurityHeaders(headers);
      return new Response(
        JSON.stringify({ error: 'La solicitud excede el tamaño máximo permitido.' }),
        { status: 413, headers }
      );
    }
  }

  let rlResult = null;
  const disableRateLimit =
    (typeof import.meta !== 'undefined' && import.meta.env?.DISABLE_RATE_LIMIT === 'true') ||
    process.env.DISABLE_RATE_LIMIT === 'true';

  if (rule && !disableRateLimit) {
    let clientAddress = '';
    try {
      clientAddress = context.clientAddress || '';
    } catch {
      clientAddress = '';
    }
    const clientIp = getClientIp(request, clientAddress);
    rlResult = await checkRateLimit(`${rule.bucket}:${clientIp}`, rule);
    if (!rlResult.allowed) {
      const headers = new Headers({
        'Content-Type': url.pathname.startsWith('/api/')
          ? 'application/json'
          : 'text/plain; charset=utf-8',
        'Retry-After': String(rlResult.retryAfterSec),
      });
      applySecurityHeaders(headers);
      applyRateLimitHeaders(headers, rlResult);

      const body = url.pathname.startsWith('/api/')
        ? JSON.stringify({
            error: `Demasiadas solicitudes. Intenta nuevamente en ${rlResult.retryAfterSec} segundos.`,
          })
        : `Demasiadas solicitudes. Intenta nuevamente en ${rlResult.retryAfterSec} segundos.`;

      return new Response(body, { status: 429, headers });
    }
  }

  const response = await next();
  return withMutatedHeaders(response, rlResult);
});
