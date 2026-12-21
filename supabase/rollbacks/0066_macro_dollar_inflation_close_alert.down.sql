-- ROLLBACK 0066: revertir alerta Admin Dólar/Inflación pre-cierre de quincena

BEGIN;

DELETE FROM public.compliance_alerts
 WHERE requirement_id IN (SELECT id FROM public.data_requirements WHERE code = 'REQ_MACRO_DOLAR_INFLACION_ADMIN');

DELETE FROM public.data_requirements WHERE code = 'REQ_MACRO_DOLAR_INFLACION_ADMIN';

COMMIT;

NOTIFY pgrst, 'reload schema';
