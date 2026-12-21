-- ==============================================================================
-- MIGRACIÓN 0065: PRUEBAS NEUMÁTICAS / HIDRÁULICAS EN OT TANQUES Y DISPARADOR
-- ==============================================================================
-- Propósito:
--   1. Agregar columnas de estado y resultados de pruebas neumáticas/hidráulicas
--      (`tank_test_status`, `tank_test_results`, `tank_test_answered_at`,
--       `tank_test_answered_by`, `tank_test_notes`) en `public.work_orders`.
--   2. Crear índice parcial para listar OTs TANQUES con pregunta pendiente.
--   3. Extender constraint `action_type` de `public.workflow_trigger_actions`
--      para incluir `ALERT_YES_NO_TANKS_TEST`.
--   4. Registrar requisito `REQ_OT_TANQUES_PRUEBA_NEUM_HIDR_JO` y acción
--      `ACT_OT_TANQUES_PRESSURE_TEST` sobre `OT_TANQUES_CREATED`.
--   5. Backfill seguro para OTs `TANQUES` activas existentes en `NO_APLICA`.
-- ==============================================================================

BEGIN;

-- 1. Columnas en `public.work_orders`
ALTER TABLE public.work_orders
  ADD COLUMN IF NOT EXISTS tank_test_status TEXT NOT NULL DEFAULT 'NO_APLICA',
  ADD COLUMN IF NOT EXISTS tank_test_results JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tank_test_answered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS tank_test_answered_by TEXT,
  ADD COLUMN IF NOT EXISTS tank_test_notes TEXT;

ALTER TABLE public.work_orders
  DROP CONSTRAINT IF EXISTS chk_work_orders_tank_test_status;

ALTER TABLE public.work_orders
  ADD CONSTRAINT chk_work_orders_tank_test_status
  CHECK (tank_test_status IN ('NO_APLICA', 'PENDIENTE', 'SI', 'NO'));

CREATE INDEX IF NOT EXISTS idx_work_orders_tank_test_pending
  ON public.work_orders (ship_id, ship_visit_id)
  WHERE tank_test_status = 'PENDIENTE';

-- 2. Motor de disparadores: extender CHECK de `action_type`
DO $$
DECLARE
  v_con_name TEXT;
BEGIN
  FOR v_con_name IN
    SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
     WHERE nsp.nspname = 'public'
       AND rel.relname = 'workflow_trigger_actions'
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%action_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.workflow_trigger_actions DROP CONSTRAINT IF EXISTS %I', v_con_name);
  END LOOP;
END $$;

ALTER TABLE public.workflow_trigger_actions
  ADD CONSTRAINT chk_workflow_trigger_actions_action_type
  CHECK (action_type IN (
    'ALERT_REASSIGN_FOREMAN',
    'ALERT_NOTIFY_ROLE',
    'AUTO_CREATE_OT_SERVICIOS',
    'ALERT_YES_NO_INA_PRC',
    'ALERT_YES_NO_MOORING_PRC',
    'ALERT_YES_NO_FILE',
    'ALERT_DATA_COMPLETION',
    'ALERT_COMPLETE_PRC_CONTRACTOR',
    'ALERT_DATE_ESTIMATED_UNDOCK',
    'ALERT_YES_NO_TANKS_TEST',
    'CUSTOM_TASK'
  ));

-- 3. Requisito operativo en `public.data_requirements`
INSERT INTO public.data_requirements (
  code,
  module,
  field_key,
  name,
  description,
  trigger_event,
  trigger_condition,
  responsible_role,
  default_notice_time,
  default_notice_frequency,
  max_attempts,
  escalation_role,
  is_active
)
VALUES (
  'REQ_OT_TANQUES_PRUEBA_NEUM_HIDR_JO',
  'ots',
  'tank_test_status',
  'Pruebas Neumáticas / Hidráulicas en OT TANQUES',
  'Al abrir una OT TANQUES pregunta al Jefe de Obra si se realizaron pruebas neumáticas o hidráulicas y sobre qué tanques del buque.',
  'OT_TANQUES_CREATED',
  '{"ot_title": "TANQUES"}'::jsonb,
  'jefe_obra',
  '09:00:00',
  'DIARIO',
  30,
  'admin',
  true
)
ON CONFLICT (code) DO UPDATE
SET
  module = EXCLUDED.module,
  field_key = EXCLUDED.field_key,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  trigger_event = EXCLUDED.trigger_event,
  trigger_condition = EXCLUDED.trigger_condition,
  responsible_role = EXCLUDED.responsible_role,
  default_notice_time = EXCLUDED.default_notice_time,
  default_notice_frequency = EXCLUDED.default_notice_frequency,
  max_attempts = EXCLUDED.max_attempts,
  escalation_role = EXCLUDED.escalation_role,
  is_active = true,
  updated_at = now();

-- 4. Acción automática en `public.workflow_trigger_actions`
INSERT INTO public.workflow_trigger_actions (
  action_code,
  trigger_event,
  module,
  action_title,
  description,
  action_type,
  assigned_role_key,
  requirement_code,
  is_active,
  is_system,
  sort_order,
  config
)
VALUES (
  'ACT_OT_TANQUES_PRESSURE_TEST',
  'OT_TANQUES_CREATED',
  'ots',
  '¿Se hicieron pruebas neumáticas/hidráulicas en tanques?',
  'Permanece pendiente hasta que el Jefe de Obra responda Sí (eligiendo los tanques cargados del buque) o No. Se archiva en Bitácora.',
  'ALERT_YES_NO_TANKS_TEST',
  'VISIT_ACTIVE_FOREMAN',
  'REQ_OT_TANQUES_PRUEBA_NEUM_HIDR_JO',
  true,
  true,
  10,
  '{"otTitle": "TANQUES", "requireShipTanksForYes": true}'::jsonb
)
ON CONFLICT (action_code) DO UPDATE
SET
  trigger_event = EXCLUDED.trigger_event,
  module = EXCLUDED.module,
  action_title = EXCLUDED.action_title,
  description = EXCLUDED.description,
  action_type = EXCLUDED.action_type,
  assigned_role_key = EXCLUDED.assigned_role_key,
  requirement_code = EXCLUDED.requirement_code,
  is_active = true,
  is_system = EXCLUDED.is_system,
  sort_order = EXCLUDED.sort_order,
  config = EXCLUDED.config,
  updated_at = now();

-- 5. Backfill seguro de OTs TANQUES abiertas existentes
UPDATE public.work_orders
   SET tank_test_status = 'PENDIENTE'
 WHERE merged_into_wo_id IS NULL
   AND status NOT IN ('Cancelada', 'Desestimada', 'Unificada')
   AND UPPER(TRIM(title)) = 'TANQUES'
   AND tank_test_status = 'NO_APLICA';

COMMIT;

NOTIFY pgrst, 'reload schema';
