-- ==============================================================================
-- ROLLBACK 0065: REVERTIR PRUEBAS NEUMÁTICAS / HIDRÁULICAS EN OT TANQUES
-- ==============================================================================

BEGIN;

DELETE FROM public.compliance_alerts
 WHERE requirement_id IN (
   SELECT id FROM public.data_requirements WHERE code = 'REQ_OT_TANQUES_PRUEBA_NEUM_HIDR_JO'
 );

DELETE FROM public.workflow_trigger_actions
 WHERE action_code = 'ACT_OT_TANQUES_PRESSURE_TEST';

DELETE FROM public.data_requirements
 WHERE code = 'REQ_OT_TANQUES_PRUEBA_NEUM_HIDR_JO';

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
    'CUSTOM_TASK'
  ));

DROP INDEX IF EXISTS public.idx_work_orders_tank_test_pending;

ALTER TABLE public.work_orders
  DROP CONSTRAINT IF EXISTS chk_work_orders_tank_test_status;

ALTER TABLE public.work_orders
  DROP COLUMN IF EXISTS tank_test_notes,
  DROP COLUMN IF EXISTS tank_test_answered_by,
  DROP COLUMN IF EXISTS tank_test_answered_at,
  DROP COLUMN IF EXISTS tank_test_results,
  DROP COLUMN IF EXISTS tank_test_status;

COMMIT;

NOTIFY pgrst, 'reload schema';
