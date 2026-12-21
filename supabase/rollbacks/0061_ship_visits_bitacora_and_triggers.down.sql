-- ==============================================================================
-- ROLLBACK 0061: REVERTIR BITÁCORA DE VISITAS (`ship_visits`), COBROS,
--                DISPARADORES CONFIGURABLES Y EXCEPCIÓN CONTROLADA PRC
-- ==============================================================================
-- Riesgo de pérdida de datos: ALTO (elimina ship_visits, ship_visit_payments,
-- workflow_trigger_actions, workflow_task_handoffs, ship_visit_id y na_fields).
-- Probado en: 2026-12-04 contra Supabase proyecto App_AlonCar.
-- ==============================================================================

BEGIN;

-- 1. Quitar tablas nuevas de publicación Supabase Realtime
DO $$
DECLARE
  tbl TEXT;
  new_tables TEXT[] := ARRAY[
    'ship_visits',
    'ship_visit_payments',
    'workflow_trigger_actions',
    'workflow_task_handoffs'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY new_tables LOOP
      IF EXISTS (
        SELECT 1
          FROM pg_publication_tables
         WHERE pubname = 'supabase_realtime'
           AND schemaname = 'public'
           AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;

-- 2. Limpiar alertas, requisitos, plantilla OT.ABC, rol y backfill de prueba
DELETE FROM public.compliance_alerts
 WHERE requirement_id IN (
   SELECT id FROM public.data_requirements
    WHERE code IN (
      'REQ_BARCO_REASIGNAR_JEFE_OBRA',
      'REQ_BARCO_APERTURA_OBRAS_JORGE',
      'REQ_BARCO_TRAMITES_MARIA_JOSE',
      'REQ_BARCO_CONSULTA_INA_HUGO',
      'REQ_BARCO_SERVICIO_AMARRE_JO',
      'REQ_TERCEROS_PROVEEDOR_PENDIENTE_MARIA_JOSE',
      'REQ_BARCO_DATOS_INCOMPLETOS_MARIA_JOSE'
    )
 )
 OR entity_type = 'ship_visits';

DELETE FROM public.data_requirements
 WHERE code IN (
   'REQ_BARCO_REASIGNAR_JEFE_OBRA',
   'REQ_BARCO_APERTURA_OBRAS_JORGE',
   'REQ_BARCO_TRAMITES_MARIA_JOSE',
   'REQ_BARCO_CONSULTA_INA_HUGO',
   'REQ_BARCO_SERVICIO_AMARRE_JO',
   'REQ_TERCEROS_PROVEEDOR_PENDIENTE_MARIA_JOSE',
   'REQ_BARCO_DATOS_INCOMPLETOS_MARIA_JOSE'
 );

UPDATE public.data_requirements
   SET trigger_event = 'ENTRADA_A_VARADERO',
       updated_at = now()
 WHERE code IN ('REQ_BARCO_ANGUILERA_VARADERO', 'REQ_BARCO_INFORME_PINTURA');

DELETE FROM public.ot_templates
 WHERE upper(trim(name)) = 'INSPECCIONES - INGENIERÍA';

UPDATE public.workers
   SET status = 'INACTIVO'
 WHERE upper(trim(name)) = 'INGENIEROS NAVALES ASOCIADOS';

UPDATE public.organization_roles
   SET role_title = 'Jefe de Obra Naval',
       notes = NULL,
       updated_at = now()
 WHERE role_key = 'JEFE_OBRA_MARTIN_OBREGOZO';

DELETE FROM public.ship_stays
 WHERE registered_by = 'Migración 0061';

UPDATE public.ships
   SET current_location = 'VARADERO'
 WHERE id IN (
   'efe883c7-8324-488a-b51e-69bb1326226f',
   '1622e1d9-a63a-42b7-993d-d941ba5c89f4',
   'a0e11f5e-8d2d-4e85-824f-22e748c02734',
   '200968c5-4a68-4c41-9cce-f85601e7eb20'
 )
   AND current_location IS DISTINCT FROM 'VARADERO';

-- 3. Restaurar RPC issue_contractor_prc de 15 parámetros y constraints originales
DROP FUNCTION IF EXISTS public.issue_contractor_prc(
  TEXT, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, DATE, UUID, TEXT, TEXT, TEXT, BOOLEAN
);

CREATE OR REPLACE FUNCTION public.issue_contractor_prc(
  p_contractor_name TEXT,
  p_contractor_worker_id UUID DEFAULT NULL,
  p_ship_id UUID DEFAULT NULL,
  p_work_order_id UUID DEFAULT NULL,
  p_work_item_id UUID DEFAULT NULL,
  p_third_party_service_id UUID DEFAULT NULL,
  p_description TEXT DEFAULT '',
  p_amount_ars NUMERIC DEFAULT 0,
  p_amount_usd NUMERIC DEFAULT 0,
  p_exchange_rate NUMERIC DEFAULT NULL,
  p_issue_date DATE DEFAULT NULL,
  p_parent_prc_id UUID DEFAULT NULL,
  p_source_module TEXT DEFAULT 'TERCEROS_PRC',
  p_observations TEXT DEFAULT NULL,
  p_created_by TEXT DEFAULT NULL
)
RETURNS public.contractor_prc_registry
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_name TEXT := trim(coalesce(p_contractor_name, ''));
  v_admin_center TEXT;
  v_parent_num INTEGER := NULL;
  v_seq_last INTEGER;
  v_seq_called BOOLEAN;
  v_max_used INTEGER;
  v_issue_date DATE;
  v_row public.contractor_prc_registry;
BEGIN
  IF length(v_clean_name) = 0 THEN
    RAISE EXCEPTION 'El nombre del contratista es obligatorio para emitir un PRC.';
  END IF;
  IF p_contractor_worker_id IS NOT NULL THEN
    SELECT upper(coalesce(admin_center, '')) INTO v_admin_center FROM public.workers WHERE id = p_contractor_worker_id;
    IF v_admin_center = 'ASTILLERO' THEN
      RAISE EXCEPTION 'Los presupuestos (PRC) aplican únicamente a contratistas trabajando dentro del astillero, no a personal propio de ASTILLERO.';
    END IF;
  END IF;
  IF p_parent_prc_id IS NOT NULL THEN
    SELECT prc_number INTO v_parent_num FROM public.contractor_prc_registry WHERE id = p_parent_prc_id;
    IF v_parent_num IS NULL THEN
      RAISE EXCEPTION 'No se encontró el PRC padre (%) para vincular el adicional.', p_parent_prc_id;
    END IF;
  END IF;
  SELECT last_value, is_called INTO v_seq_last, v_seq_called FROM public.contractor_prc_number_seq;
  SELECT max(prc_number) INTO v_max_used FROM public.contractor_prc_registry;
  IF v_max_used IS NOT NULL AND (v_max_used >= v_seq_last OR NOT coalesce(v_seq_called, false)) THEN
    PERFORM setval('public.contractor_prc_number_seq', GREATEST(1999, v_max_used), true);
  END IF;
  v_issue_date := coalesce(p_issue_date, (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::DATE);
  INSERT INTO public.contractor_prc_registry (
    issue_date, contractor_worker_id, contractor_name, ship_id, work_order_id, work_item_id,
    third_party_service_id, description, amount_ars, amount_usd, exchange_rate, status,
    parent_prc_id, parent_prc_number, source_module, observations, created_by
  )
  VALUES (
    v_issue_date, p_contractor_worker_id, v_clean_name, p_ship_id, p_work_order_id, p_work_item_id,
    p_third_party_service_id, coalesce(trim(p_description), ''), coalesce(p_amount_ars, 0), p_amount_usd,
    p_exchange_rate, 'ACTIVO', p_parent_prc_id, v_parent_num,
    coalesce(nullif(trim(p_source_module), ''), 'TERCEROS_PRC'),
    nullif(trim(coalesce(p_observations, '')), ''), nullif(trim(coalesce(p_created_by, '')), '')
  )
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.issue_contractor_prc(
  TEXT, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, DATE, UUID, TEXT, TEXT, TEXT
) TO anon, authenticated, service_role;

ALTER TABLE public.contractor_prc_registry
  DROP CONSTRAINT IF EXISTS chk_prc_contractor_required,
  DROP CONSTRAINT IF EXISTS contractor_prc_registry_source_module_check;
ALTER TABLE public.contractor_prc_registry
  ADD CONSTRAINT contractor_prc_registry_contractor_name_check CHECK (length(trim(contractor_name)) > 0),
  ADD CONSTRAINT contractor_prc_registry_source_module_check CHECK (source_module IN ('TERCEROS_PRC', 'TERCEROS_FILAS', 'OT_UNIFICADO', 'MANUAL'));
UPDATE public.contractor_prc_registry SET contractor_name = 'PENDIENTE' WHERE contractor_name IS NULL;
ALTER TABLE public.contractor_prc_registry
  ALTER COLUMN contractor_name SET NOT NULL,
  DROP COLUMN IF EXISTS is_contractor_pending;

ALTER TABLE public.third_party_services
  DROP CONSTRAINT IF EXISTS chk_third_party_contractor_required;
UPDATE public.third_party_services SET contractor_name = 'PENDIENTE' WHERE contractor_name IS NULL;
ALTER TABLE public.third_party_services
  ALTER COLUMN contractor_name SET NOT NULL,
  DROP COLUMN IF EXISTS is_contractor_pending;

-- 4. Restaurar índices de work_orders, quitar FKs/columnas y tablas nuevas
DROP INDEX IF EXISTS public.uq_work_orders_active_title_per_visit;
DROP INDEX IF EXISTS public.uq_work_orders_active_title_without_visit;
DROP INDEX IF EXISTS public.idx_work_orders_visit_id;
CREATE UNIQUE INDEX IF NOT EXISTS work_orders_unique_active_title_per_ship
  ON public.work_orders (ship_id, UPPER(TRIM(title)))
  WHERE merged_into_wo_id IS NULL AND status <> 'Unificada';
ALTER TABLE public.work_orders DROP COLUMN IF EXISTS ship_visit_id;

DROP INDEX IF EXISTS public.uq_ship_stays_one_open_per_ship;
DROP INDEX IF EXISTS public.idx_ship_stays_visit_id;
ALTER TABLE public.ship_stays DROP COLUMN IF EXISTS ship_visit_id;

DROP INDEX IF EXISTS public.idx_ship_documents_visit_id;
ALTER TABLE public.ship_documents
  DROP COLUMN IF EXISTS notes,
  DROP COLUMN IF EXISTS ship_visit_id;

ALTER TABLE public.ships DROP COLUMN IF EXISTS na_fields;
ALTER TABLE public.owners DROP COLUMN IF EXISTS na_fields;

DROP TABLE IF EXISTS public.workflow_task_handoffs;
DROP TABLE IF EXISTS public.workflow_trigger_actions;
DROP TABLE IF EXISTS public.ship_visit_payments;
DROP TABLE IF EXISTS public.ship_visits;

DROP FUNCTION IF EXISTS public.trg_set_updated_at_ship_visits();

COMMIT;

NOTIFY pgrst, 'reload schema';
