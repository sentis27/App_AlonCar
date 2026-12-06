-- ==============================================================================
-- ROLLBACK 0063: REVERTIR GOBERNANZA ETAPA 4
-- ==============================================================================

BEGIN;

DELETE FROM public.workflow_trigger_actions
 WHERE action_code IN (
   'ACT_OT_VARADERO_ESTIMATED_UNDOCK',
   'ACT_SHIP_ZARPE_NOTIFY_JORGE'
 );

DELETE FROM public.data_requirements
 WHERE code IN (
   'REQ_TERCEROS_RMO_RPF_7D_MJ',
   'REQ_TERCEROS_REMITO_SIN_VALOR_7D_MJ',
   'REQ_TERCEROS_PRC_SIN_VALOR_MJ_JORGE',
   'REQ_TERCEROS_PANOL_REMITO_SIN_CARGAR',
   'REQ_BARCO_FECHA_BAJADA_VARADERO_JO',
   'REQ_BARCO_REMITO_PRE_BAJADA_JORGE',
   'REQ_BARCO_ZARPE_CIERRE_JORGE',
   'REQ_REMITO_LISTO_FACTURAR_MJ',
   'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA',
   'REQ_TESORERIA_DEBE_FACTURA_GRACIELA',
   'REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA'
 );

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
    'CUSTOM_TASK'
  ));

DROP INDEX IF EXISTS public.idx_third_party_cc_payments_invoice_status;

ALTER TABLE public.third_party_cc_payments
  DROP COLUMN IF EXISTS work_order_id,
  DROP COLUMN IF EXISTS ship_id,
  DROP COLUMN IF EXISTS invoice_status;

ALTER TABLE public.ship_visit_payments
  DROP COLUMN IF EXISTS installments_total;

DROP INDEX IF EXISTS public.idx_ship_visits_estimated_undock;

ALTER TABLE public.ship_visits
  DROP COLUMN IF EXISTS billing_remito_doc_id,
  DROP COLUMN IF EXISTS estimated_undock_updated_at,
  DROP COLUMN IF EXISTS estimated_undock_updated_by,
  DROP COLUMN IF EXISTS estimated_undock_notes,
  DROP COLUMN IF EXISTS estimated_undock_date;

COMMIT;

NOTIFY pgrst, 'reload schema';
