-- ==============================================================================
-- ROLLBACK 0060: REVERTIR GOBERNANZA ETAPA 2 — PAÑOL Y COMPRAS
-- ==============================================================================

BEGIN;

DELETE FROM public.organization_roles
 WHERE role_key IN ('SUPERVISOR_COMPRAS', 'OPERARIO_COMPRAS');

DELETE FROM public.data_requirements
 WHERE code IN (
   'REQ_PANOL_SOLICITUD_BAJA',
   'REQ_PANOL_STOCK_CRITICO',
   'REQ_PANOL_MERMA_STOCK',
   'REQ_PANOL_CILINDRO_RETENCION_PROLONGADA',
   'REQ_PANOL_REPOSICION_GASES',
   'REQ_COMPRAS_PEDIDO_INCOMPLETO',
   'REQ_COMPRAS_DIRECT_SIN_OT',
   'REQ_COMPRAS_ALTA_CATALOGO',
   'REQ_COMPRAS_SE_COMPRA'
 );

ALTER TABLE public.purchase_orders
  DROP COLUMN IF EXISTS se_compra_notified_phone,
  DROP COLUMN IF EXISTS se_compra_notified_to,
  DROP COLUMN IF EXISTS se_compra_notified_at;

COMMIT;

NOTIFY pgrst, 'reload schema';
