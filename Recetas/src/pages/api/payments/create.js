import { createClient } from '@supabase/supabase-js';
import {
  CHILEBITE_PLANS,
  createWebpayTransaction,
} from '@/lib/webpayService';

export const prerender = false;

export const POST = async ({ request, url }) => {
  try {
    const authHeader =
      request.headers.get('Authorization') ||
      request.headers.get('X-Supabase-Auth');

    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Debes iniciar sesión para suscribirte.' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const token = authHeader.replace(/^Bearer\s+/i, '');
    const supabaseUrl =
      import.meta.env.PUBLIC_SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL;
    const supabaseKey =
      import.meta.env.PUBLIC_SUPABASE_ANON_KEY ||
      process.env.PUBLIC_SUPABASE_ANON_KEY;

    const supabaseServer = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const {
      data: { user },
      error: authError,
    } = await supabaseServer.auth.getUser(token);

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Sesión inválida o expirada.' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const body = await request.json().catch(() => ({}));
    const planId = body.planId;
    const plan = CHILEBITE_PLANS[planId];

    if (!plan) {
      return new Response(
        JSON.stringify({
          error: 'Plan de suscripción no válido. Usa "ai_pro" o "locale_pro".',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // buy_order en Transbank admite máximo 26 caracteres alfanuméricos/guiones
    const prefix = planId === 'ai_pro' ? 'CBAI' : 'CBLC';
    const timePart = Date.now().toString(36).toUpperCase();
    const randPart = Math.random().toString(36).slice(2, 6).toUpperCase();
    const buyOrder = `${prefix}-${timePart}-${randPart}`.slice(0, 26);

    // session_id en Transbank admite máximo 61 caracteres (UUID 36 + ':' + planId <= 47 chars)
    const sessionId = `${user.id}:${planId}`.slice(0, 61);

    const serverOrigin = `${url.protocol}//${url.host}`;
    const configuredSite =
      import.meta.env?.PUBLIC_SITE_URL || process.env.PUBLIC_SITE_URL || '';
    const ALLOWED_ORIGINS = new Set([
      'https://chilebite.cl',
      'https://www.chilebite.cl',
      'http://localhost:4321',
      'http://127.0.0.1:4321',
      serverOrigin,
    ]);
    if (configuredSite) {
      try {
        ALLOWED_ORIGINS.add(new URL(configuredSite).origin);
      } catch {
        // ignore invalid site url
      }
    }

    let origin = serverOrigin;
    const candidateOrigin = body.returnOrigin || request.headers.get('origin') || '';
    if (candidateOrigin) {
      try {
        const parsedOrigin = new URL(candidateOrigin).origin;
        if (ALLOWED_ORIGINS.has(parsedOrigin)) {
          origin = parsedOrigin;
        }
      } catch {
        // untrusted or malformed origin falls back to serverOrigin
      }
    }

    const returnUrl = `${origin.replace(/\/$/, '')}/pagos/retorno?plan=${encodeURIComponent(
      planId
    )}`;

    const webpayTx = await createWebpayTransaction({
      buyOrder,
      sessionId,
      amount: plan.amount,
      returnUrl,
    });

    return new Response(
      JSON.stringify({
        token: webpayTx.token,
        url: webpayTx.url,
        buyOrder,
        amount: plan.amount,
        plan,
        environment: webpayTx.environment,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('[Webpay Create Error]:', err);
    return new Response(
      JSON.stringify({
        error: err.message || 'No se pudo iniciar la transacción con Webpay.',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

