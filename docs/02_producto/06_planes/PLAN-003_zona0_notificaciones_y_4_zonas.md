# PLAN-003 — Zona 0 Centro de Notificaciones & Blindaje 4 Zonas (`FL-029`)

Rama: `refactor/chasis-core-portable` · Creado: 2026-12-14 · Skills rectoras: `SKL-008`, `SKL-019`, `SKL-012`, `SKL-014`, `SKL-018`, `SKL-007`

## 1. Objetivo y alcance
- **Objetivo principal:**
  1. **Acción 1 — Corregir y unificar notificaciones en Zona 0 (3 Capas `SKL-019`):** Evolucionar Zona 0 (`app/src/components/Layout.jsx`) a una barra global extensible (`Zone0ActionsBar` + `CanonicalNotificationBell`) filtrada por puesto/rol y agrupada por módulo, absorbiendo las bandejas de alertas inline de **Personal & Tarifas**, **Dashboard** (con un nuevo KPI ejecutivo de deuda de alertas por módulo en Zona 2), **Terceros**, **Tesorería**, **Horas (Reloj Facial)** y **Admin (`ZeroCost` suelto)**, preservando el 100% de las acciones de resolución dentro de modales limpios (`createPortal`) con búsqueda y carga progresiva para listas grandes (165+ ítems).
  2. **Acción 2 — Evitar que vuelva a pasar (Regla + Candado Mecánico `FL-029`):** Formalizar la regla arquitectónica inviolable **"Zona 0 + 4 Zonas (prohibido agregar más zonas sin consultar)"** y blindarla con validaciones automáticas en `check:hygiene` + Vitest (`FL-029`) para bloquear cualquier bandeja de alertas inline o clase `alon-zone-*` no autorizada.
- **Fuera de alcance:**
  - Agregar nuevas acciones globales adicionales en Zona 0 (solo se crea el contenedor/slot `Zone0ActionsBar` preparado para futuras acciones).
  - Modificar tablas o esquemas de Supabase o reglas de negocio sobre cuándo se genera cada alerta.
  - Eliminar el submódulo dedicado `/admin?tab=alertas` (`AdminAlertsCompliancePanel`), que permanece como excepción oficial documentada (consola de administración de cumplimiento).
  - Modificar `PLAN-002` o ejecutar `git push` sin confirmación explícita del usuario.

## 2. Decisiones de negocio y técnicas confirmadas
- **Alcance del barrido:** Barrido completo (Subetapas `1.1` a `1.5`): Personal & Tarifas, Dashboard, Terceros, Tesorería, Horas (Reloj Facial), Admin (`ZeroCost` suelto) y orden fino en Personal y Control de Gastos.
- **Globito rojo de la Campana (Zona 0):** Muestra el **total general de alertas pendientes** del usuario conectado, con tope visual `99+` cuando supera `99` y tooltip nativo (`title`) con el número exacto y cantidad de módulos con pendientes.
- **Organización interna de la Campana + KPI del Dashboard:** Agrupación escalable **por Módulo** (8 dominios fijos: `personal`, `horas`, `barcos`, `terceros`, `facturacion`, `compras`, `tesoreria`, `gobernanza`) con indicación de responsable/acción y filtrado estricto por rol/puesto. El mismo motor alimenta el nuevo KPI de **Deuda de Alertas por Módulo** en Zona 2 del Dashboard (`/`) con apertura directa a la categoría correspondiente de la Campana (cero lógica ni fetches duplicados).
- **Zona 0 extensible:** Se formaliza `.alon-zone-0` + `Zone0ActionsBar.jsx` para alojar la Campana hoy y futuras acciones globales de sistema más adelante sin saturar las 4 zonas de cada módulo.
- **Orden fino en Personal y Control de Gastos:**
  - En `/personal` (Subetapa 1.2): integrar el *Tarifario Sindical de Referencia* dentro de Zona 2 (`PersonalNominaKpiRadar`) y subir los botones operativos sueltos (*Ver por Grupos*, *Puestos Organizacionales*, *Cargar Operario / Contratista*) a Zona 1 (`Personal.jsx`).
  - En `/control-gastos` (Subetapa 1.4): integrar `CostControlTesoreriaGateBar` dentro de Zona 1/2 para dejar todas las pantallas del ERP en **Zona 0 + 4 Zonas puras**.
- **Cadencia (`SKL-008 §2b`):** 5 subetapas independientes, ejecutando una subetapa por chat con cierre `SKL-007` y prompt de traspaso.

## 3. Dependencias y restricciones
- Respetar umbrales de líneas en `app/scripts/hygiene.config.json`: `<= 200 L` (`schemas/repositories`), `<= 250 L` (`lib/hooks/services/pages`), `<= 300 L` (`components`).
- Respetar fronteras arquitectónicas (`architectureBoundaries.mjs`): cero imports UI/React en `app/src/lib/`, cero imports directos a `repositories/` desde UI, cero `onBlur={fn}` directo (usar `onBlur={() => ...}`), cero mutaciones ocultas sin `auditService` en `services/`, y cero imports cruzados entre módulos UI fuera de `app/src/components/canonical/`.
- Contrato `sgai-core`: `GEMINI.md < 5,500 B` con `version` sincronizada con `CLAUDE.md`, `INDICE_METADATOS.md` sincronizado vía `npm.cmd run sync:meta`, y cero rutas absolutas locales o enlaces con protocolo de archivo en `.md`.
- Retrocompatibilidad intacta de `app/tests/unit/tankTestsAndBellNotifications.test.js` y de `app/scripts/featureMap.config.json`.

## 4. Tablero
| Sub | Tareas | Capa | Archivos / Tablas | Por qué en este orden | Criterio de cierre (`SKL-007`) | Estado `[ ]/[~]/[x]` | Evidencia | Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **1.1** | `T1–T3` | Capa 1 (Chasis Zona 0 + Motor Unificado) | `app/src/index.css`, `app/src/components/Layout.jsx`, `app/src/components/canonical/Zone0ActionsBar.jsx`, `app/src/lib/userNotificationsEngine.js`, `app/src/services/userNotificationBellService.js`, `app/src/components/canonical/CanonicalNotificationModal.jsx`, `app/src/components/canonical/CanonicalNotificationBell.jsx`, `app/tests/unit/zone0NotificationsEngine.test.js` | Construye primero el destino común en Zona 0 (3 Capas) antes de retirar ninguna bandeja de las pantallas, evitando pérdida funcional (`SKL-018`). | Vitest (visibilidad por puesto, badge `99+`, agrupación por módulo, 0 doble conteo de tanques), `build`, `lint`, `sync:meta` y `check:hygiene` en verde; Horas/Tanques intactos. | `[x]` | `userNotificationsEngine.js` 209L, `userNotificationBellService.js` 173L, `Zone0ActionsBar.jsx` 18L, `Layout.jsx` 50L, `CanonicalNotificationModal.jsx` 293L, `CanonicalNotificationBell.jsx` 285L; `vitest` 420/420 OK (`zone0NotificationsEngine` 5/5 + `tankTestsAndBellNotifications` 5/5), `vite build` OK, `oxlint` 0 err / 0 warn en tocados, `sync:meta` OK, `check:hygiene --strict` OK | |
| **1.2** | `T4–T5` | Capa 2–3 (Personal & Tarifas) | `app/src/pages/Personal.jsx`, `app/src/components/personal/PersonalGovernanceAlertsCard.jsx`, `app/src/components/personal/PersonalNominaKpiRadar.jsx`, `app/src/components/personal/PersonalNominaPanel.jsx` | Resuelve de inmediato la pantalla más saturada (165+ alertas), añade búsqueda/paginación dentro del modal de campana y consolida Zona 1/Zona 2 en Personal. | `/personal` abre directo en 4 zonas limpias; `Fijar Hora`, `H/P`, `Pasar a Taller Presup.`, `Descartar DNI` y `Ir a Tarifario` operan 1:1 desde la Campana con escala 165+; `test` + `build` + `lint` + `check:hygiene` OK. | `[ ]` | | |
| **1.3** | `T6–T7` | Capa 2–3 (Dashboard `/`) | `app/src/pages/Dashboard.jsx`, `app/src/components/dashboard/DashboardAlertDebtKpiCard.jsx` (nuevo), `app/src/components/dashboard/DashboardShipWorkflowAlertsCard.jsx` y bandejas asociadas | Limpia las 9 bandejas inline del Dashboard e introduce el nuevo KPI de **Deuda de Alertas por Módulo** en Zona 2 enlazado a Zona 0 sin duplicar lógica ni fetches. | `/` sin muros de bandejas apiladas; KPI de deuda por módulo en Zona 2 abre la Campana en la categoría elegida; 100% de resoluciones operativas desde Zona 0; `test` + `build` + `lint` + `check:hygiene` OK. | `[ ]` | | |
| **1.4** | `T8–T11` | Capa 2–3 (Barrido Transversal Hermanos) | `app/src/pages/Terceros.jsx`, `app/src/pages/Tesoreria.jsx`, `app/src/components/tesoreria/TesoreriaGovernanceBanner.jsx`, `app/src/components/labor/LaborCargaPanel.jsx`, `app/src/pages/AdminDashboard.jsx`, `app/src/pages/ControlGastos.jsx`, `app/src/components/costControl/CostControlHeaderAndRadar.jsx` | Limpia todos los focos hermanos restantes (`Terceros`, `Tesorería`, `Horas Reloj`, `Admin ZeroCost` suelto y `Control de Gastos`) antes de activar los candados mecánicos. | Todas las pantallas respetan Zona 0 + 4 Zonas; `Semáforo Quincena` compacto en Tesorería y gate de Control de Gastos integrados en Zona 1/2; `/admin?tab=alertas` intacto; `test` + `build` + `lint` + `check:hygiene` OK. | `[ ]` | | |
| **1.5** | `T12–T15` | Capa 1 (Gobernanza + Candados `FL-029`) | `docs/02_producto/estandares/02_ARQUITECTURA_VISUAL_4_ZONAS_Y_COLORES.md`, `docs/02_producto/estandares/08_FEATURES_LOCK.md`, `app/scripts/hygiene.config.json`, `app/scripts/lib/antiRegressionChecks.mjs`, `app/tests/contracts/approvedFeatures.contract.test.js`, `.agents/skills/transversal/ergonomia-flujo-visual-senior/SKILL.md`, `docs/02_producto/01_decisiones/DEC-*.md`, `docs/02_producto/02_errores/ERR-*.md`, `GEMINI.md` | Activa el blindaje mecánico una vez que el 100% de las pantallas está limpio para impedir regresiones sin excepciones heredadas sucias. | Contrato `FL-029` blindado en Vitest (con prueba negativa), `sgaiTools.test.js` (`GEMINI.md < 5,500 B`), `sync:meta` y `check:hygiene -- --strict` 100% en verde. | `[ ]` | | |

## 5. Próxima subetapa: 1.2 — Limpieza de Personal & Tarifas y escalabilidad de 165+ alertas en Zona 0 (`T4–T5`)

## 6. Inventario y especificación ejecutable (`T1–T15`)

### Subetapa 1.1 — Chasis Zona 0 y Motor Unificado de Notificaciones (`T1–T3`)
- **T1 — Formalizar Zona 0 extensible:** agregar `.alon-zone-0` en `app/src/index.css`, crear `app/src/components/canonical/Zone0ActionsBar.jsx` (`data-testid="zone0-actions-bar"`) con slot `extraActions` para futuras acciones globales junto a `CanonicalNotificationBell`, y cablear en `app/src/components/Layout.jsx` (`data-testid="zone0-topbar"`).
- **T2 — Expandir Capa 2 (`app/src/lib/userNotificationsEngine.js`) y Capa 1 (`app/src/services/userNotificationBellService.js`):**
  - Definir `NOTIFICATION_MODULE_CATALOG` con los 8 dominios (`personal`, `horas`, `barcos`, `terceros`, `facturacion`, `compras`, `tesoreria`, `gobernanza`), `formatBellBadgeCount` (`99+`), `resolveBellViewerScope`, `countPersonalGovernanceAlerts`, `countShipWorkflowAlertsForViewer` (sin doble conteo de tanques) y `buildUserBellNotifications` agrupado por módulo manteniendo compatibilidad con tests existentes.
  - En `userNotificationBellService.js` (100% solo lectura, `syncFirst: false` en contratos): consultar únicamente las fuentes habilitadas para el puesto conectado, exponer snapshot en caché y bus de eventos (`aloncar:notifications-refresh`, `aloncar:open-notification-category`, `aloncar:notifications-snapshot`).
- **T3 — Expandir Capa 3 (`CanonicalNotificationModal.jsx` + `CanonicalNotificationBell.jsx`):**
  - Extraer modal portal `CanonicalNotificationModal.jsx` soportando los 14 tipos de alerta y modo `MODULE_BUNDLE` agrupado por módulo, con cierre automático en cambio de ruta.
  - Actualizar `CanonicalNotificationBell.jsx` (`data-testid="zone0-notification-bell"`) con globito `99+`, tooltip exacto, lista desplegable agrupada por módulo y escucha de apertura programática desde Dashboard.

### Subetapa 1.2 — Personal & Tarifas + Escala `165+` (`T4–T5`)
- **T4:** retirar `PersonalGovernanceAlertsCard` de `app/src/pages/Personal.jsx` (migrado a Zona 0); dotar `PersonalGovernanceAlertsCard.jsx` de filtro rápido por tipo, búsqueda por nombre/grupo y carga progresiva (`25` + `Ver más`) para operar fluidamente con 165+ ítems dentro del modal de Campana manteniendo intactas `Fijar Hora`, `H/P`, `Pasar a Taller Presup.`, `Descartar DNI` e `Ir a Tarifario`.
- **T5:** integrar *Tarifario Sindical de Referencia* dentro de Zona 2 (`PersonalNominaKpiRadar.jsx`) y subir los botones operativos de `PersonalNominaPanel.jsx` a Zona 1 (`Personal.jsx`).

### Subetapa 1.3 — Limpieza de Dashboard (`/`) + KPI Deuda por Módulo (`T6–T7`)
- **T6:** retirar las 9 bandejas inline y sus fetches redundantes de `app/src/pages/Dashboard.jsx`; escuchar snapshot de notificaciones de Zona 0 y resolver `DashboardShipWorkflowAlertsCard` sin doble render de tanques ni estados vacíos ruidosos.
- **T7:** crear `app/src/components/dashboard/DashboardAlertDebtKpiCard.jsx` en Zona 2 del Dashboard mostrando la deuda de alertas por módulo según los permisos del usuario, donde cada píldora dispara `dispatchOpenNotificationCategory({ moduleKey })` para abrir directamente esa categoría en la Campana de Zona 0.

### Subetapa 1.4 — Barrido Transversal de Focos Hermanos (`T8–T11`)
- **T8 (`Terceros`):** retirar `CanonicalTercerosAlertsCard` inline de `app/src/pages/Terceros.jsx` (Zona 2 ya filtra la grilla y Zona 0 gestiona los avisos).
- **T9 (`Tesorería`):** retirar `Stage3AlertsTray` y los recordatorios expandidos de `DEBE FACTURA` arriba de Zona 1 en `app/src/pages/Tesoreria.jsx`, integrando el `Semáforo Quincena` compacto dentro de Zona 1/2.
- **T10 (`Horas` + `Admin`):** retirar `LaborClockReconciliationBanner` de `app/src/components/labor/LaborCargaPanel.jsx` (vive en Zona 0) y mover `ZeroCostDashboardAlertCard` en `app/src/pages/AdminDashboard.jsx` exclusivamente dentro de `?tab=alertas`.
- **T11 (`Control de Gastos`):** integrar `CostControlTesoreriaGateBar` dentro de Zona 1/2 en `app/src/pages/ControlGastos.jsx` / `CostControlHeaderAndRadar.jsx`.

### Subetapa 1.5 — Blindaje Mecánico Permanente `FL-029` (`T12–T15`)
- **T12:** actualizar `docs/02_producto/estandares/02_ARQUITECTURA_VISUAL_4_ZONAS_Y_COLORES.md` y `.agents/skills/transversal/ergonomia-flujo-visual-senior/SKILL.md` (`SKL-012`) con la arquitectura oficial **Zona 0 + 4 Zonas**.
- **T13:** agregar reglas mecánicas `FL-029-INLINE-ALERTS` y `FL-029-ZONE-BUDGET` en `app/scripts/hygiene.config.json` y `app/scripts/lib/antiRegressionChecks.mjs` (permitiendo bandejas únicamente dentro de `app/src/components/canonical/` y la excepción explícita `AdminAlertsCompliancePanel.jsx`).
- **T14:** registrar `FL-029` en `docs/02_producto/estandares/08_FEATURES_LOCK.md` y agregar su test de contrato (incluyendo casos negativos) en `app/tests/contracts/approvedFeatures.contract.test.js`.
- **T15:** registrar `DEC-NNN`, `ERR-NNN`, actualizar `GEMINI.md` respetando `< 5,500 B` y validar `npm.cmd run sync:meta`, `npm.cmd run test`, `npm.cmd run build`, `npm.cmd run lint` y `npm.cmd run check:hygiene -- --strict`.
