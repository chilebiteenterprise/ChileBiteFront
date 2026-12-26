import { createClient } from '@supabase/supabase-js';
import {
  CHILEBITE_PLANS,
  commitWebpayTransaction,
  signSubscriptionRecord,
  verifySubscriptionRecord,
} from '@/lib/webpayService';
import {
  COOKIE_NAMES,
  COOKIE_MAX_AGE,
  buildSetCookieHeader,
  computeSubTier,
  getEffectiveConsent,
} from '@/lib/cookies';

export const prerender = false;

export const POST = async ({ request }) => {
  try {
    const authHeader =
      request.headers.get('Authorization') ||
      request.headers.get('X-Supabase-Auth');

    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Sesión requerida para confirmar el pago.' }),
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
    const { token_ws: tokenWs, tbk_token: tbkToken, planId: fallbackPlan } = body;

    // Caso 1: El usuario anuló voluntariamente el pago en el portal Webpay
    if (tbkToken && !tokenWs) {
      return new Response(
        JSON.stringify({
          approved: false,
          aborted: true,
          status: 'ABORTED',
          message:
            'El pago fue anulado en el portal de Webpay antes de completarse. No se realizó ningún cargo.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (!tokenWs) {
      return new Response(
        JSON.stringify({ error: 'Falta el parámetro token_ws de Webpay.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Confirmar la transacción directamente con Transbank (webpay3gint / webpay3g)
    const txResult = await commitWebpayTransaction(tokenWs);

    // Extraer usuario y plan desde session_id ("<userId>:<planId>")
    const [sessionUserId, sessionPlanId] = (txResult.session_id || '').split(':');

    if (sessionUserId && sessionUserId !== user.id) {
      return new Response(
        JSON.stringify({
          error: 'Esta transacción pertenece a otra cuenta de usuario.',
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const inferredPlanId =
      sessionPlanId ||
      (txResult.buy_order?.startsWith('CBLC-') ? 'locale_pro' : null) ||
      fallbackPlan ||
      'ai_pro';

    const plan = CHILEBITE_PLANS[inferredPlanId] || CHILEBITE_PLANS.ai_pro;
    const isApproved =
      txResult.response_code === 0 && txResult.status === 'AUTHORIZED';

    if (!isApproved) {
      return new Response(
        JSON.stringify({
          approved: false,
          aborted: false,
          status: txResult.status || 'REJECTED',
          responseCode: txResult.response_code,
          buyOrder: txResult.buy_order,
          amount: txResult.amount,
          cardNumber: txResult.card_detail?.card_number || null,
          transactionDate: txResult.transaction_date,
          plan,
          message:
            'La transacción fue rechazada por el banco emisor o Webpay. No se realizaron cargos.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Pago aprobado: calcular vigencia (30 días) y firmar registro criptográfico
    const existingMeta = user.user_metadata || {};
    const existingSubs = existingMeta.chilebite_subscriptions || {};
    const existingPlanSub = existingSubs[plan.id];

    // Idempotencia: si este mismo buy_order ya fue activado, conservar su fecha de expiración
    let startAt = new Date().toISOString();
    let expiresAt;
    if (existingPlanSub && existingPlanSub.buyOrder === txResult.buy_order) {
      startAt = existingPlanSub.startedAt || startAt;
      expiresAt = existingPlanSub.expiresAt;
    } else {
      const exp = new Date();
      exp.setDate(exp.getDate() + (plan.durationDays || 30));
      expiresAt = exp.toISOString();
    }

    const signature = signSubscriptionRecord({
      userId: user.id,
      planId: plan.id,
      buyOrder: txResult.buy_order,
      authorizationCode: String(txResult.authorization_code),
      expiresAt,
    });

    const subscriptionRecord = {
      planId: plan.id,
      planName: plan.name,
      status: 'active',
      amount: txResult.amount,
      currency: 'CLP',
      buyOrder: txResult.buy_order,
      authorizationCode: String(txResult.authorization_code),
      paymentTypeCode: txResult.payment_type_code,
      cardNumber: txResult.card_detail?.card_number || '****',
      transactionDate: txResult.transaction_date || new Date().toISOString(),
      startedAt: startAt,
      expiresAt,
      signature,
    };

    const updatedSubs = {
      ...existingSubs,
      [plan.id]: subscriptionRecord,
    };

    // 1. Guardar en user_metadata del usuario en Supabase Auth
    await supabaseServer.auth.updateUser({
      data: {
        chilebite_subscriptions: updatedSubs,
      },
    });

    // 2. Intentar registrar en la tabla public.subscriptions si ya fue creada en Supabase
    try {
      await supabaseServer.from('subscriptions').upsert(
        {
          user_id: user.id,
          plan_type:
            plan.id === 'locale_pro' ? 'locale_marketplace_pro' : 'user_ai_pro',
          provider: 'webpay3g',
          provider_subscription_id: txResult.buy_order,
          status: 'active',
          current_period_start: startAt,
          current_period_end: expiresAt,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'provider_subscription_id' }
      );
    } catch {
      // Si la tabla opcional aún no se ha migrado en Supabase, user_metadata firmado actúa como fuente primaria
    }

    const responseHeaders = { 'Content-Type': 'application/json' };
    const consent = getEffectiveConsent(request.headers.get('cookie') || '');
    if (consent.functional) {
      const aiActive = verifySubscriptionRecord(user.id, updatedSubs.ai_pro || null);
      const localeActive = verifySubscriptionRecord(user.id, updatedSubs.locale_pro || null);
      const tier = computeSubTier({ aiActive, localeActive });
      const isHttps = (() => {
        try {
          return new URL(request.url).protocol === 'https:';
        } catch {
          return false;
        }
      })();
      responseHeaders['Set-Cookie'] = buildSetCookieHeader(COOKIE_NAMES.SUB_TIER, tier, {
        maxAge: COOKIE_MAX_AGE.SUB_TIER,
        secure: isHttps,
      });
    }

    return new Response(
      JSON.stringify({
        approved: true,
        status: txResult.status,
        responseCode: txResult.response_code,
        buyOrder: txResult.buy_order,
        authorizationCode: txResult.authorization_code,
        paymentTypeCode: txResult.payment_type_code,
        installmentsNumber: txResult.installments_number || 0,
        cardNumber: txResult.card_detail?.card_number || '****',
        amount: txResult.amount,
        transactionDate: txResult.transaction_date,
        plan,
        subscription: subscriptionRecord,
      }),
      { status: 200, headers: responseHeaders }
    );
  } catch (err) {
    console.error('[Webpay Commit Error]:', err);
    return new Response(
      JSON.stringify({
        error:
          err.message ||
          'Ocurrió un error al validar la transacción con Webpay.',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

