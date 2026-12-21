# PLAN-004 — Planilla Orgánica de Dictado de Tanques (`TANQUES_PRUEBAS` · `SKL-012` + `SKL-019`)

Rama: `refactor/chasis-core-portable` · Creado: 2026-12-15 · Skills rectoras: `SKL-008`, `SKL-012`, `SKL-019`, `SKL-020`, `SKL-007`

## 1. Objetivo y alcance
- **Objetivo principal:**
  Transformar el flujo de dictado por voz de `TANQUES_PRUEBAS` en una experiencia orgánica de **3 pasos sin fricción** (Dictar → Planilla sugerida editable in-situ → Confirmar una sola vez), corrigiendo el falso negativo de `gpt-4o-mini` cuando el buque no tiene tanques cargados y reemplazando las tarjetas apiladas por una **planilla tabular completa** (`SKL-012`).
- **Fuera de alcance:**
  - Cambios en tablas o migraciones SQL de Supabase (`work_orders`, `ships.technical_specs.tanks_inventory` y `audit_logs` ya soportan el contrato).
  - Cambios en la Bitácora ya archivada (`ShipVisitBitacoraTankTestCard.jsx`) o en otros contextos de voz fuera de `TANQUES_PRUEBAS`.
  - `git commit` o `git push` sin confirmación explícita del usuario.

## 2. Comportamiento objetivo (acordado con el usuario)
1. **Un solo punto de entrada:** El Jefe de Obra dicta o escribe directo en la tarjeta sin tener que responder antes *"Sí / No"* ni cargar tanques en otra pantalla.
2. **Matching automático + propuesta completa:**
   - **Si el tanque existe en el buque:** se marca `✓ En ficha`, pre-carga datos del inventario y tilda las pruebas dictadas (`Neum.` / `Hidr.`). Si difiere la capacidad, alerta la discrepancia en la misma fila.
   - **Si el tanque NO existe (o el buque tiene 0 tanques):** no bloquea ni pide cargarlos aparte; arma la fila completa sugerida con badge `+ Nuevo (se creará)` editable in-situ.
3. **Planilla única editable in-situ (`CanonicalTankTestVoicePreview.jsx`):**
   - Columnas: `Estado` · `Tipo` · `Zona` · `Lugar` · `Cap. (m³)` · `Neum.` · `Hidr.` · `Resultado` (`OK` / `Con novedad`) · `Observación` · `Quitar`.
   - Botón `+ Agregar fila` siempre disponible y enlace discreto `No se hicieron pruebas` para respuesta negativa.
4. **Confirmación atómica única:** `Confirmar y Guardar (N pruebas · M tanque(s) nuevo(s))` crea/actualiza los tanques nuevos en el buque y archiva las pruebas en la OT y Bitácora.

## 3. Dependencias y restricciones
- Respetar límites de `check:hygiene --strict`: `≤250L` (`lib/`, `services/`), `≤300L` (`components/`), cero `supabase.from()` fuera de `repositories/`, candado `FL-030` (`voice-tabulator-3layers`).
- `INDICE_METADATOS.md`: regenerar con `npm.cmd run sync:meta` en `app/`.
- Ejecutar **una subetapa por turno/etapa** con verificación completa (`SKL-007`).

## 4. Tablero
| Sub | Tareas | Capa | Archivos | Por qué en este orden | Criterio de cierre (`SKL-007`) | Estado `[ ]/[~]/[x]` | Evidencia | Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **1.1** | T1, T2 | Capa 1 (Prompt IA, Parser y Contexto `TANQUES_PRUEBAS`) | `app/src/lib/voiceTabulator/contexts/tanquesPruebasParser.js`, `app/src/lib/voiceTabulator/contexts/tanquesPruebasContext.js`, `app/tests/unit/tanquesPruebasVoiceContext.test.js` | Corrige la causa raíz (`SKL-020`) del falso `"No se hicieron"` en `gpt-4o-mini` y asegura la propuesta completa cuando hay tanques existentes + nuevos o buque vacío antes de rediseñar la UI. | Prompt instruye crear `items` con `answer:"SI"` aun con inventario vacío; caso mixto (1 en ficha + 1 nuevo) y buque vacío pasan en Vitest + `build` + `lint` + `check:hygiene`. | `[x]` | `vitest` (8/8), `build`, `lint`, `check:hygiene --strict` | pendiente |
| **1.2** | T3, T4 | Capa 2 / Capa 3 (Planilla Única In-Situ + Flujo Orgánico) | `app/src/components/canonical/CanonicalTankTestVoicePreview.jsx`, `app/src/components/canonical/CanonicalTankTestResolutionCard.jsx`, `app/src/components/canonical/CanonicalVoiceTabulatorPanel.jsx` | Construye la grilla tabular de 9 columnas (`SKL-012`), elimina el bloqueo cuando faltan tanques en el buque y deja un único botón de confirmación atómica. | Vista planilla con `✓ En ficha` / `+ Nuevo (se creará)` / `Neum.` / `Hidr.` / `m³` / `Resultado` / `Observación`; `+ Agregar fila` siempre visible; archivos `≤300L`; `vitest` + `build` + `lint` + `check:hygiene --strict` en verde. | `[x]` | `vitest` (438/438), `build`, `lint`, `check:hygiene --strict` | pendiente |

## 5. Estado del plan: Todas las subetapas completadas (listo para prueba visual, commit y push)
