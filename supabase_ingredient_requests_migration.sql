-- =========================================================================
-- Migración de Demanda de Ingredientes Faltantes (Chef IA) - ChileBiteFront
-- =========================================================================
-- Registra los ingredientes solicitados por usuarios que aún no existen en
-- public.core_ingrediente para priorizar su incorporación en el panel Admin.

CREATE TABLE IF NOT EXISTS public.ingredient_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_normalizado TEXT NOT NULL UNIQUE,
  nombre_ejemplo TEXT NOT NULL,
  total_solicitudes INTEGER NOT NULL DEFAULT 1,
  ultima_consulta TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'agregado', 'descartado')),
  last_requested_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ingredient_requests_estado_total
  ON public.ingredient_requests(estado, total_solicitudes DESC);

ALTER TABLE public.ingredient_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON TABLE public.ingredient_requests TO authenticated;

DROP POLICY IF EXISTS "Usuarios autenticados pueden leer solicitudes de ingredientes" ON public.ingredient_requests;
CREATE POLICY "Usuarios autenticados pueden leer solicitudes de ingredientes"
  ON public.ingredient_requests
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Usuarios autenticados pueden registrar solicitudes de ingredientes" ON public.ingredient_requests;
CREATE POLICY "Usuarios autenticados pueden registrar solicitudes de ingredientes"
  ON public.ingredient_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Usuarios autenticados pueden actualizar solicitudes de ingredientes" ON public.ingredient_requests;
CREATE POLICY "Usuarios autenticados pueden actualizar solicitudes de ingredientes"
  ON public.ingredient_requests
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);
