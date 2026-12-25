const MAX_BUCKETS = 10_000;
const memoryBuckets = new Map();

export const RATE_LIMIT_RULES = {
  copilot: { bucket: 'api:copilot', limit: 15, windowMs: 60_000, maxBodyBytes: 128 * 1024 },
  adminAutocomplete: {
    bucket: 'api:admin:autocomplete',
    limit: 20,
    windowMs: 60_000,
    maxBodyBytes: 64 * 1024,
  },
  paymentsWrite: {
    bucket: 'api:payments:write',
    limit: 15,
    windowMs: 60_000,
    maxBodyBytes: 64 * 1024,
  },
  analytics: {
    bucket: 'api:analytics',
    limit: 60,
    windowMs: 60_000,
    maxBodyBytes: 64 * 1024,
  },
  apiDefault: { bucket: 'api:default', limit: 60, windowMs: 60_000, maxBodyBytes: 64 * 1024 },
  ssrPage: { bucket: 'ssr:page', limit: 120, windowMs: 60_000, maxBodyBytes: 64 * 1024 },
};

const STATIC_ASSET_PREFIXES = [
  '/_astro/',
  '/images/',
  '/favicon',
  '/robots.txt',
  '/sitemap',
  '/@vite',
  '/@fs',
  '/node_modules/',
];

export function isStaticAssetPath(pathname = '/') {
  if (!pathname) return true;
  return STATIC_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function getRateLimitRule(pathname = '/', method = 'GET') {
  const upperMethod = String(method || 'GET').toUpperCase();
  if (isStaticAssetPath(pathname)) return null;

  if (pathname === '/api/copilot' && upperMethod === 'POST') {
    return RATE_LIMIT_RULES.copilot;
  }
  if (pathname === '/api/admin/autocomplete-ingredient' && upperMethod === 'POST') {
    return RATE_LIMIT_RULES.adminAutocomplete;
  }
  if (
    (pathname === '/api/payments/create' ||
      pathname === '/api/payments/commit' ||
      pathname === '/api/payments/locale') &&
    upperMethod === 'POST'
  ) {
    return RATE_LIMIT_RULES.paymentsWrite;
  }
  if (
    (pathname === '/api/analytics/event' || pathname === '/api/analytics/feedback') &&
    upperMethod === 'POST'
  ) {
    return RATE_LIMIT_RULES.analytics;
  }
  if (pathname.startsWith('/api/')) {
    return RATE_LIMIT_RULES.apiDefault;
  }
  return RATE_LIMIT_RULES.ssrPage;
}

export function getClientIp(request, clientAddress) {
  const headers = request?.headers;
  if (headers) {
    const vercelIp = headers.get('x-vercel-forwarded-for');
    if (vercelIp) return vercelIp.split(',')[0].trim();

    const cfIp = headers.get('cf-connecting-ip');
    if (cfIp) return cfIp.trim();

    const xff = headers.get('x-forwarded-for');
    if (xff) return xff.split(',')[0].trim();

    const realIp = headers.get('x-real-ip');
    if (realIp) return realIp.trim();
  }
  return clientAddress || 'unknown';
}

function pruneExpiredBuckets(now) {
  for (const [k, entry] of memoryBuckets.entries()) {
    if (entry.resetAt <= now) {
      memoryBuckets.delete(k);
    }
  }
  while (memoryBuckets.size >= MAX_BUCKETS) {
    const oldestKey = memoryBuckets.keys().next().value;
    if (!oldestKey) break;
    memoryBuckets.delete(oldestKey);
  }
}

export function checkMemoryRateLimit(key, { limit = 60, windowMs = 60_000 } = {}, now = Date.now()) {
  if (memoryBuckets.size >= MAX_BUCKETS) {
    pruneExpiredBuckets(now);
  }

  let entry = memoryBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    memoryBuckets.set(key, entry);
  }

  entry.count += 1;
  const allowed = entry.count <= limit;
  const remaining = Math.max(0, limit - entry.count);
  const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

  return {
    allowed,
    limit,
    remaining,
    resetAt: entry.resetAt,
    retryAfterSec,
    backend: 'memory',
  };
}

async function checkUpstashRateLimit(key, { limit, windowMs }, redisUrl, redisToken, now = Date.now()) {
  const endpoint = `${redisUrl.replace(/\/$/, '')}/pipeline`;
  const redisKey = `rl:${key}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${redisToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([
      ['INCR', redisKey],
      ['PTTL', redisKey],
    ]),
    signal: AbortSignal.timeout(1500),
  });

  if (!res.ok) {
    throw new Error(`Upstash HTTP ${res.status}`);
  }

  const payload = await res.json();
  const count = Number(payload?.[0]?.result ?? 1);
  let pttl = Number(payload?.[1]?.result ?? -1);

  if (count === 1 || pttl < 0) {
    await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redisToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([['PEXPIRE', redisKey, windowMs]]),
      signal: AbortSignal.timeout(1500),
    }).catch(() => {});
    pttl = windowMs;
  }

  const resetAt = now + Math.max(1000, pttl);
  return {
    allowed: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
    resetAt,
    retryAfterSec: Math.max(1, Math.ceil(Math.max(1000, pttl) / 1000)),
    backend: 'upstash',
  };
}

function readEnv(name) {
  return (typeof import.meta !== 'undefined' && import.meta.env?.[name]) || process.env[name] || '';
}

export async function checkRateLimit(key, rule) {
  const redisUrl = readEnv('UPSTASH_REDIS_REST_URL');
  const redisToken = readEnv('UPSTASH_REDIS_REST_TOKEN');

  if (redisUrl && redisToken) {
    try {
      return await checkUpstashRateLimit(key, rule, redisUrl, redisToken);
    } catch {
      // Fall back to bounded in-memory limiter if Upstash is unreachable
    }
  }

  return checkMemoryRateLimit(key, rule);
}

export function clearRateLimitStore() {
  memoryBuckets.clear();
}
