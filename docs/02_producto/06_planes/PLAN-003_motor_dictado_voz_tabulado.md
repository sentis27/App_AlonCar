# PLAN-003 — Motor General de Dictado por Voz → Datos Tabulados (`SKL-019` + `SKL-012`)

Rama: `refactor/chasis-core-portable` · Creado: 2026-12-15 · Skills rectoras: `SKL-019`, `SKL-012`, `SKL-014`, `SKL-008`, `SKL-007`

## 1. Objetivo y alcance
- **Objetivo principal:**
  Diseñar e implementar un **Motor General de Dictado por Voz → Datos Tabulados** en 3 Capas Soldadas (`SKL-019`) + candado mecánico (`FL-029`), gobernado desde `permissionsEngine.js` y conectado inicialmente al contexto `TANQUES_PRUEBAS` (`CanonicalTankTestResolutionCard.jsx` en Dashboard y Campana de Notificaciones), dejando el registro extensible para `OT_AMPLIACION_DETALLE`, `BITACORA_VISITA`, `HORAS_PARTE`, `COMPRAS_PEDIDO` y el futuro módulo **Asistente de Jefe de Obra**.
- **Fuera de alcance (Etapa 1):**
  - Conectar en UI los contextos secundarios (`OT_AMPLIACION_DETALLE`, `BITACORA_VISITA`, `HORAS_PARTE`, `COMPRAS_PEDIDO`) — quedan declarados en el registro para Etapa 2.
  - Migraciones SQL innecesarias (`system_prompts`, `ai_processing_logs`, `system_settings` y `work_orders.tank_test_results` JSONB ya soportan el contrato).
  - `git commit` o `git push` sin confirmación explícita del usuario.

## 2. Decisiones de negocio y técnicas confirmadas (`SKL-019` Fase 0)
1. **Permisos extensibles (`permissionsEngine.js`):**
   - `canUseVoiceTabulator` habilitado por defecto para **Jefes de Obra** (`JEFE_OBRA_*`, incluye **Martín Obregozo**), **Gerencia** (`DIRECCION_OPERACIONES` / Hugo Obregozo), **Jorge Sentis** (`ADMIN_GENERAL` / `SUPERVISION_OBRA` / `SUPERVISOR_COMPRAS`) y **Oficina Técnica** (`OFICINA_TECNICA` / Omar Christensen).
   - Estructura extensible por configuración (`extraEnabledRoleKeys` en config compartida y/o token `'tools.voice_tabulator'` en `allowed_sections`) para habilitar con un clic a cualquier otro operario/puesto en el futuro, sin quitarle a Sabrina su tabulador actual en `/horas`.
2. **Guía proactiva de tanques faltantes o inconsistentes (`TANQUES_PRUEBAS`):**
   - Si el usuario dicta un tanque que **no existe** en `ships.technical_specs.tanks_inventory` (o dicta una capacidad/atributo que difiere), el motor no descarta ni guarda a ciegas: alerta la diferencia en la **vista previa editable** y ofrece crear/actualizar ese tanque en la ficha del buque + registrar la prueba en una sola confirmación atómica (cero datos sueltos, cero saltos de etapa).
3. **Campos proactivos por tanque (`work_orders.tank_test_results` JSONB):**
   - Cada ítem de prueba de tanque soporta `resultado` (`OK` | `CON_NOVEDAD`) y `observacion` individual por tanque además de `tank_test_notes` general de la OT, reflejándose en `ShipVisitBitacoraTankTestCard.jsx` sin requerir migración SQL.
4. **Ergonomía (`SKL-012`):**
   - En `CanonicalTankTestResolutionCard.jsx` (Dashboard + Campana) se despliega **inline** dentro de la tarjeta (`🎙️ Dictar y Tabular` → transcripción editable → vista previa tabulada editable → confirmación explícita). `CanonicalVoiceTabulatorPanel.jsx` soporta además modo `modal` para futuros contextos.
5. **Configuración IA compartida + fallback local determinístico:**
   - La configuración operativa (`mode`, `model`, `temperature`, `enabledContexts`, `enabledRoleKeys`) se persiste en `system_settings` (`key: 'ai_voice_tabulator_config'`) para que aplique a todos los dispositivos del astillero (nunca se guardan API keys en BD).
   - Si no hay proveedor IA configurado o falla la red, el motor cae automáticamente al **parser determinístico local** desde el día 1.

## 3. Dependencias y restricciones
- Respetar límites de `check:hygiene --strict`: `≤200L` (`schemas/`, `repositories/`), `≤250L` (`lib/`, `hooks/`, `services/`), `≤300L` (`components/`), cero `supabase.from()` fuera de `repositories/`, cero imports UI cruzados.
- `AiGovernancePanel.jsx` (`359L` actuales) deberá modularizarse en subpiezas `≤300L` en Subetapa 1.4 preservando paridad total (`SKL-018`).
- `INDICE_METADATOS.md`: regenerar siempre con `npm.cmd run sync:meta` en `app/`.
- Ejecutar **una subetapa por chat** (`SKL-008 §2b`).

## 4. Tablero
| Sub | Tareas | Capa | Archivos / Tablas | Por qué en este orden | Criterio de cierre (`SKL-007`) | Estado `[ ]/[~]/[x]` | Evidencia | Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **1.1** | T1, T2, T3, T4 | Capa 0 / Capa 1 (Cimiento, Permisos y Motor Base) | `app/src/lib/permissionsEngine.js`, `app/src/schemas/aiGovernance.schema.js`, `app/src/repositories/aiGovernanceRepository.js`, `app/src/lib/voiceTabulator/voiceTabulatorRegistry.js`, `app/src/lib/voiceTabulator/voiceTabulatorEngine.js`, `app/tests/unit/voiceTabulatorCore.test.js` | Construye permisos extensibles, contratos Zod, config compartida en `system_settings`, registro de contextos y orquestador híbrido sin acoplarlo a UI (`P3`). | `canUseVoiceTabulator` cubriendo puestos actuales + extensión por config; registro multi-contexto + engine híbrido con fallback local y log; Vitest + `build` + `lint` + `check:hygiene` en verde. | `[x]` | `voiceTabulatorCore.test.js` (4/4), `vitest` (429/429), `vite build` OK, `oxlint` 0 err, `sync:meta` OK, `check:hygiene --strict` OK | |
| **1.2** | T5, T6, T7 | Capa 1 / Capa 2 (Contexto `TANQUES_PRUEBAS` + Servicio Atómico) | `app/src/lib/voiceTabulator/contexts/tanquesPruebasContext.js`, `app/src/lib/voiceTabulator/contexts/tanquesPruebasParser.js`, `app/src/lib/shipTanksEngine.js`, `app/src/services/tankTestsWorkflowService.js`, `app/src/components/ships/ShipVisitBitacoraTankTestCard.jsx`, `app/tests/unit/tanquesPruebasVoiceContext.test.js` | Aísla y verifica el parseo naval `es-AR`, el matching/alta-actualización guiada contra inventario del buque y el guardado atómico antes de conectar la UI. | Frase literal (`gasoil popa estribor 5.7 m3 sin complicaciones`), multi-tanque, negativo, barco sin inventario y discrepancias verificados en Vitest + `build` + `lint` + `check:hygiene` en verde. | `[x]` | `tanquesPruebasVoiceContext.test.js` (5/5), `vitest` (434/434), `vite build` OK, `oxlint` 0 err, `sync:meta` OK, `check:hygiene --strict` OK | |
| **1.3** | T8, T9, T10 | Capa 3 (Pieza Visual Única + Conexión `TANQUES_PRUEBAS`) | `app/src/components/canonical/CanonicalVoiceTabulatorPanel.jsx`, `app/src/components/canonical/CanonicalTankTestVoicePreview.jsx`, `app/src/components/canonical/CanonicalTankTestResolutionCard.jsx` | Construye la UI canónica reutilizable (inline + soporte modal, cero escritura ciega, `SKL-012`) y la conecta en una única tarjeta que propaga a Dashboard y Campana. | Flujo inline completo en Dashboard y Campana; visible solo con `canUseVoiceTabulator`; todos los archivos `≤300L`; `vitest` + `build` + `lint` + `check:hygiene` en verde. | `[x]` | `CanonicalVoiceTabulatorPanel.jsx` (234L), `CanonicalTankTestVoicePreview.jsx` (257L), `CanonicalTankTestResolutionCard.jsx` (285L); `vitest` (434/434), `vite build` OK, `oxlint` 0 err, `sync:meta` OK, `check:hygiene --strict` OK | |
| **1.4** | T11, T12, T13, T14 | Capa 4 (Consola `/admin?tab=ia` + Edge Function + Candado `FL-030`) | `supabase/functions/parse-crew-message/index.ts`, `app/src/components/AiGovernancePanel.jsx`, `app/src/components/admin/ai/AiProviderConfigCard.jsx`, `app/src/components/admin/ai/AiPromptsVersionCard.jsx`, `app/src/components/admin/ai/AiSandboxAndLogsSection.jsx`, `docs/02_producto/estandares/08_FEATURES_LOCK.md`, `docs/02_producto/estandares/00_INDICE_DE_MODULOS_Y_CLASIFICACION.md`, `app/tests/contracts/approvedFeatures.contract.test.js`, `app/scripts/hygiene.config.json` | Cierra gobernanza compartida multi-contexto en `/admin?tab=ia` (prompts, sandbox, habilitación por puesto, logs) y blinda todo el patrón con `FL-030` (siguiente ID libre tras `FL-029` Zona 0). | Paridad `/admin?tab=ia` (`SKL-018`), `FL-030` activo en `approvedFeatures.contract.test.js` y `hygiene.config.json` (`voice-tabulator-3layers`), `sync:meta` + `check:hygiene` en verde (`0` err). | `[x]` | `AiGovernancePanel.jsx` (206L), `AiProviderConfigCard.jsx` (195L), `AiPromptsVersionCard.jsx` (77L), `AiSandboxAndLogsSection.jsx` (175L); `vitest` (435/435), `vite build` OK, `oxlint` 0 err, `sync:meta` OK, `check:hygiene` 0 err (1 alerta diffGuard esperada por extracción de `<th>` a `AiSandboxAndLogsSection.jsx`) | |

## 5. Estado de cierre — PLAN-003
- **Todas las subetapas (1.1, 1.2, 1.3, 1.4) completadas `[x]`.**
- Listo para revisión en `/admin?tab=ia` y tarjetas de prueba de tanques, y posterior `git commit` / `git push` cuando el usuario lo confirme.
