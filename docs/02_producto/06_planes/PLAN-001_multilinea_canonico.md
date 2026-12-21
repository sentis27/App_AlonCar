# PLAN-001 — Salto de renglón canónico (`Ctrl/Shift + Enter`) en texto libre

Rama: `refactor/chasis-core-portable` · Skills: SKL-019, SKL-014, SKL-008, SKL-012/013, SKL-018 · Contrato: `FL-028`

## Decisiones aprobadas
- `Ctrl+Enter` / `Shift+Enter` insertan `\n` en el cursor. `Enter` simple conserva la acción rápida (en grillas: guarda y baja una fila).
- En grillas `CARGA_EDICION`, la celda mantiene tamaño fijo (cero crecimiento de ancho ni alto, cero desplazamiento de filas/columnas). En reposo se trunca en una línea; al acercar el puntero se abre una ventanita flotante en portal (`CanonicalMultilineCellPreview`, inspirada en `CanonicalOtBadge`) con todos los renglones; al hacer doble clic el editor (`CanonicalMultilineInput variant="grid-cell"`) también se abre en ventanita flotante en portal anclada sobre la celda.
- Los saltos de línea se respetan en pantalla (`whitespace-pre-line`), PDF, Excel y WhatsApp.
- Sin cambios de esquema: las columnas de texto libre son `TEXT` sin límite (verificado en `supabase/migrations`: `notes`, `observations`, `comments`, `description`, `message_body`, `alert_message`, `reason`, `review_reason`, `billing_notes`, `fixed_notes`, `direct_observations`, `specific_observations`, entre otras).

## Etapas
| # | Etapa | Estado |
|---|---|---|
| 0 | Inventario cerrado + persistencia de `\n` | HECHA (este documento) |
| 1 | Capa 1: `lib/multilineKeyHandler.js`, `CanonicalMultilineInput` (variantes), `CanonicalMultilineText` | HECHA (`ee1b341`) |
| 2 | Grillas `CARGA_EDICION` (`useSpreadsheetGrid` / `useGridNavigation`, 14 consumidores) | HECHA (`6202f69..8b1db80`) |
| 3 | Modales y paneles (3a Admin/Compras/Control de Gastos, 3b Labor/Personal/Pañol, 3c Buques/OTs/Terceros/Tesorería/Resumen) | HECHA (3a `af27938..9e03ebf` · 3b `e01716a..c8daa19` · 3c `88a8b02..c411930`) |
| 4 | Bandejas de mensajes y alertas + visualización | HECHA (4a `69d7516` · 4b `3424dcd` · 4c `fcf7d76`) |
| 5 | Contrato `FL-028` en `repo-hygiene.mjs` y `approvedFeatures.contract.test.js` | HECHA (`FL-028` blindado) |

## Inventario A — Motor de grillas (Etapa 2)
- Motor: `hooks/useSpreadsheetGrid.js`, `hooks/grid/useGridNavigation.js`. Con `isEditingInput` (`INPUT|SELECT|TEXTAREA`) la navegación ignora las teclas, por lo que `Shift+Enter` en edición no choca. Fuera de edición, `Shift+Enter` sigue moviendo hacia arriba (L229).
- Consumidores (inventario empírico de los 14 consumidores):
  - Con editor de texto libre en grilla (migran): **Labor** (`LaborLogsTableRow` + `LaborRowTrailingCells` · `notes`), **Pañol** (`PanolMovimientosPanel` · `notes`, `GasTraceabilityGrid` · `notes`), **Compras** (`ComprasRowCells` · `observations`, `ComprasProveedoresPanel` · `observations`), **OTs** (`WorkOrdersUnificadoPanel` · `description`), **Terceros** (`TercerosFilasPanel` · `direct_observations`).
  - Excluidos (sin editor de texto libre en grilla): `PanolCatalogGrid` (nombre MAYÚSCULAS + numéricos), `ShipsArmadoresPanel`, `ShipsBarcosPanel`, `ShipsEstadiasPanel` (`stay.notes` solo lectura, ventanita hover opcional), `PersonalNominaRowCells` / `usePersonalNominaActions`, `PersonalTarifarioPanel`.
- Orden: Labor → Pañol → Compras → Buques → Personal → OTs → Terceros.

## Inventario B — `<textarea>` crudos (Etapa 3, migrar todos)
- 3a: `AdminMaterialPricingPolicyCard:232`, `AdminRolesMatrixPanel:1086,1099`, `AdminWorkflowTriggerModals:161`, `SilenceComplianceAlertModal:108`, `AiGovernancePanel:242,271`, `ComprasSettingsPanel:377,654`, `PartialDeliveryModal:139`, `CostControlClarificationModal:168`, `CanonicalRequestExpansionModal:124`
- 3b: `LaborModals:812`, `LaborTabulatorPanel:18`, `PanolModals:312,422`
- 3c: `BillingLineItemsBlock:24`, `BillingPreSendReviewModal:129`, `ShipsModals:1115`, `TercerosPrcAnnulModal:90`, `TercerosPrcIssueModal:241`, `TesoreriaCcModal:238`, `BillingExpansionAlertsCard:165`, `ForemanBillingExpansionModal:117`, `OtCatalogEditor:132,138,144`, `WorkOrdersModals:974`, `WorkOrdersUnificadoPanel:283`
- Ya migrados: `CanonicalShipTanksEditor`, `CanonicalTankTestResolutionCard`, `LaborReviewChatCard`.

## Inventario C — `<input type="text">` candidatos a texto libre (Etapa 3, confirmar campo por campo)
Filtro: `<input type="text">` cuyo contexto cercano menciona observ/nota/coment/descrip/mensaje/motivo/detalle. Cada línea se confirma al abrir el archivo (algunas pueden ser filtros o búsquedas de una línea y se excluyen).
- 3a: `AdminComplianceFilterBar:46`, `AdminWorkflowTriggersMatrixPanel:155`, `ComprasOcrPanel:159,304`, `ComprasProveedoresPanel:183,201,205,882`, `OrderAttachmentsModal:190`, `OrderFormModal:392`, `CostControlMaterialRow:227`
- 3b: `LaborResumenContratadosTable:213`, `LaborClockAssignSheet:269`, `LaborCrewRow:254`, `LaborModals:167,177,192,329`, `GasFinalReturnModal:235`, `GasSupplierMovementModal:196,287`, `MultiWithdrawalModal:251`, `PanolBasketFastEntryCard:213`, `PanolModals:215,221`, `PanolMovimientosPanel:1039`, `StockAdjustModal:242`, `StockAuditBatchModal:239`, `PersonalDeactivateWorkerModal:85`
- 3c: `BillingVisitPaymentForm:158,162`, `BillingVisitPaymentsPanel:240`, `ShipMovementFormModal:228`, `ShipsModals:713,779,785`, `ShipVisitBitacoraDocsSection:92`, `ShipVisitUndockDateCard:73`, `TercerosCcAccountModal:174`, `TercerosCcPaymentModal:245`, `TercerosCcRateAndEntryModals:102,106,221,226,227`, `TercerosPrcIssueModal:260`, `TercerosFilasPanel:589`, `TercerosModals:727,737,798,848`, `TercerosVoucherCrossChangeModal:128`, `TesoreriaContratadosInlineRow:162`, `TesoreriaCcModal:232`, `OtCatalogLineItemsTable:129`, `OtCatalogModal:142`, `ReopenWorkOrderModal:152`, `WorkOrderSeparateModal:255`, `WorkOrdersModals:756,766`, `WorkOrderUnifyModal:277`
- Etapa 4 (bandejas): `DashboardShipWorkflowAlertsCard:203,230,257,261`, `DashboardUndockAndZarpeAlertsBlock:66`, `Stage3AlertsTray`, `CanonicalNotificationBell`, `CanonicalTercerosAlertsCard`, `BillingExpansionAlertsCard`.

## Inventario D — Visualización (Etapa 4)
Solo hay 22 usos de `whitespace-pre*` en `src`. Auditar los lugares donde se muestra texto libre guardado (tablas, tarjetas, bandejas, PDF `billingA4Layout`/`billingPrintHelper`, `exportEngine`, `complianceWhatsappEngine`) y usar `CanonicalMultilineText` o el equivalente del motor.

## Contrato FL-028 (Etapa 5)
- `repo-hygiene.mjs`: prohibir `<textarea` y `<input type="text">` de texto libre fuera de `components/canonical/`, con lista de excepciones explícita.
- `approvedFeatures.contract.test.js`: verificar que existen `multilineKeyHandler.js`, `CanonicalMultilineInput` y `CanonicalMultilineText`, y que los archivos migrados los importan.
