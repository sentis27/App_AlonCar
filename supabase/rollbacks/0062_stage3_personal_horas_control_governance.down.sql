-- ==============================================================================
-- ROLLBACK 0062: REVERTIR GOBERNANZA ETAPA 3
-- ==============================================================================

BEGIN;

DELETE FROM public.data_requirements
 WHERE code IN (
   'REQ_PERSONAL_ALTA_RELOJ_SABRINA',
   'REQ_PERSONAL_ALTA_VALOR_HUGO',
   'REQ_PERSONAL_BAJA_RELOJ_SABRINA',
   'REQ_PERSONAL_CONTRATO_VACIO_MJ',
   'REQ_PERSONAL_DNI_FALTANTE_MJ',
   'REQ_TARIFARIO_MES_NUEVO_MJ',
   'REQ_TARIFARIO_CERO_MJ',
   'REQ_TARIFARIO_CERO_ADMIN_3D',
   'REQ_RELOJ_ARCHIVO_0830',
   'REQ_RELOJ_HORAS_PENDIENTES',
   'REQ_RELOJ_DIFERENCIA_HORAS',
   'REQ_RELOJ_AUSENCIA',
   'REQ_RELOJ_ENTRADA_TARDIA',
   'REQ_HORAS_REVISION_R',
   'REQ_HORAS_SIN_OT',
   'REQ_HORAS_SIN_PRC',
   'REQ_CONTROL_GASTOS_FRENO_CIERRE',
   'REQ_CONTROL_GASTOS_ACLARACION',
   'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA'
 );

DELETE FROM public.organization_roles
 WHERE role_key = 'ENCARGADA_HORAS_RELOJ';

DROP TABLE IF EXISTS public.cost_control_clarifications CASCADE;
DROP TABLE IF EXISTS public.facial_clock_records CASCADE;
DROP TABLE IF EXISTS public.facial_clock_uploads CASCADE;

ALTER TABLE public.contractor_settlement_closures
  DROP COLUMN IF EXISTS post_close_adjusted_by,
  DROP COLUMN IF EXISTS post_close_adjusted_at;

ALTER TABLE public.labor_logs
  DROP COLUMN IF EXISTS review_resolved_at,
  DROP COLUMN IF EXISTS review_resolved_by,
  DROP COLUMN IF EXISTS review_opened_by,
  DROP COLUMN IF EXISTS review_thread;

DROP TRIGGER IF EXISTS trg_workers_prevent_hard_delete ON public.workers;
DROP FUNCTION IF EXISTS public.trg_workers_prevent_hard_delete();

ALTER TABLE public.workers
  DROP COLUMN IF EXISTS dni_not_required,
  DROP COLUMN IF EXISTS inactive_from_date,
  DROP COLUMN IF EXISTS dni;

COMMIT;

NOTIFY pgrst, 'reload schema';
