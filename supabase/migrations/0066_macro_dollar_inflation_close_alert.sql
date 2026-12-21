-- ==============================================================================
-- 0066: Alerta Admin — falta Dólar / Inflación el día previo al cierre de quincena
-- PLAN-009 · Subetapa 1.2b (bloqueante 2). Idempotente.
-- ==============================================================================

BEGIN;

INSERT INTO public.data_requirements (
  code, module, field_key, name, description,
  trigger_event, trigger_condition, responsible_role,
  default_notice_time, default_notice_frequency, max_attempts, escalation_role, is_active
)
VALUES
  ('REQ_MACRO_DOLAR_INFLACION_ADMIN', 'admin', 'macro_variables',
   'Cargar Dólar / Inflación del Mes antes del cierre de quincena',
   'Es el día previo al cierre de quincena y falta cargar el dólar o la inflación mensual del período; permanece activa hasta cargarlos.',
   'MACRO_FALTANTE_PRE_CIERRE', '{"days_before_close": 1}'::jsonb, 'admin',
   '09:00:00', 'DIARIO', 5, 'admin', true)
ON CONFLICT (code) DO UPDATE
SET
  module = EXCLUDED.module,
  field_key = EXCLUDED.field_key,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  trigger_event = EXCLUDED.trigger_event,
  trigger_condition = EXCLUDED.trigger_condition,
  responsible_role = EXCLUDED.responsible_role,
  escalation_role = EXCLUDED.escalation_role,
  is_active = true,
  updated_at = NOW();

COMMIT;

NOTIFY pgrst, 'reload schema';
