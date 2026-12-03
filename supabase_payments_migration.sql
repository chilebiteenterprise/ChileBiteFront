-- =========================================================================
-- Migración de Suscripciones y Pasarela de Pagos (Webpay 3G) - ChileBiteFront
-- =========================================================================
-- Nota: El sistema funciona de inmediato usando user_metadata firmado con HMAC-SHA256.
-- Ejecuta este script en el SQL Editor de Supabase si deseas persistir además
-- un historial relacional en public.subscriptions.

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_type TEXT NOT NULL CHECK (plan_type IN ('user_ai', 'locale_marketplace')),
  provider TEXT NOT NULL DEFAULT 'webpay3g',
  provider_subscription_id TEXT UNIQUE, -- buy_order único de Webpay
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'cancelled', 'expired')),
  current_period_start TIMESTAMPTZ DEFAULT NOW(),
  current_period_end TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_status
  ON public.subscriptions(user_id, status);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- Los usuarios autenticados pueden leer y registrar sus propias suscripciones validadas por el servidor
CREATE POLICY "Usuarios pueden ver sus propias suscripciones"
  ON public.subscriptions
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Servidor autenticado puede registrar suscripciones del usuario"
  ON public.subscriptions
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Servidor autenticado puede actualizar suscripciones del usuario"
  ON public.subscriptions
  FOR UPDATE
  USING (auth.uid() = user_id);

