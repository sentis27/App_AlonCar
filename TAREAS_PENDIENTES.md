# 📋 Tareas Pendientes — App_AlonCar

Lista de trabajo activa priorizada por fase y criticidad.
> **Histórico rotado:** Las secciones `✓ HECHO` y tareas `[x]` anteriores viven en [docs/archivo/TAREAS_COMPLETADAS_2026-11.md](docs/archivo/TAREAS_COMPLETADAS_2026-11.md). Este archivo conserva únicamente pendientes activos `[ ]` y los últimos `5` ítems `[x]` recientes.

---

## 📌 Pendientes Operativos y Módulos Futuros Acordados

- [ ] **Precarga en borrador a Terceros desde Remitos de Pañol (Sujeta a revisión de María José):**
  - **Alcance:** Cuando Pañol cargue materiales con `Nº Remito` destinados a un taller externo (ej. *Teco Taller*, *Pampa Naval*), pregenerar un borrador en Terceros (`third_party_services`) pendiente de validación para que María José complete la descripción técnica/rubro del trabajo realizado (corte/plegado vs. armado de estructura) y su valorización sin perder trazabilidad con `Resumen Gerencial`.

- [ ] **Patrón Arquitectónico Acordado — Expansión Relacional de Columnas sobre Entidad Madre (Anti-JSON Global):**
  - **Criterio validado (`2026-11-19`, Migración `0049`):** Cuando una entidad operativa (ej. `work_orders`, `ships`, y en futuros ciclos `purchase_orders`, `third_party_services`, `tesoreria`) avanza a etapas comerciales o administrativas nuevas, **ampliar columnas específicas sobre la fila de esa entidad madre** en Supabase en lugar de concentrar todos los registros en un único JSON de `system_settings`. Evita colisiones concurrentes entre Gerencia, Administración y Jefes de Obra, y mantiene trazabilidad atómica por registro.
- [ ] **Bandeja Posterior de Cobro / Menú de Facturación Final al Cliente (Siguiente Etapa tras `[🚀 Enviar a Facturación]`):**
  - **Alcance:** Recibe los buques cuyo `ships.billing_workspace_status = 'ENVIADO_A_FACTURACION'` con su saldo consolidado (`billing_total_snapshot_usd`), desapareciendo de la mesa activa de preparación para gestionar envío formal al cliente, seguimiento de pago y cobro.
- [ ] **Atajos de Vistas de Filtro Guardadas en Dashboard por Usuario (`/`):**
  - **Estado:** Pendiente de definición visual/UX por el usuario (cinta de atajos arriba vs. tarjetas por módulo vs. gaveta con detalle).
  - **Base técnica:** Consumirá `filterViewsService.js` / `system_settings` (`user_saved_filter_views`, máx. 5 vistas por usuario y módulo) para abrir en 1 clic cualquier módulo con la vista favorita aplicada.
- [ ] **Puerta General de Desorden de Materiales, Recuperados, Devueltos y Controles de Stock (`/panol`):**
  - Diseñar puerta única centralizada para registrar recuperaciones, devoluciones no estándar y conciliaciones de inventario físico/roturas, manteniendo separadas las adquisiciones comerciales en **Compras** y el patio de envases de **Gases**.
- [ ] **Módulo Futuro de Dependientes / Vacaciones (Personal Astillero):**
  - **Reglas base acordadas:** `1 MES` = **1 día** de vacaciones; `3 MESES` = **4 días** de vacaciones; `6 MESES` = **9 días** de vacaciones; `PERMANENTE` = fórmula a definir por Dirección según **antigüedad** acumulada desde `workers.contract_start_date` (columna ya creada en Supabase por `0037`).
- [ ] **Automatización de Pañol (Extracción de Materiales Cobrables a Contratistas):**
  - **Recordatorio n8n / Pañol:** Al diseñar las automatizaciones del módulo Pañol, reutilizar `app/src/lib/workCostRules.js` y `contractorDeductionsService.js` para extraer automáticamente materiales, consumibles (`%`) y EPP cobrables al contratista alimentando directamente a Tesorería (`/tesoreria`).
- [ ] **Expansión del Módulo Tesorería (`/tesoreria` — Rol Graciela `TESORERIA`):**
  - Implementado (`0058`): `1. Descuentos de Pañol` (extracción automática Consumibles/EPP con zona gris y TC quincenal) + `2. Cuenta Corriente & Pagos` (`contractor_cc_movements` · adelantos, pagos, gastos a cuenta, seguimiento `DEBE FACTURA`, PRCs `#2000+` y pase 1-clic Pañol → CC sin duplicados).
  - **Pendiente futuro:** Importación bancaria/extractos y conciliación automática de cheques cobrados.
- [ ] **0. Rediseño Visual y Experiencia de Usuario (UX) del Dashboard del Administrador (`/admin`):**
  - **Estado:** Pendiente de revisión por Dirección / Usuario.
  - **Detalle:** Revisar la presentación visual del Circuito Operativo Inter-Departamental y la Ficha de Puestos/Vinculaciones para mejorar ergonomía visual, reducir sobrecarga de datos y presentar funciones y vinculaciones de forma más ejecutiva e intuitiva.
- [ ] **4. Validación Operativa M3 y M4:** Prueba con supervisores en varadero/muelle cargando partes diarios reales.
- [ ] **3.bis. Dashboards de Usuario y Terminales por Rol (En Cola de Ejecución):**
  - Radar de Alertas Vivas (6-8 KPIs únicos) + Bandeja de Decisiones en 1 Clic por puesto: **Admin** (Jorge Sentis), **Dirección** (Hugo/Martín Sentis, Hugo Obregozo), **Jefe de Obra** (Ale Camadelli, Pablo N., Martín Obregozo), **Compras/Logística** (Andrés), **Pañol Central** (Pañolero) y **Personal/Cuadrillas** (María José).
- [ ] **4. Módulo M5: Tarifarios y Liquidaciones:**
  - Matriz de tarifas por hora de personal propio vs. contratistas/talleres; anexos de facturación y resumen de costos por obra.
- [ ] **5. Sistema Multi-Tema (Theme Switcher — Última Prioridad / Post-Lanzamiento):**
  - Selector de temas dinámicos (`localStorage` / Supabase profile): AlonCar Dark, Linux Desktop (Ubuntu/GNOME), Linux Terminal/TUI y Puente Naval (Radar/ECDIS).
- [ ] **Mejoras menores QA detectadas (`2026-11-17`):**
  - Dedup de key React `Alanis, Carlos` en el dropdown `Contratistas` de `PanolMaterialsPanel.jsx`.
  - Habilitar `Esc` para cerrar el modal `Ficha / Cierre` en `/ots` y evaluar `sticky right-0` para la columna `Acciones` de `/personal` en pantallas `< 1600px`.

---

## ⚙️ Workflows n8n Históricos (Archivados `2026-12-07` · Reemplazados por AlonCar ERP)

- **Estado (`0064`):** `reporte-ordenes-trabajo` y `reporte-horas` quedaron marcados como `archivado` / `deprecado` en `workflows/_meta/INDEX.md` y `workflows/_meta/migracion.md`, reemplazados nativamente por AlonCar ERP + Supabase (`dispatch-compliance-alerts`, `pg_cron`, `Vault`, `/admin?tab=integraciones`).
- [ ] **Post-Despliegue Producción WhatsApp (`0064`):** Desplegar Edge Function `dispatch-compliance-alerts`, cargar URL/Instancia/API Key en `/admin?tab=integraciones`, validar `DRY_RUN` + `TEST_PHONE`, apagar los 2 flujos en n8n y activar modo `LIVE`.
- [ ] **Relevamiento de personal y tareas:** Carga de lista de personal, teléfonos WhatsApp en `/admin?tab=integraciones`, Matriz RACI y perfiles laborales de puesto ([proyecto_perfil_puesto_y_matriz_responsabilidades.md](docs/03_negocio/proyecto_perfil_puesto_y_matriz_responsabilidades.md)).

### Otros ítems heredados sin viñeta `-`
[ ] Instalar y configurar database-optimizer (Trigger: modelo relacional en Supabase — `agency-agents/engineering/engineering-database-optimizer.md`)
[ ] Instalar y configurar Graphify (pip install graphifyy) (Trigger: codebase real Python/JS con módulos y dependencias)
[ ] Instalar y configurar minimal-change-engineer (Trigger: bug puntual en producción — `agency-agents/engineering/engineering-minimal-change-engineer.md`)
[ ] Verificar NewMaterialModal con datos reales (catálogo `materials` ya devuelve 13 filas en vivo; validar alta completa)

---

## ✅ Últimos 5 Ítems Completados Recientemente

- [x] **Motor Automático WhatsApp Evolution API v2.3.1, Vault, `pg_cron` y Archivado n8n (`2026-12-07`):** Migración `0064` aplicada en vivo (`pg_net`, Vault RPCs, trigger de herencia, backfill `16/16`, cron horario); Edge Function `dispatch-compliance-alerts` (agrupación por destinatario, `DRY_RUN`/`TEST_PHONE`/`LIVE`, escalado cíclico a Jorge Sentis con reinicio de contador); submódulo `/admin?tab=integraciones`; silenciado justificado (`CANCELADO`) en `/admin?tab=alertas`; y archivo formal de workflows n8n.
- [x] **Base Única de PRC (`#2000+`), Cuenta Corriente de Contratistas (`/tesoreria?tab=movimientos`) y Submódulo Privado `4. Resumen Horas` (`/horas?tab=resumen_horas`, `2026-11-27`):** Migraciones `0056`–`0059` aplicadas en vivo; libreta digital inmutable `contractor_prc_registry` + doble confirmación y check `✓ PRC` en `/ots` y `/terceros` (solo María José, Graciela y Admin); CC de Contratistas con `DEBE FACTURA` y pase 1-clic de Pañol sin duplicados (`d662d98` + etapas 1–5); y hoja privada `Resumen Horas` (`Resumen`, `Horas Astillero` = Sábana, `Contratados` 14 col. con `% AVANCE PRC` automático y cierre inmutable, solo María José y Admin).
- [x] **Menú Lateral Acordeón + Limpieza de Zona 1 (`FL-021`) y Motor Real de Permisos por Puesto (`FL-022`, `2026-11-24`):** Migrados los 30 submódulos al Sidebar Acordeón colapsable (`navigationCatalog.js` + `useModuleTab.js`), eliminados 37 botones redundantes de Zona 1 (incl. selectores manuales de Terminal/Rol), normalizados los 10 puestos de `organization_roles` en Supabase y conectado `AuthContext` + `ProtectedRoute` + Matriz de 11 módulos/30 submódulos en `/admin` + acceso por puesto en `Login.jsx`.
- [x] **Migración SQL `0037` aplicada en vivo en Supabase (`2026-11-17`):** Agregadas columnas `workers.contract_type` y `workers.contract_start_date`, saneado `safety_items` y actualizado `REQ_PERSONAL_CONTRATO_POR_VENCER`. Eliminados los HTTP `400` en `/` Dashboard.
- [x] **Validación QA Autenticada en Navegador (`2026-11-17`):** Verificados en vivo `/` Dashboard (`0` HTTP 400), `/panol` (4 pestañas), `/resumen-gerencial` (4 pestañas con cifras reales) y `/personal` (`w-full` confirmado; `Acciones` visible en `1920px` y accesible por scroll horizontal en `<=1440px`).

---

## 🔄 Protocolo Oficina ↔ Casa (Acción Correctiva Anti-Desfasaje)
1. **Al iniciar en cualquier PC (Oficina o Casa):** correr `git pull` antes de leer o editar; verificar `TAREAS_PENDIENTES.md`.
2. **Migraciones SQL:** toda migración nueva en `supabase/migrations/` **debe aplicarse en vivo en Supabase en el mismo turno** (`supabase_mcp` `apply_migration`) y verificarse con `execute_sql` — nunca dejarla solo como archivo `.sql` en disco.
3. **Al cerrar sesión / push:** correr `npm.cmd run check:hygiene`, actualizar el delta en `TAREAS_PENDIENTES.md` y hacer `commit` + `push` explícito para que la otra PC arranque sincronizada.

📝 Cómo Actualizar Este Archivo
Cuando cierres una tarea: `- [x] **HECHO** — Descripción` (conservar solo últimos 5 `[x]`).
Responsable: Tú + Antigravity (colaborativo) · Última actualización: 2026-12-07
