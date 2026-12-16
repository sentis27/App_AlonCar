# PLAN-007 — Plano Isométrico del Astillero, Ítem Propio y Capa Vista de Barcos

## 1. Objetivo y alcance
Corregir y evolucionar la Vista Simple del Astillero (`PLAN-006`) para que:
1. **Acceso en 1 clic:** Deje de estar oculta dentro de `Alertas & Cumplimiento` y tenga su propio ítem individual en el Sidebar Acordeón (`/admin?tab=vista_simple`), al mismo nivel que *Matriz de Puestos & Permisos* (`?tab=matriz`) y *Gobernanza IA & Prompts* (`?tab=ia`).
2. **Plano isométrico SVG fiel al concepto:** Reemplazar la grilla plana de tarjetas de `ShipyardBuildingPlan.jsx` por la vista aérea isométrica del astillero (`mapa_puestos_aloncar_concepto`): río/agua, Muelle con barco, Varadero con barco y grúa, edificios posicionados, pines, flechas curvas con etiquetas de posta y HUD flotante.
3. **Arquitectura extensible de edificios:** Definir los edificios/dependencias de forma declarativa (coordenadas, tipo, puestos) para incorporar en etapas futuras **Taller**, **Máquinas**, **Taller de Soldadura** y nuevas áreas sin reescribir el mapa.
4. **Capa `Vista de Barcos` (`Muelle`, `Varadero`, `Puerto Aldana`):** Botón/toggle que consulta la base de datos real (`ships`, `ship_visits`, `ship_stays`) y muestra los buques en **Muelle**, en **Varadero** y un marcador externo sobre la línea del agua (río abajo, fuera del predio) para **Puerto Aldana** (`PUERTO 1RA..7MA ALDANA`).

**Fuera de alcance:**
- Habilitar operativamente los módulos futuros (*Taller*, *Máquinas*, *Taller de Soldadura*); solo queda prevista su estructura en el catálogo del plano.
- Modificar tablas de Supabase o la lógica operativa de `/barcos` (`Ships.jsx`).

## 2. Tablero de Subetapas
| Sub | Tareas | Capa | Archivos clave | Criterio de cierre (SKL-007) | Estado | Evidencia | Commit |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **1.1** | Promover Vista Simple a ítem propio en Sidebar (`/admin?tab=vista_simple`) y redirigir `handleTraceFlowInMap` | Navegación + UI | `navigationCatalog.js`, `AdminDashboard.jsx`, `featureMap.config.json` | 1 clic desde Sidebar abre el plano; `build` + `lint` + `check:hygiene` OK | `[x]` | `navigationCatalog.js` (`admin.vista_simple`), `AdminDashboard.jsx` (tab directo, sin `alertsView`), `featureMap.config.json` (12/43); `build` + `oxlint` (0 err) + `vitest` (449/449) + `check:hygiene` OK | pendiente |
| **1.2** | Catálogo extensible de edificios + capa `Vista de Barcos` (`MUELLE`, `VARADERO`, `ALDANA`) en servicio | Capa 1 + Servicios | `shipyardProcessCatalog.js`, `shipyardLayersRules.js`, `shipyardMapService.js` | Smoke Node (`error === null`, barcos clasificados) + `build` OK | `[x]` | `SHIPYARD_BUILDINGS` (12 edificios c/ `coords`, `dependencyType`, `planned` incl. `taller`, `maquinas`, `taller_soldadura`), `SHIPYARD_LAYER_SHIPS` + `SHIPYARD_MAP_ZONES`, `classifyShipMapZone`/`buildShipyardShipsLayer`, `shipyardMapService.js` (`MUELLE: 2`, `VARADERO: 1`, `ALDANA: 0`); `vitest` (6/6) + `build` + `oxlint` (0 err) OK | pendiente |
| **1.3** | Plano Isométrico SVG fiel al concepto (agua, muelle, varadero, edificios, pines, flechas curvas y HUD) | Capa 2 (Visual) | `ShipyardBuildingPlan.jsx` + subcomponentes `≤ 300L` | Plano isométrico interactivo y extensible; `build` + `lint` OK | `[x]` | `ShipyardBuildingPlan.jsx` + `ShipyardIsoTerrain.jsx` + `ShipyardIsoBuildings.jsx` + `ShipyardIsoFlowEdges.jsx` (todos `≤ 250L`); río/muelle/varadero+grúa, `coords` declarativos, `planned` previstos, pines, flechas curvas y HUD; `build`, `oxlint` (0 err), `vitest` (453/453), `sync:meta` y `check:hygiene` OK | pendiente |
| **1.4** | Botón `Vista de Barcos` + marcador externo `Puerto Aldana` + inspector de buques y edificios | Capa 2 + 3 | `ShipyardLayerToggle.jsx`, `ShipyardLayersView.jsx`, `ShipyardBuildingDetail.jsx` | Toggle `Vista de Barcos` operativo con datos reales; `build`, `lint`, `sync:meta`, `check:hygiene` OK | `[ ]` | — | pendiente |
