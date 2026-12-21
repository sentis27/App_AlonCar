# PLAN-009 — Validación, Resguardo de Datos y Unificación a `main`

> **Estado:** `COMPLETADO` · **Rama origen:** `refactor/chasis-core-portable` → **Destino:** `main` (`merge --no-ff` para preservar trazabilidad)

## 1. Objetivo y alcance
Validar técnica y funcionalmente los cambios acumulados en `refactor/chasis-core-portable` (~85 commits, 479 archivos, planes `PLAN-001` a `PLAN-008`, migraciones `0060`–`0065`), resguardar la base de datos y el historial Git, unificar de forma segura en `main` y establecer un flujo de trabajo estable con **ramas cortas**.

**Fuera de alcance en este plan:**
- Implementar nuevas reglas de negocio (se documentan en un backlog durante la revisión y se ejecutan en ramas cortas **después** de unificar `main`, salvo bugs bloqueantes).
- Implementar `PLAN-010` (es borrador de diseño sin código).

## 2. Decisiones de negocio y técnicas confirmadas
- **Supabase verificado (2026-12-20):** Todas las tablas y columnas de `0060` a `0065` (`purchase_orders.se_compra_notified_at`, `ship_visits`, `ship_visit_payments`, `workflow_trigger_actions`, `workflow_task_handoffs`, `workers.dni_not_required/inactive_from_date`, `facial_clock_uploads`, `facial_clock_records`, `cost_control_clarifications`, `third_party_cc_payments.invoice_status`, `compliance_alerts.escalation_count`, `compliance_notice_logs.notice_kind`, `work_orders.tank_test_status`) ya existen y responden `OK` en la BD activa.
- **Reglas de negocio:** Se anotan durante la validación funcional (Subetapa 1.2) y se editan recién en ramas cortas post-unificación.
- **Historial Git:** Merge a `main` con `--no-ff` para conservar trazabilidad completa de `PLAN-001`..`PLAN-008` y commits históricos.
- **Ramas ya integradas:** `fix/supabase-sin-claves-en-codigo` y `refactor/optimizacion-ia` tienen 0 commits adelante de `main` y pueden limpiarse tras el merge.

## 3. Dependencias y restricciones
- Respetar compuerta `SKL-007` en cada subetapa (`check:hygiene`, `lint`, `build`, `test`).
- No hacer `push` a `origin/main` sin confirmación explícita del usuario.
- Tomar backup/snapshot en Supabase y tag Git antes de cualquier merge o limpieza.
- Una subetapa por chat (`SKL-008` §2b).

## 4. Tablero
| Sub | Tareas | Capa | Archivos / Tablas | Por qué en este orden | Criterio de cierre (SKL-007) | Estado `[ ]/[~]/[x]` | Evidencia | Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **1.1** | Tag Git `backup/pre-unificacion-main`, chequeo automático (`check:hygiene`, `lint`, `build`, `test`, `test:smoke`) y lista de hallazgos técnicos | Capa 0–1 | Repo completo, `app/package.json` | Cero riesgo: crea punto de retorno y detecta fallos de compilación, tests o higiene antes de probar pantallas | Tag creado + reporte completo de `hygiene`, `lint`, `build`, `test` y `smoke` (corrigiendo solo roturas técnicas si las hubiera) | `[x]` | Tag `backup/pre-unificacion-main` (`a29f4b0`); `hygiene` OK; `lint` 0 err / 785 warn; `build` OK; `test` 77/455 OK; `test:e2e:self` 3/3 OK; `test:smoke` bloqueado por falta de `app/.env.e2e.local` | N/A (auditoría + doc) |
| **1.2** | Validación funcional guiada por bloques (1: Chasis/Zona 0/Admin/Personal · 2: Barcos/OTs/Tanques-Voz · 3: Pañol/Compras/Horas/Terceros · 4: Gastos/Tesorería/Resumen/WhatsApp/Planos) + registro de backlog de reglas de negocio | Capa 2–4 | Módulos UI y servicios en `app/src/` | Valida el negocio real pantalla por pantalla con el usuario, corrigiendo solo bugs bloqueantes y anotando reglas nuevas para después | Checklist de 4 bloques aprobado por el usuario + lista de reglas de negocio anotada | `[x]` | 4 bloques validados con usuario; test `complianceAlertsValidation.test.js` (`5/5` OK); 7 bloqueantes pre-`main` + backlog registrados en §7 | Pendiente cierre/commit |
| **1.2b** | Corrección de bloqueantes críticos detectados en 1.2 (Inflación `0`, recálculo/alerta Dólar-Tarifario, formato/DNI Personal, Locación Buques→Estadía, bloqueo `Pendiente Remito` OTs, `se_compra` Zona 0/mensaje, `Facturado` en Resumen Gerencial) | Capa 1–4 | `app/src/` + tests unitarios | Resuelve fallos de lógica de negocio que impiden operar antes de unificar `main` | 7 bloqueantes resueltos + `check:hygiene`, `lint`, `build`, `vitest` en verde | `[x]` | 7 bloqueantes corregidos (cód.); `hygiene` OK (4 alertas de crecimiento no bloqueantes), `lint` 0 err / 785 warn, `build` OK, `vitest` 79 archivos / 473 tests OK (+13 en `plan009Blockers12b.test.js`); migración `0066` aplicada en Supabase (`REQ_MACRO_DOLAR_INFLACION_ADMIN` activo); validación visual pendiente del usuario | Pendiente commit |
| **1.3** | Verificación final de datos/RLS/Edge Functions en Supabase y respaldo previo | Capa 0 | Tablas `0060`–`0065`, políticas RLS, Edge Functions | Garantiza integridad de datos y políticas de seguridad antes de declarar la rama lista para `main` | Backup confirmado por usuario + verificación de RLS y flujos críticos sin errores | `[x]` | Backup lógico en `scratch/backup_supabase_pre_main_2026-12-21.json` (`1.694 KB`, `50` tablas, `1.840` filas); `0060`–`0066` `14/14` OK (`REQ_MACRO_DOLAR_INFLACION_ADMIN` activo); RLS habilitado en `50/50` tablas (`0` sin RLS); Edge Functions (`dispatch-compliance-alerts`, `parse-crew-message`) devuelven `404` (pendientes de deploy si se habilita WhatsApp/cron); `hygiene` OK, `lint` 0 err / 785 warn, `build` OK (`9.45s`), `vitest` 79/473 OK | Pendiente commit cierre 1.3 |
| **1.4** | Merge `refactor/chasis-core-portable` → `main` (`--no-ff`), limpieza de ramas viejas, `sync:meta` + `check:hygiene --strict` y regla de ramas cortas | Capa 0 | `main`, ramas Git, `INDICE_METADATOS.md` | Cierra la unificación dejando `main` verde y establece el flujo estable para futuras ramas chicas | `main` en verde (`hygiene --strict`, `build`, `test`), ramas viejas limpiadas y push autorizado | `[x]` | Merge `--no-ff` en `main` (`5c993b3`); ramas locales `fix/supabase-sin-claves-en-codigo` y `refactor/optimizacion-ia` eliminadas (`refactor/chasis-core-portable` conservada); `sync:meta` OK; `check:hygiene --strict` OK (`oxlint` 0 err / 785 warn, `vite build` 8.47s, `vitest` 473/473); pendiente confirmación de usuario para `git push origin main` | `5c993b3` + cierre docs |

## 5. Cierre del plan (Subetapa 1.4 completada)
- **Regla operativa post-unificación:** Todo nuevo desarrollo o corrección del backlog (§7B) se trabaja en **ramas cortas** desde `main` y se integra con verificación `SKL-007`.
- **Push pendiente de autorización explícita:** `main` queda listo en local (`origin/main` intacto hasta confirmación del usuario).

## 6. Hallazgos técnicos (Subetapa 1.1)
- **Resguardo Git:** Tag `backup/pre-unificacion-main` creado en `a29f4b0` (`refactor/chasis-core-portable`).
- **Smoke E2E completo (`test:smoke`):** Falló por falta de credenciales QA locales (`app/.env.e2e.local` con `E2E_EMAIL` y `E2E_PASSWORD`). El motor Playwright sin credenciales (`test:e2e:self`) pasó `3/3`.
- **Lint (`oxlint`):** `0` errores, `785` warnings (no bloqueantes; principalmente `react(refs)`, `react(set-state-in-effect)` y `no-unused-vars`).
- **Build (`vite build`):** OK (`dist/assets/index-*.js` ~`4.68 MB`, chunk > `500 kB` sin code-splitting).
- **Working tree previo:** `INDICE_METADATOS.md` tenía modificaciones previas sin commitear y `PLAN-009` estaba sin seguimiento (se sincronizan en cierre de 1.1).

## 7. Hallazgos y Backlog de Reglas de Negocio (Subetapa 1.2)

### A. Bloqueantes críticos pre-`main` (Subetapa 1.2b)
1. **Inflación (`% INFLACIÓN MENSUAL (%)`):** Input mantiene `0` fijo e impide borrarlo normalmente al tipear un valor nuevo.
2. **Dólar / Tarifario y costos históricos:** Al cargar/modificar dólar o tarifario de una quincena (ej. Noviembre 1Q/2Q en *Nono Pascual*), definir/recalcular costos ya cargados y transparentar qué dólar tomó originalmente. Sumar alerta automática a Administrador (Jorge Sentís) el día previo al cierre de quincena si falta dólar o inflación (activa hasta que se cargue).
3. **Personal — Formato de nombres:** Contratistas y talleres en `MAYÚSCULAS` (`AVALOS`); personal del astillero en `Apellido, Nombre` con inicial mayúscula (`Ruiz, Jorge`).
4. **Personal — DNI obligatorio diferido:** Quitar `(opcional)`, no bloquea el alta pero deja alarma activa hasta completarse; formato numérico sin puntos.
5. **Buques — Locación vs Estadía:** Cambiar ubicación desde módulo Buques debe abrir/usar el mismo flujo de **Movimientos de Estadía** para no alterar días históricos de estadía (ej. *MIS SUEÑOS*).
6. **OTs — Estado `Pendiente Remito`:** Bloquear carga de costos igual que `Finalizado` y agregar evolución de estado `Remito realizado pendiente firma`.
7. **Resumen Gerencial (`Matriz OTs / Resumen 2`):** OTs/ítems en estado `Facturado` no deben aparecer dentro de los costos activos del barco ni figurar como `EN PROGRESO` cuando sus ítems están `Facturado`/`Finalizado` (ej. *OT-7* en *Nono Pascual*).

### B. Backlog post-`main` (ramas cortas tras unificar)
- **Login natural:** Contraseñas individuales por usuario y correo de vinculación.
- **Buques — Acceso directo a Pruebas de Tanques:** Botón en modal `EDITAR BUQUE` (al lado de `+ Agregar Tanque`) reutilizando la acción existente sin duplicar código.
- **Pañol — Control Físico (`Solo Control de Stock`):** Agregar tooltip explicativo igual que `Ajustar diferencias auto`.
- **Compras — `se_compra`:** Ajustar formato/espacios del mensaje de confirmación de compra y verificar emisión/cierre de alerta en Zona 0 para Jefe de Obra al entrar/salir de `se compra?`.
- **Pendiente de hardware (no bug):** Fichadas faciales (`facial_clock_*`) a validar cuando se implemente el reloj físico.

