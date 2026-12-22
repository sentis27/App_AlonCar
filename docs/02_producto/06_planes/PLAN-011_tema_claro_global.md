# PLAN-011 — Migración Visual al Tema Claro Global (Estética Corporativa Limpia)

> **Estado:** `PLANIFICADO / LISTO PARA EJECUTAR (Sin implementar — aprobado para iniciar mañana)`  
> **Fecha de registro:** 2026-12-21  
> **Referencia visual:** Captura adjunta de *Resumen Gerencial — Terceros (Solo Lectura)* (`media_1797907277620_e5295e9f.jpg`) — fondo claro `slate-50`, tarjetas blancas `white` con bordes `slate-200`, acentos pastel por zona/KPI, píldoras limpias y grillas blancas de alto contraste.  
> **Plan complementario posterior:** `PLAN-012` (*Filtros Multi-Selección Universales en Zona 3*, a diseñar e implementar una vez estabilizado el Tema Claro).

---

## 1. Objetivo y alcance

Reemplazar el tema oscuro actual (`bg-slate-950/900`, gradientes oscuros y textos `slate-200/300`) por un **tema claro uniforme de alto contraste** en **toda la aplicación (`app/src/`)**, conservando intacta la arquitectura **Zona 0 + 4 Zonas**, la codificación semántica por colores (cielo, ámbar, cian, esmeralda, índigo, rosa, púrpura) y toda la lógica de negocio.

### Relevamiento empírico inicial (`2026-12-21`)
- **Total de archivos en `app/src/`:** 616
- **Archivos con clases oscuras explícitas (`bg-slate-9*`, `bg-slate-8*`, `border-slate-7*/8*`, `bg-*-950`):** 319
- **Núcleo transversal de estilos:**
  - `app/src/index.css` (clases `.alon-zone-0`, `.alon-zone-context`, `.alon-zone-kpis`, `.alon-zone-entry`, `.alon-zone-toolbar`, `.alon-zone-grid`, `.alon-grid-ribbon`, `.alon-grid-thead`, `.alon-modal-*`, `.alon-chunk-*`).
  - `app/src/lib/filterThemeConstants.js` (`ENTITY_FILTER_THEMES`, `CLEAR_FILTER_BTN_CLASS`, grupos Undo/Redo y toggle Filas/Fichas).
  - `app/src/components/KpiRadar.jsx` (`KPI_COLOR_THEMES`).
  - `app/src/components/Layout.jsx`, `Sidebar.jsx`, `App.jsx`, `Login.jsx` y `app/src/components/canonical/*`.

### Fuera de alcance
- Cambios en esquemas de Supabase, repositorios, hooks de datos, cálculos o reglas de negocio.
- Reestructuración de columnas, flujos de carga o navegación (se mantiene el Menú Acordeón y las 4 Zonas).
- Selector dual Dark/Light (se reemplaza el tema oscuro por el claro).
- Filtros multi-selección en Zona 3 (quedan reservados para el futuro **`PLAN-012`** para no mezclar refactors visuales con refactors de estado y Vistas Guardadas).

---

## 2. Guía de Tokens Visuales (Tema Oscuro -> Tema Claro)

| Elemento | Actual (Oscuro) | Nuevo Estándar (Claro — Ref. Imagen) |
| :--- | :--- | :--- |
| **Lienzo general (`body` / shell)** | `bg-slate-950` + radial gradients | `bg-slate-50 text-slate-800` (fondo limpio `#f8fafc`) |
| **Tarjetas / Contenedores Zona 1–4** | `bg-slate-900/95` + gradientes oscuros | `bg-white border border-slate-200 shadow-sm` + borde de acento lateral/superior semántico |
| **Zona 0 (Topbar) y Sidebar** | `bg-slate-900/60 border-slate-800` | `bg-white/95 border-slate-200 text-slate-700` |
| **Zona 2 (`KpiRadar` / Tarjetas KPI)** | `bg-slate-950/60` / `bg-*-950/80` | Fondos pastel suaves (`bg-sky-50/70`, `bg-cyan-50/70`, `bg-purple-50/70`, `bg-rose-50/70`, `bg-amber-50/70`, `bg-emerald-50/70`) con borde `border-*-200` y números oscuros (`text-*-700` / `text-slate-900`) |
| **Inputs, Selects y Buscador (Zona 3)** | `bg-slate-950 border-*-900/60 text-*-300` | `bg-white border-slate-300 text-slate-700` (borde semántico `border-*-300` al foco/activo; activo con tinte `bg-*-50 text-*-700`) |
| **Píldoras / Tabs internas / Badges** | `bg-slate-950 text-slate-400` | `bg-white border-slate-200 text-slate-600`; activo `bg-*-50 border-*-400 text-*-700 font-bold` |
| **Grillas / Tablas (Zona 4)** | `bg-slate-950/95`, header `bg-slate-900` | Contenedor `bg-white border-slate-200`, ribbon `bg-slate-50/90 border-slate-200`, thead `bg-slate-50 text-slate-600 border-b border-slate-200`, filas `bg-white hover:bg-slate-50/80 divide-slate-100 text-slate-800` |
| **Montos y Badges en celdas** | `text-emerald-400`, `text-cyan-300` | `text-emerald-700 font-bold` (US$), `text-slate-700` (ARS), `text-sky-700 font-semibold` (OTs) |
| **Modales y Chunks (`.alon-modal-*`)** | `bg-slate-900/950 border-slate-800` | `bg-white border-slate-200 shadow-xl`, header/footer `bg-slate-50 border-slate-200`, chunks con fondo `bg-*-50/50 border-*-200 border-l-4 border-l-*-500` |

---

## 3. Reglas de Ejecución y Cierre (`SKL-008` + `check:hygiene`)

1. **Un chat por subetapa (o lote pequeño):** mantener el contexto limpio; cerrar cada subetapa con `npm.cmd run build`, `npm.cmd run lint` y `npm.cmd run check:hygiene`.
2. **Prohibido romper límites de líneas:** `≤ 200L` (schemas/repos), `≤ 250L` (lib/hooks/services/pages), `≤ 300L` (components).
3. **Regla de contraste:** en cada archivo editado, verificar que no queden `text-white`, `text-slate-100/200/300` sobre fondos blancos/claros ni `bg-slate-9*/8*` o `bg-*-950` sin migrar.
4. **Orden de ejecución:** primero chasis y piezas canónicas compartidas, luego piloto visual en `ResumenGerencial`, y finalmente módulos transaccionales por lotes.

---

## 4. Tablero de Subetapas

| Sub | Nombre | Archivos / Módulos objetivo | Qué resuelve | Criterio de cierre (`SKL-007`) | Estado |
| :---: | :--- | :--- | :--- | :--- | :---: |
| **1.1** | **Chasis Global, Zona 0–4 y Shell** | `index.css`, `Layout.jsx`, `Sidebar.jsx`, `CanonicalSidebarModuleGroup.jsx`, `App.jsx`, `Login.jsx` | Fondo `slate-50`, barras/modales/chunks base claros, menú lateral y login claros | `build` + `lint` + `check:hygiene` OK + verificación visual del shell | `[ ]` |
| **1.2** | **Tokens de Filtros, KPIs y Piezas Canónicas** | `filterThemeConstants.js`, `KpiRadar.jsx`, `CanonicalZone3Toolbar.jsx`, `CrawlerSearchBar.jsx`, `GridStatusBarBottom.jsx`, `GridContextMenu.jsx`, `components/canonical/*` | Filtros, buscadores, barras de estado, menús contextuales, badges y modales canónicos en tema claro | `build` + `lint` + `check:hygiene` OK + unit tests vigentes OK | `[ ]` |
| **1.3** | **Piloto Visual: `ResumenGerencial`** | `ResumenGerencial.jsx` y `components/resumenGerencial/*` (`Header`, `ObraCostos`, `MatrizOts`, `HojaMateriales`, `HojaHoras`, `HojaTerceros`, `Comparador`, `Remito`, `CostSheetChrome`) | Paridad visual exacta con la captura de referencia aprobada por el usuario | `build` + `lint` + `test` (`resumenGerencialUX.test.js`) + validación visual | `[ ]` |
| **1.4** | **Resto de Analítica (`METRICAS_ANALISIS`)** | `Dashboard.jsx` (`components/dashboard/*`), `ControlGastos.jsx` (`components/costControl/*`) | Completa el 100% de los módulos gerenciales/analíticos en tema claro | `build` + `lint` + `check:hygiene` OK | `[ ]` |
| **1.5** | **Lote A `CARGA_EDICION`: Barcos y OTs** | `Ships.jsx` (`components/ships/*`: `ShipsBarcosPanel`, `ShipsEstadiasPanel`, `ShipsModals`, etc.) y `WorkOrders.jsx` (`components/workOrders/*`) | Migra módulos de mayor densidad oscura (`ShipsModals` tiene 69 ocurrencias) | `build` + `lint` + `check:hygiene` OK | `[ ]` |
| **1.6** | **Lote B `CARGA_EDICION`: Horas / Mano de Obra** | `LaborLogs.jsx` (`components/labor/*`: `LaborControlDiarioPanel`, `LaborSabanaPanel`, `LaborModals`, `resumen/*`) | Migra sábana, control diario, resúmenes y modales de horas | `build` + `lint` + `check:hygiene` OK | `[ ]` |
| **1.7** | **Lote C `CARGA_EDICION`: Pañol y Compras** | `Panol.jsx` (`components/panol/*`) y `Compras.jsx` (`components/compras/*`, `ComprasSettingsPanel.jsx`) | Migra grillas de stock, trazabilidad de gases, OCR, proveedores y pedidos | `build` + `lint` + `check:hygiene` OK | `[ ]` |
| **1.8** | **Lote D `CARGA_EDICION`: Terceros, Personal, Tesorería y Admin** | `Terceros.jsx` (`components/terceros/*`), `Personal.jsx` (`components/personal/*`), `Tesoreria.jsx` (`components/tesoreria/*`), `AdminDashboard.jsx` (`components/admin/*`, `AdminAuditLedger.jsx`, `TradesManagementPanel.jsx`) | Completa todos los módulos restantes de gestión, finanzas y administración | `build` + `lint` + `check:hygiene` OK | `[ ]` |
| **1.9** | **Auditoría Final de Contraste y Regresión** | Barrido grep global sobre `app/src/` + pruebas integrales | Cero clases oscuras residuales (`bg-slate-9*`, `bg-*-950`, `text-white` sobre claro) + smoke E2E | `build` + `lint` + `vitest` + `check:hygiene --strict` + `test:smoke` OK | `[ ]` |

---

## 5. Notas para el inicio (Mañana)
- Antes de editar en la Subetapa **1.1**, verificar el estado de la rama actual (`resumen-gerencial`) y confirmar si los cambios locales actuales de `ResumenGerencial` se commitean primero como punto de partida limpio.
- Una vez completada la Subetapa **1.9**, abrir planificación del **`PLAN-012` (Filtros Multi-Selección Universales en Zona 3)**.
