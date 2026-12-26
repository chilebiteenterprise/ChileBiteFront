import { createClient } from '@supabase/supabase-js';
import {
  CHILEBITE_PLANS,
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

export const GET = async ({ request }) => {
  try {
    const authHeader =
      request.headers.get('Authorization') ||
      request.headers.get('X-Supabase-Auth');

    if (!authHeader) {
      return new Response(
        JSON.stringify({
          ai_pro: { active: false },
          locale_pro: { active: false },
          plans: CHILEBITE_PLANS,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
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
        JSON.stringify({
          ai_pro: { active: false },
          locale_pro: { active: false },
          plans: CHILEBITE_PLANS,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const rawSubs = user.user_metadata?.chilebite_subscriptions || {};
    const aiRecord = rawSubs.ai_pro || null;
    const localeRecord = rawSubs.locale_pro || null;

    const aiActive = verifySubscriptionRecord(user.id, aiRecord);
    const localeActive = verifySubscriptionRecord(user.id, localeRecord);

    const headers = { 'Content-Type': 'application/json' };
    const consent = getEffectiveConsent(request.headers.get('cookie') || '');
    if (consent.functional) {
      const tier = computeSubTier({ aiActive, localeActive });
      const isHttps = (() => {
        try {
          return new URL(request.url).protocol === 'https:';
        } catch {
          return false;
        }
      })();
      headers['Set-Cookie'] = buildSetCookieHeader(COOKIE_NAMES.SUB_TIER, tier, {
        maxAge: COOKIE_MAX_AGE.SUB_TIER,
        secure: isHttps,
      });
    }

    return new Response(
      JSON.stringify({
        ai_pro: {
          active: aiActive,
          record: aiActive ? aiRecord : null,
        },
        locale_pro: {
          active: localeActive,
          record: localeActive ? localeRecord : null,
        },
        userLocale: user.user_metadata?.chilebite_user_locale || null,
        plans: CHILEBITE_PLANS,
      }),
      { status: 200, headers }
    );
  } catch (err) {
    console.error('[Payment Status Error]:', err);
    return new Response(
      JSON.stringify({
        ai_pro: { active: false },
        locale_pro: { active: false },
        plans: CHILEBITE_PLANS,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

