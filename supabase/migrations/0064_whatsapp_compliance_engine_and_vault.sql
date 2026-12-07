-- ==============================================================================
-- MIGRACIÓN 0064: MOTOR AUTOMÁTICO WHATSAPP (EVOLUTION API v2.3.1), VAULT Y CRON
-- ==============================================================================
-- Propósito:
--   1. Habilitar `pg_net` para invocación HTTP asíncrona desde `pg_cron` hacia la
--      Edge Function `dispatch-compliance-alerts`.
--   2. Ampliar `compliance_alerts` (`escalation_count`, `silence_reason`,
--      `last_escalation_sent_at`) y `compliance_notice_logs` (`notice_kind`,
--      `execution_mode`, `batch_id`, `cycle_number`) con constraints e índices.
--   3. Crear función ART (`America/Argentina/Buenos_Aires`) + trigger BEFORE INSERT
--      para heredar defaults de `data_requirements` y calcular
--      `next_notice_scheduled_at`, más backfill de las alertas PENDIENTE activas.
--   4. Habilitar RLS homogéneo + publicación Realtime para `compliance_notice_logs`.
--   5. Sembrar `system_settings` (`compliance_whatsapp_config`) sin credenciales.
--   6. Crear RPCs `SECURITY DEFINER` sobre `vault.secrets` / `vault.decrypted_secrets`
--      y programar el job horario `compliance_whatsapp_dispatch_hourly` en `pg_cron`.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pg_net;

BEGIN;

-- 1. Ampliación de `public.compliance_alerts`
ALTER TABLE public.compliance_alerts
  ADD COLUMN IF NOT EXISTS escalation_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS silence_reason TEXT,
  ADD COLUMN IF NOT EXISTS last_escalation_sent_at TIMESTAMPTZ;

-- 2. Ampliación de `public.compliance_notice_logs`
ALTER TABLE public.compliance_notice_logs
  ADD COLUMN IF NOT EXISTS notice_kind TEXT NOT NULL DEFAULT 'REMINDER',
  ADD COLUMN IF NOT EXISTS execution_mode TEXT NOT NULL DEFAULT 'LIVE',
  ADD COLUMN IF NOT EXISTS batch_id UUID,
  ADD COLUMN IF NOT EXISTS cycle_number INTEGER NOT NULL DEFAULT 1;

ALTER TABLE public.compliance_notice_logs
  DROP CONSTRAINT IF EXISTS chk_compliance_notice_logs_kind;
ALTER TABLE public.compliance_notice_logs
  ADD CONSTRAINT chk_compliance_notice_logs_kind
  CHECK (notice_kind IN ('REMINDER', 'ESCALATION_ADMIN', 'ADMIN_CYCLE_REMINDER', 'TEST'));

ALTER TABLE public.compliance_notice_logs
  DROP CONSTRAINT IF EXISTS chk_compliance_notice_logs_mode;
ALTER TABLE public.compliance_notice_logs
  ADD CONSTRAINT chk_compliance_notice_logs_mode
  CHECK (execution_mode IN ('DRY_RUN', 'TEST_PHONE', 'LIVE'));

CREATE INDEX IF NOT EXISTS idx_notice_logs_sent_at
  ON public.compliance_notice_logs (sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_notice_logs_batch
  ON public.compliance_notice_logs (batch_id)
  WHERE batch_id IS NOT NULL;

-- 3. Cálculo horario inicial en ART (America/Argentina/Buenos_Aires, UTC-3)
CREATE OR REPLACE FUNCTION public.compute_initial_next_notice_at(
  p_notice_time TIME DEFAULT '09:00:00',
  p_now TIMESTAMPTZ DEFAULT now()
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_local TIMESTAMP;
  v_date DATE;
  v_time TIME;
BEGIN
  v_local := p_now AT TIME ZONE 'America/Argentina/Buenos_Aires';
  v_date := v_local::date;
  v_time := COALESCE(p_notice_time, TIME '09:00:00');

  IF v_time < TIME '08:00:00' THEN
    v_time := TIME '08:00:00';
  ELSIF v_time > TIME '18:00:00' THEN
    v_time := TIME '18:00:00';
  END IF;

  IF EXTRACT(ISODOW FROM v_date) IN (1, 2, 3, 4, 5) AND v_local::time >= TIME '18:00:00' THEN
    v_date := v_date + 1;
  END IF;

  WHILE EXTRACT(ISODOW FROM v_date) IN (6, 7) LOOP
    v_date := v_date + 1;
  END LOOP;

  RETURN (v_date + v_time) AT TIME ZONE 'America/Argentina/Buenos_Aires';
END;
$$;

-- 4. Trigger BEFORE INSERT: hereda parámetros de `data_requirements` y agenda primer envío
CREATE OR REPLACE FUNCTION public.trg_compliance_alerts_inherit_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_req RECORD;
BEGIN
  SELECT default_notice_time, default_notice_frequency, max_attempts, default_phone
    INTO v_req
    FROM public.data_requirements
   WHERE id = NEW.requirement_id;

  IF FOUND THEN
    IF (NEW.notice_time IS NULL OR NEW.notice_time = TIME '09:00:00') AND v_req.default_notice_time IS NOT NULL THEN
      NEW.notice_time := v_req.default_notice_time;
    END IF;
    IF (NEW.notice_frequency IS NULL OR NEW.notice_frequency = 'DIARIO') AND v_req.default_notice_frequency IS NOT NULL THEN
      NEW.notice_frequency := v_req.default_notice_frequency;
    END IF;
    IF (NEW.max_attempts IS NULL OR NEW.max_attempts = 5) AND v_req.max_attempts IS NOT NULL THEN
      NEW.max_attempts := v_req.max_attempts;
    END IF;
    IF NULLIF(trim(coalesce(NEW.recipient_phone, '')), '') IS NULL
       AND NULLIF(trim(coalesce(v_req.default_phone, '')), '') IS NOT NULL THEN
      NEW.recipient_phone := v_req.default_phone;
    END IF;
  END IF;

  IF NEW.next_notice_scheduled_at IS NULL AND COALESCE(NEW.status, 'PENDIENTE') = 'PENDIENTE' THEN
    NEW.next_notice_scheduled_at := public.compute_initial_next_notice_at(
      NEW.notice_time,
      COALESCE(NEW.created_at, now())
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_compliance_alerts_inherit_defaults ON public.compliance_alerts;
CREATE TRIGGER trg_compliance_alerts_inherit_defaults
  BEFORE INSERT ON public.compliance_alerts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_compliance_alerts_inherit_defaults();

-- 5. Backfill idempotente de alertas PENDIENTE existentes
UPDATE public.compliance_alerts ca
   SET notice_time = CASE
         WHEN (ca.notice_time IS NULL OR ca.notice_time = TIME '09:00:00')
              AND COALESCE(ca.notices_sent_count, 0) = 0
              AND dr.default_notice_time IS NOT NULL
           THEN dr.default_notice_time
         ELSE ca.notice_time
       END,
       notice_frequency = CASE
         WHEN (ca.notice_frequency IS NULL OR ca.notice_frequency = 'DIARIO')
              AND COALESCE(ca.notices_sent_count, 0) = 0
              AND dr.default_notice_frequency IS NOT NULL
           THEN dr.default_notice_frequency
         ELSE ca.notice_frequency
       END,
       max_attempts = CASE
         WHEN (ca.max_attempts IS NULL OR ca.max_attempts = 5)
              AND COALESCE(ca.notices_sent_count, 0) = 0
              AND dr.max_attempts IS NOT NULL
           THEN dr.max_attempts
         ELSE ca.max_attempts
       END,
       recipient_phone = CASE
         WHEN NULLIF(trim(coalesce(ca.recipient_phone, '')), '') IS NULL
              AND NULLIF(trim(coalesce(dr.default_phone, '')), '') IS NOT NULL
           THEN dr.default_phone
         ELSE ca.recipient_phone
       END,
       next_notice_scheduled_at = CASE
         WHEN ca.next_notice_scheduled_at IS NULL
           THEN public.compute_initial_next_notice_at(
             COALESCE(dr.default_notice_time, ca.notice_time),
             now()
           )
         ELSE ca.next_notice_scheduled_at
       END,
       updated_at = now()
  FROM public.data_requirements dr
 WHERE ca.requirement_id = dr.id
   AND ca.status = 'PENDIENTE';

-- 6. RLS, Grants y Realtime homogéneos con el chasis ERP
ALTER TABLE public.data_requirements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lectura total data_requirements" ON public.data_requirements;
CREATE POLICY "Lectura total data_requirements" ON public.data_requirements FOR SELECT USING (true);
DROP POLICY IF EXISTS "Escritura total data_requirements" ON public.data_requirements;
CREATE POLICY "Escritura total data_requirements" ON public.data_requirements FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON public.data_requirements TO anon, authenticated, service_role;

ALTER TABLE public.compliance_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lectura total compliance_alerts" ON public.compliance_alerts;
CREATE POLICY "Lectura total compliance_alerts" ON public.compliance_alerts FOR SELECT USING (true);
DROP POLICY IF EXISTS "Escritura total compliance_alerts" ON public.compliance_alerts;
CREATE POLICY "Escritura total compliance_alerts" ON public.compliance_alerts FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON public.compliance_alerts TO anon, authenticated, service_role;

ALTER TABLE public.compliance_notice_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lectura total compliance_notice_logs" ON public.compliance_notice_logs;
CREATE POLICY "Lectura total compliance_notice_logs" ON public.compliance_notice_logs FOR SELECT USING (true);
DROP POLICY IF EXISTS "Escritura total compliance_notice_logs" ON public.compliance_notice_logs;
CREATE POLICY "Escritura total compliance_notice_logs" ON public.compliance_notice_logs FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON public.compliance_notice_logs TO anon, authenticated, service_role;

DO $$
DECLARE
  tbl TEXT;
  target_tables TEXT[] := ARRAY['data_requirements', 'compliance_alerts', 'compliance_notice_logs'];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY target_tables LOOP
      IF NOT EXISTS (
        SELECT 1
          FROM pg_publication_tables
         WHERE pubname = 'supabase_realtime'
           AND schemaname = 'public'
           AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;

-- 7. Configuración no-secreta en `public.system_settings` (arranque seguro en DRY_RUN)
INSERT INTO public.system_settings (key, value, updated_by, updated_at)
VALUES (
  'compliance_whatsapp_config',
  jsonb_build_object(
    'enabled', false,
    'mode', 'DRY_RUN',
    'evolution_base_url', '',
    'evolution_instance_name', 'OnliwAI Oficial',
    'test_phone', '',
    'admin_escalation_role_key', 'SUPERVISOR_COMPRAS',
    'admin_fallback_phone', '',
    'window_start_art', '08:00',
    'window_end_art', '18:00',
    'allowed_weekdays', jsonb_build_array(1, 2, 3, 4, 5),
    'cron_interval_minutes', 60,
    'group_messages_by_recipient', true,
    'supabase_functions_base_url', 'https://rlisvmlqlgvpofoqzvjf.supabase.co'
  ),
  'Migración 0064',
  now()
)
ON CONFLICT (key) DO NOTHING;

-- 8. RPCs Vault para credenciales Zero Trust (jamás exponen plaintext al cliente)
CREATE OR REPLACE FUNCTION public.set_evolution_api_secret(
  p_api_key TEXT,
  p_actor TEXT DEFAULT 'Administrador'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, extensions, auth
AS $$
DECLARE
  v_clean TEXT := trim(coalesce(p_api_key, ''));
  v_existing_id UUID;
  v_masked TEXT;
  v_actor TEXT := coalesce(nullif(trim(coalesce(p_actor, '')), ''), 'Administrador');
BEGIN
  IF auth.uid() IS NULL
     AND COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     AND session_user <> 'postgres' THEN
    RAISE EXCEPTION 'Requiere sesión autenticada de Administrador (Supabase Auth) para guardar la API Key en Vault.'
      USING ERRCODE = '42501';
  END IF;

  IF length(v_clean) < 6 THEN
    RAISE EXCEPTION 'La API Key de Evolution API debe tener al menos 6 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_existing_id
    FROM vault.secrets
   WHERE name = 'evolution_api_key'
   LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    PERFORM vault.update_secret(
      v_existing_id,
      v_clean,
      'evolution_api_key',
      'Evolution API Key v2.3.1 (actualizado por ' || v_actor || ')'
    );
  ELSE
    PERFORM vault.create_secret(
      v_clean,
      'evolution_api_key',
      'Evolution API Key v2.3.1 (creado por ' || v_actor || ')'
    );
  END IF;

  v_masked := CASE
    WHEN length(v_clean) >= 8 THEN '••••' || right(v_clean, 4)
    ELSE '••••'
  END;

  RETURN jsonb_build_object(
    'configured', true,
    'masked_hint', v_masked,
    'updated_at', now(),
    'updated_by', v_actor
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_evolution_api_secret(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_evolution_api_secret(TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_evolution_api_secret_status()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_row RECORD;
  v_masked TEXT := NULL;
BEGIN
  SELECT decrypted_secret, updated_at
    INTO v_row
    FROM vault.decrypted_secrets
   WHERE name = 'evolution_api_key'
   LIMIT 1;

  IF NOT FOUND OR NULLIF(trim(coalesce(v_row.decrypted_secret, '')), '') IS NULL THEN
    RETURN jsonb_build_object(
      'configured', false,
      'masked_hint', NULL,
      'updated_at', NULL
    );
  END IF;

  v_masked := CASE
    WHEN length(trim(v_row.decrypted_secret)) >= 8 THEN '••••' || right(trim(v_row.decrypted_secret), 4)
    ELSE '••••'
  END;

  RETURN jsonb_build_object(
    'configured', true,
    'masked_hint', v_masked,
    'updated_at', v_row.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_evolution_api_secret_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_evolution_api_secret_status() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_evolution_api_secret_internal()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_secret TEXT;
BEGIN
  SELECT decrypted_secret
    INTO v_secret
    FROM vault.decrypted_secrets
   WHERE name = 'evolution_api_key'
   LIMIT 1;
  RETURN v_secret;
END;
$$;

REVOKE ALL ON FUNCTION public.get_evolution_api_secret_internal() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_evolution_api_secret_internal() TO service_role;

CREATE OR REPLACE FUNCTION public.get_compliance_cron_secret_internal()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_secret TEXT;
BEGIN
  SELECT decrypted_secret
    INTO v_secret
    FROM vault.decrypted_secrets
   WHERE name = 'compliance_dispatch_cron_token'
   LIMIT 1;
  RETURN v_secret;
END;
$$;

REVOKE ALL ON FUNCTION public.get_compliance_cron_secret_internal() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_compliance_cron_secret_internal() TO service_role;

-- Sembrar secreto interno para autenticar pg_cron -> Edge Function
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'compliance_dispatch_cron_token') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'compliance_dispatch_cron_token',
      'Token interno compartido entre pg_cron y Edge Function dispatch-compliance-alerts'
    );
  END IF;
END $$;

-- 9. Despachador invocador desde `pg_cron` vía `pg_net`
CREATE OR REPLACE FUNCTION public.invoke_compliance_dispatch_cron()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, net, extensions
AS $$
DECLARE
  v_cfg JSONB;
  v_base_url TEXT;
  v_token TEXT;
  v_request_id BIGINT := NULL;
BEGIN
  SELECT value INTO v_cfg
    FROM public.system_settings
   WHERE key = 'compliance_whatsapp_config'
   LIMIT 1;

  IF v_cfg IS NULL OR NOT COALESCE((v_cfg->>'enabled')::boolean, false) THEN
    RETURN NULL;
  END IF;

  v_base_url := COALESCE(
    NULLIF(trim(coalesce(v_cfg->>'supabase_functions_base_url', '')), ''),
    'https://rlisvmlqlgvpofoqzvjf.supabase.co'
  );

  SELECT decrypted_secret INTO v_token
    FROM vault.decrypted_secrets
   WHERE name = 'compliance_dispatch_cron_token'
   LIMIT 1;

  IF NULLIF(trim(coalesce(v_token, '')), '') IS NULL THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'net'
       AND p.proname = 'http_post'
  ) THEN
    SELECT net.http_post(
      url := rtrim(v_base_url, '/') || '/functions/v1/dispatch-compliance-alerts',
      body := jsonb_build_object('action', 'run_cycle', 'trigger', 'pg_cron'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', v_token
      )
    ) INTO v_request_id;
  END IF;

  RETURN v_request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.invoke_compliance_dispatch_cron() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invoke_compliance_dispatch_cron() TO postgres, service_role;

-- 10. Programación horaria en `pg_cron` (cada 1 hora en punto)
DO $$
DECLARE
  v_jobid BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    FOR v_jobid IN
      SELECT jobid FROM cron.job WHERE jobname = 'compliance_whatsapp_dispatch_hourly'
    LOOP
      PERFORM cron.unschedule(v_jobid);
    END LOOP;

    PERFORM cron.schedule(
      'compliance_whatsapp_dispatch_hourly',
      '0 * * * *',
      $job$SELECT public.invoke_compliance_dispatch_cron();$job$
    );
  END IF;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
