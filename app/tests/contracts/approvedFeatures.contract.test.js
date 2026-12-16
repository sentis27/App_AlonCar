/**
 * approvedFeatures.contract.test.js
 * Suite determinística de Contratos Funcionales Blindados (Candado #1 · 08_FEATURES_LOCK.md).
 *
 * Corre en < 1s dentro de `npm.cmd run check:hygiene` (0 tokens de IA).
 * Si un refactor o edición borra una columna, rompe un prop o reintroduce una columna trampa,
 * esta suite falla en rojo y frena la entrega antes de llegar al usuario.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import {
  PurchaseOrderSchema,
  WorkerSchema,
  LaborLogSchema,
  SystemSettingSchema,
  OrganizationRoleSchema,
  AuditLogSchema,
  validatePayload,
  validatePartialPayload,
} from '../../src/schemas/index.js'
import {
  filterCanonicalMaterials,
  buildCanonicalOtBadgeData,
  formatCanonicalOtNumberLabel,
  formatCanonicalMaterialStock,
} from '../../src/lib/canonicalHelpers.js'
import { buildContractorCostBaskets } from '../../src/lib/panolBasketsEngine.js'
import { purchaseOrdersRepository } from '../../src/repositories/purchaseOrdersRepository.js'
import { auditService } from '../../src/lib/auditService.js'
import { dispatchMandadosService } from '../../src/services/comprasAuxService.js'
import { computeStepHelpPosition } from '../../src/lib/stepHelpPosition.js'
import { BUSINESS_HELP_REGISTRY, exportBusinessHelpForAI } from '../../src/lib/businessHelpRegistry.js'
import {
  NAVIGATION_MODULES,
  resolveModuleTab,
  buildSubmoduleUrl,
  getVisibleNavigationModules,
  resolveUserRolePerspective,
} from '../../src/lib/navigationCatalog.js'
import {
  normalizeAllowedSections,
  getModuleSelectionState,
  toggleModulePermission,
  toggleSubmodulePermission,
  isRouteAllowed,
  resolveUserCapabilities,
} from '../../src/lib/permissionsEngine.js'
import {
  CLEAR_FILTER_BTN_CLASS,
  resolveGridHistoryControl,
} from '../../src/lib/filterThemeConstants.js'
import {
  getTodayArIso,
  formatDateAr,
  formatDateTimeAr,
  buildArTimestampIso,
} from '../../src/lib/dateTimeCanonical.js'
import { matchesUniversalSearch } from '../../src/lib/searchEngine.js'
import {
  enrichLaborLogs,
  computeShipManagerialSummary,
} from '../../src/lib/managerialSummaryService.js'
import { computeHorasKpis, filterResumenLaborRows } from '../../src/lib/resumenHojaFilters.js'
import { buildHoursHoverSummary } from '../../src/lib/resumenCostHoverHelpers.js'
import { computeOtUnvaluedBreakdown } from '../../src/lib/billingSheetMath.js'
import { executeBatchedQuery } from '../../src/repositories/_baseRepositoryHelpers.js'
import { computeEffectiveVisibleCount } from '../../src/hooks/useProgressiveRows.js'
import {
  DEFAULT_HISTORY_RANGE,
  DEFAULT_PROGRESSIVE_INITIAL,
  DEFAULT_PROGRESSIVE_BATCH,
  buildDateRangeOption,
} from '../../src/lib/gridPerformanceHelpers.js'
import {
  buildThirdPartyCcLedger,
  computePaymentNetUsd,
} from '../../src/lib/thirdPartyCcEngine.js'
import {
  computeSheetStats,
  buildColumnRange,
  buildSelectionTsv,
  parseSheetNumber,
  sortRowsByColumn,
} from '../../src/lib/sheetSelectionEngine.js'
import {
  isNewlineChord,
  applyMultilineKeyDown,
  shouldShowMultilinePreview,
} from '../../src/lib/multilineKeyHandler.js'
import { listVoiceTabulatorContexts } from '../../src/lib/voiceTabulator/voiceTabulatorRegistry.js'
import { canRoleUseVoiceTabulator } from '../../src/lib/voiceTabulator/voiceTabulatorPermissions.js'
import { VoiceTabulatorConfigSchema } from '../../src/schemas/aiGovernance.schema.js'
import '../../src/lib/voiceTabulator/contexts/tanquesPruebasContext.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_DIR = path.resolve(__dirname, '../..')
const ROOT_DIR = path.resolve(APP_DIR, '..')
const LOCK_PATH = path.join(ROOT_DIR, 'docs/02_producto/estandares/08_FEATURES_LOCK.md')

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8')
}

function parseFeaturesLockManifest() {
  const raw = fs.readFileSync(LOCK_PATH, 'utf8')
  const entries = []
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\|\s*(FL-\d+)\s*\|\s*([^|]+)\|\s*([^|]+)\|\s*([^|]+)\|\s*(blindado|pendiente_fix)\s*\|\s*`?(FL-\d+)`?\s*\|/)
    if (m) {
      entries.push({
        id: m[1].trim(),
        module: m[2].trim(),
        summary: m[3].trim(),
        surface: m[4].trim(),
        status: m[5].trim(),
        testId: m[6].trim(),
      })
    }
  }
  return entries
}

const MANIFEST_ENTRIES = parseFeaturesLockManifest()
const STATUS_BY_ID = new Map(MANIFEST_ENTRIES.map((e) => [e.id, e.status]))

const COVERED_CONTRACT_IDS = new Set([
  'FL-001',
  'FL-002',
  'FL-003',
  'FL-004',
  'FL-005',
  'FL-006',
  'FL-007',
  'FL-008',
  'FL-009',
  'FL-010',
  'FL-011',
  'FL-012',
  'FL-013',
  'FL-014',
  'FL-015',
  'FL-016',
  'FL-017',
  'FL-018',
  'FL-019',
  'FL-020',
  'FL-021',
  'FL-022',
  'FL-023',
  'FL-024',
  'FL-025',
  'FL-026',
  'FL-027',
  'FL-028',
  'FL-029',
  'FL-030',
])

describe('Candado #1 — Contratos Funcionales Blindados (08_FEATURES_LOCK)', () => {
  it('FL-001: rechaza columnas trampa en esquemas Zod críticos (incluyendo purchase_orders.notes)', () => {
    const poTrap = validatePayload(PurchaseOrderSchema, {
      material_name_raw: 'ELECTRODO 6013',
      quantity: 10,
      status: 'PEDIR',
      notes: 'columna inexistente en Supabase',
    })
    expect(poTrap.success).toBe(false)
    expect(poTrap.error).toContain('notes')

    const poPartialTrap = validatePartialPayload(PurchaseOrderSchema, {
      status: 'RECIBIDO',
      notes: 'columna inexistente',
    })
    expect(poPartialTrap.success).toBe(false)
    expect(poPartialTrap.error).toContain('notes')

    const poValid = validatePayload(PurchaseOrderSchema, {
      material_name_raw: 'ELECTRODO 6013',
      quantity: 10,
      status: 'PEDIR',
      observations: 'Solicitud directa generada desde Pañol',
    })
    expect(poValid.success).toBe(true)

    expect(validatePayload(WorkerSchema, { name: 'TEST', first_name: 'X' }).success).toBe(false)
    expect(validatePayload(LaborLogSchema, { profile_id: 'x', hours_worked: 4 }).success).toBe(false)
    expect(validatePayload(SystemSettingSchema, { id: '1', key: 'k', value: {} }).success).toBe(false)
    expect(validatePayload(OrganizationRoleSchema, { id: '1', role_key: 'r', role_title: 't' }).success).toBe(false)
    expect(validatePayload(AuditLogSchema, { entity: 'x', action: 'UPDATE' }).success).toBe(false)
  })

  it('FL-002: CanonicalOtBadge garantiza vista flotante (tooltip) enriquecida para toda OT y estado Sin OT', () => {
    const withWo = buildCanonicalOtBadgeData({
      wo: { id: 'wo-1', ot_number: '104', title: 'CAMBIO CHAPA CASCO', description: 'Chapa naval 8mm babor', foreman_name: 'CAMADELLI' },
      ship: { id: 'ship-1', name: 'BP ALFA' },
      workItems: [],
      workOrders: [],
    })
    expect(withWo.hasWo).toBe(true)
    expect(withWo.otNumber).toBe('104')
    expect(withWo.tooltip).toContain('OT #104')
    expect(withWo.tooltip).toContain('CAMBIO CHAPA CASCO')
    expect(withWo.tooltip).toContain('BP ALFA')

    const sinWo = buildCanonicalOtBadgeData({ wo: null })
    expect(sinWo.hasWo).toBe(false)
    expect(sinWo.tooltip).toContain('Sin OT')

    const badgeSrc = readRepoFile('app/src/components/canonical/CanonicalOtBadge.jsx')
    expect(badgeSrc).toContain('buildCanonicalOtBadgeData')
    expect(badgeSrc).toContain('title={data.tooltip}')
  })

  it('FL-003: CanonicalMaterialPicker filtra sin tildes/mayúsculas, prioriza startsWith y formatea stock', () => {
    const catalog = [
      { id: 'm1', name: 'OXIGENO TUBO 10M3', rubro: 'GASES', category: 'GASES', current_stock: 12, minimum_stock: 4, requires_stock_control: true, unit_measure: 'tubo' },
      { id: 'm2', name: 'CHAPA NAVAL 8MM', rubro: 'ACERO', category: 'MATERIALES', current_stock: 2, minimum_stock: 5, requires_stock_control: true, unit_measure: 'unidad' },
      { id: 'm3', name: 'DISCO CORTE CHAPA 7"', rubro: 'ABRASIVOS', category: 'CONSUMIBLES', current_stock: 0, minimum_stock: 0, requires_stock_control: false, unit_measure: 'unidad' },
    ]

    const resChapa = filterCanonicalMaterials(catalog, 'chapa')
    expect(resChapa.map((m) => m.id)).toEqual(['m2', 'm3'])

    const resRubro = filterCanonicalMaterials(catalog, 'oxígeno')
    expect(resRubro.map((m) => m.id)).toEqual(['m1'])

    expect(formatCanonicalMaterialStock(catalog[0]).tone).toBe('ok')
    expect(formatCanonicalMaterialStock(catalog[1]).isCritical).toBe(true)
    expect(formatCanonicalMaterialStock(catalog[2]).label).toBe('S/C')

    const pickerSrc = readRepoFile('app/src/components/canonical/CanonicalMaterialPicker.jsx')
    expect(pickerSrc).toContain('createPortal')
    expect(pickerSrc).toContain('filterCanonicalMaterials')
    expect(pickerSrc).toContain('ArrowDown')
  })

  it('FL-004: PanolCatalogGrid conserva todas las columnas canónicas de Catálogo & Stock + Precios y (?) solo Admin', () => {
    const src = readRepoFile('app/src/components/panol/PanolCatalogGrid.jsx')
    const modalSrc = readRepoFile('app/src/components/panol/MaterialCatalogFormModal.jsx')
    const requiredHeaders = [
      'Material / Insumo',
      'Rubro Técnico',
      'Categoría',
      'Unidad',
      'Peso (kg)',
      'Stock Actual',
      'Stock Mín.',
      'Lleva Stock',
      'Precio AR$',
      '% Seg. Naval',
      'Costo US$',
      'Acciones',
    ]
    for (const header of requiredHeaders) {
      expect(src).toContain(header)
    }
    expect(src).toContain('CanonicalPriceHelpBadge')
    expect(src).toContain('{isAdmin && <CatalogPriceArsCell')
    expect(src).toContain('{isAdmin && <CatalogPriceUsdCell')
    expect(modalSrc).toContain('{isAdmin && (')
    expect(modalSrc).toContain('CanonicalPriceHelpBadge')
  })

  it('FL-005: BatchOrderWhatsAppModal + emitWhatsAppOrdersService actualizan estado a PEDIDO y auditan', () => {
    const serviceSrc = readRepoFile('app/src/services/comprasAuxService.js')
    expect(serviceSrc).toContain("status: 'PEDIDO'")
    expect(serviceSrc).toContain('auditService.logRowAction')

    const modalSrc = readRepoFile('app/src/components/compras/BatchOrderWhatsAppModal.jsx')
    expect(modalSrc).toContain('emitWhatsAppOrdersService')
  })

  it('FL-006: ContractorPickerModal preserva fallback seguro cuando no hay OT o contratistas filtrados', () => {
    const src = readRepoFile('app/src/components/ContractorPickerModal.jsx')
    expect(src).toContain('isOtBlank')
    expect(src).toContain('contractorGroups')
    expect(src).toContain('astilleroWorkers')
  })

  it('FL-007: repo-hygiene.mjs ejecuta la compuerta de límite de repositorios (cero bypass Supabase)', () => {
    const hygieneSrc = readRepoFile('app/scripts/repo-hygiene.mjs')
    expect(hygieneSrc).toContain('checkRepositoryBoundary')
    expect(hygieneSrc).toContain('DIRECT_DB_ACCESS_RE')
  })

  it('FL-008: paridad 1:1 entre todos los contratos "blindado" en 08_FEATURES_LOCK.md y esta suite', () => {
    expect(MANIFEST_ENTRIES.length).toBeGreaterThanOrEqual(8)
    const lockedIds = MANIFEST_ENTRIES.filter((e) => e.status === 'blindado').map((e) => e.id)
    for (const id of lockedIds) {
      expect(COVERED_CONTRACT_IDS.has(id)).toBe(true)
    }
  })

  // ============================================================================
  // CONTRATOS BLINDADOS DE REGRESIONES REPARADAS (FL-009..FL-013)
  // ============================================================================

  it('FL-009: botón 🛒 en Pañol Planilla abre QuickPurchaseModal (isOpen: true) y usa observations', () => {
    expect(STATUS_BY_ID.get('FL-009')).toBe('blindado')
    const panolSrc = readRepoFile('app/src/pages/Panol.jsx')
    const movSrc = readRepoFile('app/src/components/panol/PanolMovimientosPanel.jsx')
    const svcSrc = readRepoFile('app/src/lib/panolService.js')
    const auxSvcSrc = readRepoFile('app/src/services/comprasAuxService.js')
    expect(panolSrc).toContain("isOpen: true, urgency: 'SIN_APURO'")
    expect(movSrc).toContain("isOpen: true, urgency: 'SIN_APURO'")
    expect(svcSrc).toContain("observations: 'Solicitud directa generada desde Pañol'")
    expect(svcSrc).not.toMatch(/notes:\s*['"]Solicitud directa generada desde Pañol['"]/)
    expect(auxSvcSrc).not.toMatch(/\bnotes:\s*`(?:Saldo faltante|\$\{order\.notes)/)
    expect(auxSvcSrc).toContain('order.observations')
  })

  it('FL-010: Compras alta desde ?nuevo=true evalúa editingOrder?.id y limpia searchParams', () => {
    expect(STATUS_BY_ID.get('FL-010')).toBe('blindado')
    const modalsSrc = readRepoFile('app/src/components/compras/ComprasPedidosModals.jsx')
    const formSrc = readRepoFile('app/src/components/compras/OrderFormModal.jsx')
    const pageSrc = readRepoFile('app/src/pages/Compras.jsx')
    expect(modalsSrc).toContain('editingOrder?.id')
    expect(formSrc).toContain("order?.id ? 'Editar Pedido de Compra'")
    expect(formSrc).toContain("order?.id ? 'Actualizar Pedido'")
    expect(pageSrc).toContain("['nuevo', 'materialId', 'materialName', 'multiMaterials']")
    expect(pageSrc).toContain('{ replace: true }')
  })

  it('FL-011: PanolMovimientosPanel muestra Stock, orden Fecha->Barco->OT->Contratista->Material->Cant->Peso, Costo/Centro solo Admin, colSpan dinámico y filtro Sin Valor', () => {
    expect(STATUS_BY_ID.get('FL-011')).toBe('blindado')
    const movSrc = readRepoFile('app/src/components/panol/PanolMovimientosPanel.jsx')
    const toolbarSrc = readRepoFile('app/src/components/panol/PanolToolbar.jsx')
    expect(movSrc).toMatch(/<th[^>]*>[^<]*Stock/i)
    expect(movSrc).toContain('Nº Remito ✎')
    expect(movSrc).toContain('totalColSpan = isAdmin ? 14 : 12')
    expect(movSrc).toContain('colSpan={totalColSpan}')
    expect(movSrc).toContain('requires_stock_control')
    expect(movSrc).toContain('formatUnitMeasureShort')
    expect(movSrc).toContain("'S/C'")
    expect(movSrc).toContain('{isAdmin && <th')
    expect(movSrc).toContain('Costo US$')
    expect(movSrc).toContain('Centro de Costo ✎')
    expect(movSrc.indexOf('Contratista / Grupo ✎')).toBeGreaterThan(movSrc.indexOf('Orden de Trabajo (OT) ✎'))
    expect(movSrc.indexOf('Material Insumo ✎')).toBeGreaterThan(movSrc.indexOf('Contratista / Grupo ✎'))
    expect(toolbarSrc).toContain('Sin Valor ($0)')
  })

  it('FL-012: Planilla Pañol usa CanonicalMaterialPicker (sin UUID/datalist) y Canasta usa tooltip flotante de OT', () => {
    expect(STATUS_BY_ID.get('FL-012')).toBe('blindado')
    const movSrc = readRepoFile('app/src/components/panol/PanolMovimientosPanel.jsx')
    const mostradorSrc = readRepoFile('app/src/components/panol/PanolMostradorRapidoPanel.jsx')
    const cardSrc = readRepoFile('app/src/components/panol/PanolBasketFastEntryCard.jsx')
    expect(movSrc).toContain('CanonicalMaterialPicker')
    expect(movSrc).not.toContain('panol-materials-datalist')
    expect(movSrc).toContain("colDef.key === 'material_id'")
    expect(mostradorSrc).toContain('CanonicalOtBadge')
    expect(mostradorSrc).toContain('basket.otTooltip')
    expect(cardSrc).toContain('CanonicalOtBadge')
    expect(cardSrc).toContain('basket.otTooltip')

    const board = buildContractorCostBaskets({
      workers: [{ id: 'w1', name: 'PEREZ', work_group: 'TALLER SUR', admin_center: 'CONTRATISTA', status: 'ACTIVO', can_withdraw_materials: true }],
      ships: [{ id: 's1', name: 'BP ALFA' }],
      workOrders: [{ id: 'wo1', ship_id: 's1', ot_number: '205', title: 'REPARACION TIMON', foreman_name: 'CAMADELLI', status: 'En ejecución' }],
      workItems: [{ id: 'wi1', work_order_id: 'wo1', description: 'Desmontaje pala timón', contractors: ['TALLER SUR'], foreman_name: 'CAMADELLI', status: 'En ejecución' }],
      inventoryTx: [],
      materials: [],
    })
    const basket = board.activeContractors[0]?.shipGroups[0]?.baskets[0]
    expect(basket?.otTooltip).toContain('OT #205: REPARACION TIMON')
    expect(basket?.otTooltip).toContain('Desmontaje pala timón')
  })

  it('FL-013: MandadosModal y dispatchMandadosService pasan a PEDIDO (preservando PEDIDO INCOMPLETO) y auditan', async () => {
    expect(STATUS_BY_ID.get('FL-013')).toBe('blindado')
    const mandadosSrc = readRepoFile('app/src/components/compras/MandadosModal.jsx')
    const modalsSrc = readRepoFile('app/src/components/compras/ComprasPedidosModals.jsx')
    expect(mandadosSrc).toContain("status: 'PEDIDO'")
    expect(modalsSrc).toContain("'PEDIDO INCOMPLETO'")

    const origUpdateByIds = purchaseOrdersRepository.updateByIds
    const origAuditRow = auditService.logRowAction
    const batchCalls = []
    const auditCalls = []
    try {
      purchaseOrdersRepository.updateByIds = async (ids, patch) => {
        batchCalls.push({ ids, patch })
        return { data: ids, error: null }
      }
      auditService.logRowAction = async (entry) => {
        auditCalls.push(entry)
      }

      const res = await dispatchMandadosService({
        dispatchedIds: ['id-pedir', 'id-aprob', 'id-incomp'],
        dispatchInfo: { courier_dispatched: true, courier_dispatched_at: '2026-11-20T16:00:00.000Z', status: 'PEDIDO' },
        candidateOrders: [
          { id: 'id-pedir', status: 'PEDIR', material_name_raw: 'BULON' },
          { id: 'id-aprob', status: 'COTIZA.APROBADA', material_name_raw: 'DISCO' },
          { id: 'id-incomp', status: 'PEDIDO INCOMPLETO', material_name_raw: 'ELECTRODO' },
        ],
        workerName: 'Mandadero',
      })

      expect(res.statusById).toEqual({
        'id-pedir': 'PEDIDO',
        'id-aprob': 'PEDIDO',
        'id-incomp': 'PEDIDO INCOMPLETO',
      })
      expect(batchCalls).toHaveLength(2)
      expect(batchCalls[0].ids).toEqual(['id-pedir', 'id-aprob'])
      expect(batchCalls[0].patch.status).toBe('PEDIDO')
      expect(batchCalls[1].ids).toEqual(['id-incomp'])
      expect(batchCalls[1].patch.status).toBe('PEDIDO INCOMPLETO')
      expect(auditCalls).toHaveLength(3)
      expect(auditCalls[0].details.newStatus).toBe('PEDIDO')
      expect(auditCalls[2].details.newStatus).toBe('PEDIDO INCOMPLETO')
    } finally {
      purchaseOrdersRepository.updateByIds = origUpdateByIds
      auditService.logRowAction = origAuditRow
    }
  })

  it('FL-014: MultiWithdrawalModal usa stepper vertical, miniatura 5cm×5cm, CanonicalMaterialPicker y selector OT solo tooltip flotante', () => {
    expect(STATUS_BY_ID.get('FL-014')).toBe('blindado')
    const modalSrc = readRepoFile('app/src/components/panol/MultiWithdrawalModal.jsx')
    const destSrc = readRepoFile('app/src/components/panol/MultiWithdrawalDestinationStep.jsx')
    const itemsSrc = readRepoFile('app/src/components/panol/MultiWithdrawalItemsStep.jsx')
    const thumbSrc = readRepoFile('app/src/components/panol/MaterialThumbnailZoom.jsx')
    const otSelSrc = readRepoFile('app/src/components/workOrders/WorkOrderSelectorWithHover.jsx')
    const basketCardSrc = readRepoFile('app/src/components/panol/PanolBasketFastEntryCard.jsx')

    expect(modalSrc).toContain('StepHelpBadge')
    expect(modalSrc).toContain('PANOL_WITHDRAWAL_STEP_HELP')
    expect(modalSrc).toContain('MultiWithdrawalItemsStep')
    expect(modalSrc).not.toContain('WorkOrderScopeHoverCard')
    expect(destSrc).toContain('WorkOrderSelectorWithHover')
    expect(destSrc).toContain('showPreviewCard={false}')
    expect(itemsSrc).toContain('MaterialThumbnailZoom')
    expect(itemsSrc).toContain('CanonicalMaterialPicker')

    expect(thumbSrc).toContain("width: '5cm'")
    expect(thumbSrc).toContain("height: '5cm'")
    expect(thumbSrc).toContain('createPortal')

    expect(otSelSrc).toContain('CanonicalOtBadge')
    expect(otSelSrc).toContain('buildCanonicalOtBadgeData')
    expect(otSelSrc).toContain('showPreviewCard = false')
    expect(otSelSrc).toContain('title={woBadge.tooltip}')

    expect(basketCardSrc).toContain('MaterialThumbnailZoom')
    expect(basketCardSrc).toContain('CanonicalMaterialPicker')
  })

  it('FL-015: Compras usa CanonicalOtBadge, WorkOrderSelectorWithHover y CanonicalMaterialPicker sin datalist legacy', () => {
    expect(STATUS_BY_ID.get('FL-015')).toBe('blindado')
    expect(formatCanonicalOtNumberLabel('OT-104')).toBe('OT-104')
    expect(formatCanonicalOtNumberLabel('104')).toBe('OT #104')
    expect(buildCanonicalOtBadgeData({ wo: null, otNumber: 'Sin OT' }).hasWo).toBe(false)

    const tableSrc = readRepoFile('app/src/components/compras/ComprasPedidosTable.jsx')
    const rowSrc = readRepoFile('app/src/components/compras/ComprasPedidoRow.jsx')
    const cellsSrc = readRepoFile('app/src/components/compras/ComprasRowCells.jsx')
    const modalSrc = readRepoFile('app/src/components/compras/OrderFormModal.jsx')
    const mutSrc = readRepoFile('app/src/hooks/useComprasPedidosMutations.js')

    expect(tableSrc).not.toContain('compras-materials-datalist')
    expect(rowSrc).toContain('CanonicalOtBadge')
    expect(cellsSrc).toContain('CanonicalMaterialPicker')
    expect(cellsSrc).toContain('allowFreeText')
    expect(modalSrc).toContain('WorkOrderSelectorWithHover')
    expect(modalSrc).toContain('CanonicalMaterialPicker')
    expect(modalSrc).toContain('allowFreeText')
    expect(mutSrc).toContain('material_id:')
  })

  it('FL-016: Terceros renderiza OTs vía CanonicalOtBadge en grilla, fichas y auditoría', () => {
    expect(STATUS_BY_ID.get('FL-016')).toBe('blindado')
    const pageSrc = readRepoFile('app/src/pages/Terceros.jsx')
    const filasSrc = readRepoFile('app/src/components/terceros/TercerosFilasPanel.jsx')
    const fichasSrc = readRepoFile('app/src/components/terceros/TercerosFichasPanel.jsx')
    const modalsSrc = readRepoFile('app/src/components/terceros/TercerosModals.jsx')

    expect(pageSrc).toContain('workOrders={workOrders} workItems={workItems}')
    expect(filasSrc).toContain('CanonicalOtBadge')
    expect(fichasSrc).toContain('CanonicalOtBadge')
    expect(modalsSrc).toContain('CanonicalOtBadge')
    expect(modalsSrc).toContain('WorkOrderSelectorWithHover')
  })

  it('FL-017: Horas usa CanonicalOtBadge en vistas/grillas y WorkOrderSelectorWithHover en selectores de OT', () => {
    expect(STATUS_BY_ID.get('FL-017')).toBe('blindado')
    const rowSrc = readRepoFile('app/src/components/labor/LaborLogsTableRow.jsx')
    const dailySrc = readRepoFile('app/src/components/labor/LaborControlDiarioPanel.jsx')
    const sabanaSrc = readRepoFile('app/src/components/labor/LaborSabanaPanel.jsx')
    const modalsSrc = readRepoFile('app/src/components/labor/LaborModals.jsx')
    const cascadeSrc = readRepoFile('app/src/components/labor/LaborCascadeHeader.jsx')
    const crewRowSrc = readRepoFile('app/src/components/labor/LaborCrewRow.jsx')
    const clockSrc = readRepoFile('app/src/components/labor/LaborClockAssignSheet.jsx')

    expect(rowSrc).toContain('CanonicalOtBadge')
    expect(dailySrc).toContain('CanonicalOtBadge')
    expect(sabanaSrc).toContain('CanonicalOtBadge')
    expect(modalsSrc).toContain('CanonicalOtBadge')
    expect(cascadeSrc).toContain('WorkOrderSelectorWithHover')
    expect(crewRowSrc).toContain('WorkOrderSelectorWithHover')
    expect(clockSrc).toContain('WorkOrderSelectorWithHover')
  })

  it('FL-018: Resumen Gerencial usa CanonicalOtBadge con tooltip consolidado en todas sus vistas sin exceder 250L en página', () => {
    expect(STATUS_BY_ID.get('FL-018')).toBe('blindado')
    const pageSrc = readRepoFile('app/src/pages/ResumenGerencial.jsx')
    expect(pageSrc.trimEnd().split(/\r?\n/).length).toBeLessThanOrEqual(250)

    const svcSrc = readRepoFile('app/src/lib/managerialSummaryService.js')
    expect(svcSrc).toContain('formatWorkOrderTooltipCanonical')
    expect(svcSrc).toContain('canonicalTooltip:')

    const surfaces = [
      'app/src/components/resumenGerencial/ResumenOtDetailStrip.jsx',
      'app/src/components/resumenGerencial/ResumenCostosMobileView.jsx',
      'app/src/components/resumenGerencial/ResumenMatrizOtsPanel.jsx',
      'app/src/components/resumenGerencial/ResumenHojaMaterialesPanel.jsx',
      'app/src/components/resumenGerencial/ResumenHojaHorasPanel.jsx',
      'app/src/components/resumenGerencial/ResumenHojaTercerosPanel.jsx',
      'app/src/components/resumenGerencial/BillingRightCostCard.jsx',
      'app/src/components/resumenGerencial/ComparadorNivel2OtTable.jsx',
    ]
    for (const rel of surfaces) {
      expect(readRepoFile(rel)).toContain('CanonicalOtBadge')
    }
  })

  it('FL-019: Pieza Replicable OT en 3 Capas (Datos Canónicos + Reglas Únicas + UI Pañol/Módulos)', () => {
    expect(STATUS_BY_ID.get('FL-019')).toBe('blindado')

    // Capa 1: Todos los módulos operativos usan la consulta canónica única de OTs y subtareas
    const services = [
      'app/src/services/comprasService.js',
      'app/src/lib/tercerosService.js',
      'app/src/services/laborService.js',
      'app/src/lib/panolService.js',
      'app/src/lib/shipsService.js',
      'app/src/services/shipsService.js',
    ]
    for (const rel of services) {
      const src = readRepoFile(rel)
      expect(src).toContain('listCanonicalWorkOrders')
      expect(src).toContain('listCanonicalWorkItems')
    }

    // Capa 2: Tooltip sin doble OT #OT-, con estado de OT y ❌ + tachado en los 4 estados cerrados (con [Estado] visible)
    const badge = buildCanonicalOtBadgeData({
      wo: { id: 'wo-3', ot_number: 'OT-3', title: 'CAMBIO CHAPA', status: 'En ejecución' },
      ship: { id: 's-1', name: 'NONO PASCUAL' },
      workItems: [
        { id: 'i1', work_order_id: 'wo-3', description: 'Parche casco', contractors: ['TANO'], foreman_name: 'HUGO', status: 'Finalizado' },
        { id: 'i2', work_order_id: 'wo-3', description: 'Desmontar', contractors: ['CARPINTERIA'], foreman_name: 'MARTIN', status: 'En ejecución' },
        { id: 'i3', work_order_id: 'wo-3', description: 'Pocete chapa', contractors: ['TECO'], foreman_name: 'ALE C', status: 'Finalizado costo final de obra' },
      ],
      workOrders: [],
    })
    expect(badge.tooltip).toContain('OT-3: CAMBIO CHAPA [En ejecución]')
    expect(badge.tooltip).not.toContain('OT #OT-3')
    expect(badge.tooltip).toContain('❌')
    expect(badge.tooltip).toContain('[Finalizado]')
    expect(badge.tooltip).toContain('[Finalizado costo final de obra]')
    const tooltipLines = badge.tooltip.split('\n')
    const l1 = tooltipLines.find((l) => l.includes('[Finalizado]') && !l.includes('costo final'))
    const l2 = tooltipLines.find((l) => l.includes('[En ejecución]') && l.includes('L2:'))
    const l3 = tooltipLines.find((l) => l.includes('[Finalizado costo final de obra]'))
    expect(l1?.startsWith('❌ ')).toBe(true)
    expect(l2?.startsWith('• ')).toBe(true)
    expect(l3?.startsWith('❌ ')).toBe(true)

    // Capa 3: Pañol Planilla también usa CanonicalOtBadge
    expect(readRepoFile('app/src/components/panol/PanolMovimientosPanel.jsx')).toContain('<CanonicalOtBadge')
  })

  it('FL-020: Pieza Replicable Menús de Carga Zero-Scroll (Portal + Apertura Hacia Arriba + 7 Módulos)', () => {
    expect(STATUS_BY_ID.get('FL-020')).toBe('blindado')

    // Capa 1: Registro centralizado cubre todos los módulos operativos y exporta para IA
    const requiredHelpModules = [
      'panol_retiros',
      'panol_catalogo',
      'panol_gases',
      'labor_texto',
      'labor_cuadrilla',
      'labor_reloj',
      'labor_reloj_asignacion',
      'labor_edicion',
      'work_orders',
      'ot_catalog',
      'compras_pedidos',
      'compras_proveedores',
      'terceros_gastos',
      'personal_nomina',
      'ships_buques',
      'ships_estadias',
      'ships_armadores',
      'picker_ship_wo',
      'picker_contractor',
    ]
    for (const key of requiredHelpModules) {
      expect(BUSINESS_HELP_REGISTRY[key]).toBeDefined()
    }
    const aiEntries = exportBusinessHelpForAI()
    expect(aiEntries.length).toBeGreaterThanOrEqual(40)

    // Capa 2: Motor de posicionamiento abre hacia arriba en el último paso (sin empujar scroll)
    const lastStepPos = computeStepHelpPosition({
      rect: { top: 620, bottom: 648, left: 180, right: 208 },
      viewportWidth: 1366,
      viewportHeight: 768,
      isLastStep: true,
    })
    expect(lastStepPos.direction).toBe('up')
    expect(lastStepPos.bottom).toBeGreaterThanOrEqual(12)

    const topStepPos = computeStepHelpPosition({
      rect: { top: 140, bottom: 168, left: 180, right: 208 },
      viewportWidth: 1366,
      viewportHeight: 768,
      isLastStep: false,
    })
    expect(topStepPos.direction).toBe('down')

    // Capa 3: StepHelpBadge usa portal en document.body sin tooltip nativo blanco
    const badgeSrc = readRepoFile('app/src/components/canonical/StepHelpBadge.jsx')
    expect(badgeSrc).toContain('createPortal')
    expect(badgeSrc).toContain('computeStepHelpPosition')
    expect(badgeSrc).not.toContain('title={`Ayuda del Paso')

    // Todos los módulos con carga de datos y selectores rápidos por doble clic usan CanonicalStepperStep
    const stepperSurfaces = [
      'app/src/components/ShipWorkOrderPickerModal.jsx',
      'app/src/components/ContractorPickerModal.jsx',
      'app/src/components/panol/MultiWithdrawalModal.jsx',
      'app/src/components/panol/MaterialCatalogFormModal.jsx',
      'app/src/components/panol/GasSupplierMovementModal.jsx',
      'app/src/components/labor/LaborTextMessageModal.jsx',
      'app/src/components/labor/LaborCrewBatchModal.jsx',
      'app/src/components/labor/LaborClockAssignSheet.jsx',
      'app/src/components/labor/LaborFacialClockModal.jsx',
      'app/src/components/labor/LaborModals.jsx',
      'app/src/components/workOrders/WorkOrdersModals.jsx',
      'app/src/components/workOrders/OtCatalogEditor.jsx',
      'app/src/components/compras/OrderFormModal.jsx',
      'app/src/components/compras/ComprasProveedoresPanel.jsx',
      'app/src/components/terceros/TercerosModals.jsx',
      'app/src/components/personal/PersonalWorkerFormModal.jsx',
      'app/src/components/ships/ShipsModals.jsx',
    ]
    for (const rel of stepperSurfaces) {
      expect(readRepoFile(rel)).toContain('CanonicalStepperStep')
    }

    // Sin scroll horizontal forzado en Carga por Mensaje de Texto / Cuadrilla y portal en Proveedor Compras
    const crewGridSrc = readRepoFile('app/src/components/labor/LaborCrewGridSection.jsx')
    expect(crewGridSrc).not.toContain('min-w-[1220px]')
    expect(crewGridSrc).not.toContain('min-w-[980px]')
    expect(readRepoFile('app/src/components/compras/InlineSupplierPicker.jsx')).toContain('createPortal')
  })

  it('FL-021: blinda el Menú Lateral Acordeón 3 Capas y Zona 1 limpia (sin pestañas ni selectores manuales de Terminal/Rol)', () => {
    // Capa 1: Catálogo maestro con 12 módulos y 43 submódulos con permissionKey único
    expect(NAVIGATION_MODULES.length).toBe(12)
    const allChildren = NAVIGATION_MODULES.flatMap((m) => m.children || [])
    expect(allChildren.length).toBe(43)
    const permKeys = [
      ...NAVIGATION_MODULES.map((m) => m.permissionKey),
      ...allChildren.map((c) => c.permissionKey),
    ]
    expect(new Set(permKeys).size).toBe(permKeys.length)

    // Resolución de aliases y defaults seguros
    expect(resolveModuleTab('panol', 'movimientos')).toBe('planillas')
    expect(resolveModuleTab('panol', 'kardex')).toBe('planillas')
    expect(resolveModuleTab('panol', 'inexistente')).toBe('planillas')
    expect(resolveModuleTab('ots', '')).toBe('unificado')
    expect(resolveModuleTab('resumen-gerencial', 'remito')).toBe('remito')
    expect(resolveModuleTab('admin', null)).toBe('matriz')
    expect(resolveModuleTab('tesoreria', null)).toBe('deducciones')
    expect(resolveModuleTab('tesoreria', 'cc')).toBe('movimientos')
    expect(resolveModuleTab('tesoreria', 'libro')).toBe('contratados')
    expect(resolveModuleTab('horas', 'resumen')).toBe('resumen_horas')
    expect(buildSubmoduleUrl('/panol', 'catalogo')).toBe('/panol?tab=catalogo')

    // Filtrado por rol y soporte para allowedSections (Etapa 5)
    const operarioNav = getVisibleNavigationModules({ profile: { role: 'Operario' } })
    const comprasOperario = operarioNav.find((m) => m.id === 'compras')
    expect(comprasOperario.children).toEqual([])
    const restrictedNav = getVisibleNavigationModules({
      profile: { role: 'Supervisor' },
      allowedSections: ['panol.planillas', 'panol.catalogo', 'terceros'],
    })
    expect(restrictedNav.map((m) => m.id)).toEqual(['panol', 'terceros'])
    expect(restrictedNav[0].children.map((c) => c.id)).toEqual(['planillas', 'catalogo'])

    // Perspectiva automática derivada del usuario autenticado
    expect(resolveUserRolePerspective({ role: 'Supervisor' })).toBe('admin')
    expect(resolveUserRolePerspective({ role: 'Admin' })).toBe('admin')
    expect(resolveUserRolePerspective({ role: 'Operario' })).toBe('jefe_obra')
    expect(resolveUserRolePerspective({ role_key: 'DIRECCION_OPERACIONES' })).toBe('direccion')
    expect(resolveUserRolePerspective({ role_key: 'LIQUIDACION_SUELDOS' })).toBe('maria_jose')

    // Capa 2 + 3: Sidebar acordeón colapsable y 8 módulos sincronizados vía useModuleTab
    const sidebarSrc = readRepoFile('app/src/components/Sidebar.jsx')
    expect(sidebarSrc).toContain('CanonicalSidebarModuleGroup')
    expect(sidebarSrc).toContain('getVisibleNavigationModules')
    expect(sidebarSrc).toContain('aloncar_sidebar_collapsed')

    const accordionPages = [
      'app/src/pages/WorkOrders.jsx',
      'app/src/pages/LaborLogs.jsx',
      'app/src/pages/Panol.jsx',
      'app/src/pages/Compras.jsx',
      'app/src/pages/Personal.jsx',
      'app/src/pages/Ships.jsx',
      'app/src/pages/Terceros.jsx',
      'app/src/pages/Tesoreria.jsx',
      'app/src/pages/ResumenGerencial.jsx',
      'app/src/pages/ControlGastos.jsx',
      'app/src/pages/AdminDashboard.jsx',
    ]
    for (const rel of accordionPages) {
      expect(readRepoFile(rel)).toContain('useModuleTab')
    }

    // Zona 1 limpia: indicador canónico presente y sin tiras de pestañas ni botones manuales de Terminal/Rol
    const cleanHeaders = [
      'app/src/components/workOrders/WorkOrdersHeader.jsx',
      'app/src/components/labor/LaborLogsHeader.jsx',
      'app/src/components/panol/PanolHeader.jsx',
      'app/src/components/terceros/TercerosHeader.jsx',
      'app/src/pages/Compras.jsx',
      'app/src/pages/Personal.jsx',
      'app/src/pages/Ships.jsx',
      'app/src/pages/Tesoreria.jsx',
      'app/src/components/resumenGerencial/ResumenGerencialHeader.jsx',
      'app/src/components/costControl/CostControlHeaderAndRadar.jsx',
      'app/src/pages/AdminDashboard.jsx',
    ]
    for (const rel of cleanHeaders) {
      expect(readRepoFile(rel)).toContain('CanonicalActiveSubmoduleBadge')
    }
    expect(readRepoFile('app/src/components/terceros/TercerosHeader.jsx')).not.toContain('setActiveRolePerspective')
    expect(readRepoFile('app/src/pages/Terceros.jsx')).not.toContain('aloncar_terceros_terminal')
    expect(readRepoFile('app/src/pages/Ships.jsx')).not.toContain('setActiveRolePerspective')
    expect(readRepoFile('app/src/components/resumenGerencial/ResumenGerencialHeader.jsx')).not.toContain('Obra Filtrada:')
    expect(readRepoFile('app/src/pages/AdminDashboard.jsx')).not.toContain("setActiveTab('auditoria')")
  })

  it('FL-022: blinda el Motor Real de Permisos por Puesto (permissionsEngine ↔ AuthContext ↔ App ↔ Admin ↔ Login)', () => {
    // 1. Normalización de claves legacy de la matriz anterior
    expect(normalizeAllowedSections(['tarifario', 'analisis', 'tesoreria', 'invalida'])).toEqual([
      'personal.tarifario',
      'personal.analisis',
      'tesoreria',
    ])

    // 2. Toggle módulo completo vs. submódulos parciales (expansión y colapso automático)
    const personalMod = NAVIGATION_MODULES.find((m) => m.id === 'personal')
    expect(getModuleSelectionState(['personal'], personalMod).mode).toBe('full')
    const afterUncheckNomina = toggleSubmodulePermission(['personal'], personalMod, 'nomina')
    expect(afterUncheckNomina).toEqual(['personal.tarifario', 'personal.analisis'])
    expect(getModuleSelectionState(afterUncheckNomina, personalMod)).toMatchObject({
      mode: 'partial',
      enabledCount: 2,
      totalCount: 3,
    })
    const afterRecheckNomina = toggleSubmodulePermission(afterUncheckNomina, personalMod, 'nomina')
    expect(afterRecheckNomina).toEqual(['personal'])
    expect(toggleModulePermission(['personal'], personalMod)).toEqual([])

    // 3. Guardián de rutas y submódulos (?tab=): ejemplo Graciela (TESORERIA)
    const gracielaRole = {
      role_key: 'TESORERIA',
      security_level: 'AUDITOR',
      allowed_sections: ['dashboard', 'tesoreria', 'terceros', 'personal.tarifario', 'personal.analisis', 'horas.sabana_quincenal'],
    }
    expect(isRouteAllowed('/tesoreria', null, { orgRole: gracielaRole }).allowed).toBe(true)
    expect(isRouteAllowed('/admin', 'matriz', { orgRole: gracielaRole })).toMatchObject({ allowed: false, redirectTo: '/' })
    expect(isRouteAllowed('/horas', 'carga', { orgRole: gracielaRole })).toMatchObject({
      allowed: false,
      redirectTo: '/horas?tab=sabana_quincenal',
    })
    expect(isRouteAllowed('/horas', 'sabana_quincenal', { orgRole: gracielaRole }).allowed).toBe(true)

    // 4. Capacidades operativas automáticas por puesto
    const mariaCaps = resolveUserCapabilities(null, { role_key: 'LIQUIDACION_SUELDOS', security_level: 'SUPERVISOR', allowed_sections: ['terceros', 'compras'] })
    expect(mariaCaps.rolePerspective).toBe('maria_jose')
    expect(mariaCaps.canEditTercerosAmounts).toBe(true)
    expect(mariaCaps.canMutateTercerosRows).toBe(true)
    expect(mariaCaps.canManageTercerosCc).toBe(true)
    expect(mariaCaps.canManageContractorCc).toBe(true)

    const jefeCaps = resolveUserCapabilities(null, { role_key: 'JEFE_OBRA_PABLO_N', security_level: 'SUPERVISOR', allowed_sections: ['terceros', 'compras.compras'] })
    expect(jefeCaps.rolePerspective).toBe('jefe_obra')
    expect(jefeCaps.canEditTercerosAmounts).toBe(false)
    expect(jefeCaps.canMutateTercerosRows).toBe(true)
    expect(jefeCaps.canManageTercerosCc).toBe(false)
    expect(jefeCaps.canManageContractorCc).toBe(false)
    expect(jefeCaps.canUseComprasCompleteMode).toBe(false)

    const gracielaCaps = resolveUserCapabilities(null, gracielaRole)
    expect(gracielaCaps.rolePerspective).toBe('tesoreria')
    expect(gracielaCaps.isTesoreria).toBe(true)
    expect(gracielaCaps.canEditTercerosAmounts).toBe(false)
    expect(gracielaCaps.canMutateTercerosRows).toBe(false)
    expect(gracielaCaps.canManageTercerosCc).toBe(true)
    expect(gracielaCaps.canManageContractorCc).toBe(true)

    // 4b. Submódulo privado terceros.base_prc (explicitGrantOnly): oculto con 'terceros' genérico, visible solo con grant explícito
    const jefePrcRole = {
      role_key: 'JEFE_OBRA_PABLO_N',
      security_level: 'SUPERVISOR',
      allowed_sections: ['dashboard', 'terceros'],
    }
    expect(isRouteAllowed('/terceros', 'base-prc', { orgRole: jefePrcRole })).toMatchObject({
      allowed: false,
      redirectTo: '/terceros?tab=servicios',
    })
    expect(resolveUserCapabilities(null, jefePrcRole).canAccessPrcRegistry).toBe(false)

    const mariaPrcRole = { role_key: 'LIQUIDACION_SUELDOS', security_level: 'SUPERVISOR', allowed_sections: ['terceros', 'terceros.base_prc'] }
    const gracielaPrcRole = { role_key: 'TESORERIA', security_level: 'AUDITOR', allowed_sections: ['terceros', 'terceros.base_prc'] }
    expect(isRouteAllowed('/terceros', 'base-prc', { orgRole: mariaPrcRole }).allowed).toBe(true)
    expect(isRouteAllowed('/terceros', 'base-prc', { orgRole: gracielaPrcRole }).allowed).toBe(true)
    expect(isRouteAllowed('/terceros', 'base-prc', { orgRole: { role_key: 'ADMIN_GENERAL', security_level: 'ADMINISTRADOR' } }).allowed).toBe(true)
    expect(resolveUserCapabilities(null, mariaPrcRole).canManagePrcRegistry).toBe(true)
    expect(resolveUserCapabilities(null, gracielaPrcRole).canManagePrcRegistry).toBe(true)

    // 4c. Submódulo privado horas.resumen_horas (explicitGrantOnly): solo María José y Admin
    const jefeHorasRole = { role_key: 'JEFE_OBRA_PABLO_N', security_level: 'SUPERVISOR', allowed_sections: ['horas'] }
    const gracielaHorasRole = { role_key: 'TESORERIA', security_level: 'AUDITOR', allowed_sections: ['horas.sabana_quincenal'] }
    const mariaHorasRole = { role_key: 'LIQUIDACION_SUELDOS', security_level: 'SUPERVISOR', allowed_sections: ['horas', 'horas.resumen_horas'] }
    expect(isRouteAllowed('/horas', 'resumen_horas', { orgRole: jefeHorasRole })).toMatchObject({ allowed: false, redirectTo: '/horas?tab=carga' })
    expect(isRouteAllowed('/horas', 'resumen_horas', { orgRole: gracielaHorasRole })).toMatchObject({ allowed: false, redirectTo: '/horas?tab=sabana_quincenal' })
    expect(isRouteAllowed('/horas', 'resumen_horas', { orgRole: mariaHorasRole }).allowed).toBe(true)
    expect(isRouteAllowed('/horas', 'resumen_horas', { orgRole: { role_key: 'ADMIN_GENERAL', security_level: 'ADMINISTRADOR' } }).allowed).toBe(true)
    expect(resolveUserCapabilities(null, mariaHorasRole).canManageResumenHoras).toBe(true)
    expect(resolveUserCapabilities(null, gracielaHorasRole).canAccessResumenHoras).toBe(false)

    // 5. Cableado en AuthContext, App, Sidebar, AdminRolesMatrixPanel y Login
    const authSrc = readRepoFile('app/src/context/AuthContext.jsx')
    expect(authSrc).toContain('organizationRolesRepository')
    expect(authSrc).toContain('signInAsRole')
    expect(authSrc).toContain('refreshPermissions')
    expect(readRepoFile('app/src/App.jsx')).toContain('isRouteAllowed')
    expect(readRepoFile('app/src/components/Sidebar.jsx')).toContain('allowedSections')
    const adminMatrixSrc = readRepoFile('app/src/components/admin/AdminRolesMatrixPanel.jsx')
    expect(adminMatrixSrc).toContain('NAVIGATION_MODULES')
    expect(adminMatrixSrc).toContain('RolePermissionsEditorBlock')
    expect(adminMatrixSrc).toContain('roleForm.email')
    expect(readRepoFile('app/src/pages/Login.jsx')).toContain('signInAsRole')
  })

  it('FL-023: blinda la Zona 3 Canónica en 3 capas (CanonicalZone3Toolbar + rojo carmín + cápsula fija Undo/Redo + 18 superficies)', () => {
    expect(STATUS_BY_ID.get('FL-023')).toBe('blindado')

    // Capa 1: Tokens y normalizador de historial
    expect(CLEAR_FILTER_BTN_CLASS).toContain('rose-')
    expect(CLEAR_FILTER_BTN_CLASS).not.toContain('ml-auto')
    expect(resolveGridHistoryControl({ canUndo: true, canRedo: false, undoStack: [1, 2], redoStack: [] })).toMatchObject({
      canUndo: true,
      canRedo: false,
      undoCount: 2,
      redoCount: 0,
    })

    // CrawlerSearchBar: la X interna limpia solo el texto (onChange('')), no onClear
    const crawlerSrc = readRepoFile('app/src/components/CrawlerSearchBar.jsx')
    expect(crawlerSrc).toMatch(/const handleClearClick = \(\) => \{\s*onChange\?\.\(''\)/)

    // Capa 2: Pieza visual única CanonicalZone3Toolbar
    const toolbarSrc = readRepoFile('app/src/components/canonical/CanonicalZone3Toolbar.jsx')
    expect(toolbarSrc).toContain('CLEAR_FILTER_BTN_CLASS')
    expect(toolbarSrc).toContain('ZONE3_UNDO_GROUP_CLASS')
    expect(toolbarSrc).toContain('ZONE3_VIEW_TOGGLE_GROUP_CLASS')

    // Capa 3: 18 superficies migradas sin alon-zone-toolbar artesanal
    const zone3Surfaces = [
      'app/src/components/labor/LaborLogsToolbar.jsx',
      'app/src/components/labor/LaborControlDiarioPanel.jsx',
      'app/src/components/labor/resumen/LaborResumenContratadosTable.jsx',
      'app/src/components/compras/ComprasPedidosToolbar.jsx',
      'app/src/components/compras/ComprasProveedoresPanel.jsx',
      'app/src/components/compras/ComprasOcrPanel.jsx',
      'app/src/components/terceros/TercerosToolbar.jsx',
      'app/src/components/personal/PersonalNominaToolbar.jsx',
      'app/src/components/personal/PersonalTarifarioPanel.jsx',
      'app/src/components/panol/PanolToolbar.jsx',
      'app/src/components/workOrders/WorkOrdersToolbar.jsx',
      'app/src/components/ships/ShipsBarcosToolbar.jsx',
      'app/src/components/ships/ShipsEstadiasPanel.jsx',
      'app/src/components/ships/ShipsArmadoresPanel.jsx',
      'app/src/components/resumenGerencial/ResumenHojaMaterialesToolbar.jsx',
      'app/src/components/resumenGerencial/ResumenHojaHorasPanel.jsx',
      'app/src/components/resumenGerencial/ResumenHojaTercerosPanel.jsx',
      'app/src/components/tesoreria/TesoreriaDeduccionesPanel.jsx',
      'app/src/components/tesoreria/TesoreriaCcPanel.jsx',
      'app/src/components/admin/AdminRolesMatrixPanel.jsx',
    ]
    for (const rel of zone3Surfaces) {
      const src = readRepoFile(rel)
      expect(src).toContain('CanonicalZone3Toolbar')
      expect(src).not.toMatch(/className\s*=\s*["'{`][^"'`}]*\balon-zone-toolbar\b/)
    }

    // Sin Deshacer duplicado en Zona 5 de Terceros y Mandados en Zona 1 de Compras
    expect(readRepoFile('app/src/components/terceros/TercerosFilasPanel.jsx')).not.toContain('Deshacer (Ctrl+Z)')
    const comprasPageSrc = readRepoFile('app/src/pages/Compras.jsx')
    expect(comprasPageSrc).toContain('Mandados')
    expect(comprasPageSrc.trimEnd().split(/\r?\n/).length).toBeLessThanOrEqual(250)
    expect(readRepoFile('app/src/components/compras/ComprasPedidosToolbar.jsx')).not.toContain('onOpenMandados')
  })

  it('FL-024: blinda Fecha DD/MM/AAAA, Hora Argentina UTC-3 en todo el ERP y depuración de Hojas Resumen Gerencial', () => {
    expect(STATUS_BY_ID.get('FL-024')).toBe('blindado')

    // 1. Motor canónico UTC-3 (sin desfasaje después de las 21:00 ART)
    const lateAr = new Date('2026-11-24T01:30:00.000Z') // 23/11/2026 22:30 ART
    expect(getTodayArIso(lateAr)).toBe('2026-11-23')
    expect(formatDateAr(lateAr)).toBe('23/11/2026')
    expect(formatDateTimeAr(lateAr)).toBe('23/11/2026 22:30')
    expect(buildArTimestampIso('2026-11-23', '22:30')).toBe('2026-11-24T01:30:00.000Z')

    // 2. HTML en es-AR y buscador universal compatible con DD/MM/AAAA
    expect(readRepoFile('app/index.html')).toContain('lang="es-AR"')
    expect(matchesUniversalSearch({ date_logged: '2026-11-23', worker_name: 'JUAN' }, '23/11/2026')).toBe(true)

    // 3. Candado anti-regresión activo en antiRegressionChecks.mjs
    const guardSrc = readRepoFile('app/scripts/lib/antiRegressionChecks.mjs')
    expect(guardSrc).toContain('RAW_UTC_TODAY_RE')
    expect(guardSrc).toContain('RAW_UNANCHORED_DATE_LOCALE_RE')

    // 4. Conversión de Horas Extra en enrichLaborLogs (4 al 50% × 1.5 + 2 al 100% × 2.0 = 10 hs conv.)
    const enriched = enrichLaborLogs({
      laborLogs: [{
        id: 'l1',
        date_logged: '2026-11-20',
        worker_name: 'OPERARIO ASTILLERO',
        worker_type: 'Astillero',
        hours_normal: 9,
        hours_extra_50: 4,
        hours_extra_100: 2,
        hours_worked: 15,
        work_type: 'HORA',
      }],
      workers: [{ id: 'w1', name: 'OPERARIO ASTILLERO', admin_center: 'ASTILLERO', category: 'OFICIAL', hourly_rate_usd: 10 }],
    })
    expect(enriched[0].hoursNormal).toBe(9)
    expect(enriched[0].hoursExtraPhysical).toBe(6)
    expect(enriched[0].hoursExtra50Equiv).toBe(6)
    expect(enriched[0].hoursExtra100Equiv).toBe(4)
    expect(enriched[0].hoursExtraEquiv).toBe(10)
    expect(enriched[0].hoursEquiv).toBe(19)
    expect(enriched[0].costUsd).toBe(190)

    // 5. Hojas de Resumen Gerencial: columnas visuales depuradas + CSV completo preservado
    const horasSrc = readRepoFile('app/src/components/resumenGerencial/ResumenHojaHorasPanel.jsx')
    expect(horasSrc).toContain('OvertimeBreakdownCell')
    expect(horasSrc).toContain('Hs Extra')
    expect(horasSrc).not.toContain('>Centro</th>')
    expect(horasSrc).not.toContain('>Fuente</th>')
    expect(horasSrc).not.toContain('>Estado</th>')
    expect(horasSrc).toContain("{ key: 'workerType', label: 'Centro' }")
    expect(horasSrc).toContain("{ key: 'approvalStatus', label: 'Estado' }")

    const matSrc = readRepoFile('app/src/components/resumenGerencial/ResumenHojaMaterialesPanel.jsx')
    expect(matSrc).toContain('>Origen</th>')
    expect(matSrc).not.toContain('>Rubro</th>')
    expect(matSrc).not.toContain('>Clasificación</th>')
    expect(matSrc).not.toContain('>Ref. EPP*</th>')
    const otIdx = matSrc.indexOf('>O.T</th>')
    const solIdx = matSrc.indexOf('>Solicitante</th>')
    const matIdx = matSrc.indexOf('>Material / Insumo</th>')
    expect(otIdx).toBeGreaterThan(0)
    expect(otIdx).toBeLessThan(solIdx)
    expect(solIdx).toBeLessThan(matIdx)
    expect(matSrc).toContain("{ key: 'referenceUsd', label: 'Ref EPP US$' }")

    const tercSrc = readRepoFile('app/src/components/resumenGerencial/ResumenHojaTercerosPanel.jsx')
    expect(tercSrc).not.toContain('>Comprobante</th>')
    expect(tercSrc).not.toContain('>N° Comp.</th>')
    expect(tercSrc).toContain("{ key: 'voucherType', label: 'Comprobante' }")
    expect(tercSrc).toContain("{ key: 'voucherNumber', label: 'Nro Comp.' }")

    // 6. Reglas de modalidades en Resumen Gerencial: CONTROL excluida, PRESUPUESTO $0 informativo, solo HORA computa costo
    const ship = { id: 's-nono', name: 'NONO PASCUAL', status: 'Activo', is_active: true }
    const wos = [
      { id: 'wo-2', ship_id: 's-nono', ot_number: 'OT-2', title: 'VALVULAS', work_type: 'CONTROL', status: 'En ejecución' },
      { id: 'wo-3', ship_id: 's-nono', ot_number: 'OT-3', title: 'CAMBIO CHAPA', work_type: 'PRESUPUESTO', status: 'En ejecución' },
    ]
    const workers = [
      { id: 'w-ctrl', name: 'CALDERERO PROMEDIO', admin_center: 'ASTILLERO', hourly_rate_usd: 10 },
      { id: 'w-prc', name: 'Alanis, Carlos', admin_center: 'ASTILLERO', category: 'AYUDANTE', hourly_rate_usd: 11 },
      { id: 'w-hh', name: 'AGOUTBORDE OMAR', admin_center: 'CONTRATISTA', work_group: '4RG', hourly_rate_usd: 12 },
    ]
    const mixedLogs = [
      { id: 'l-ctrl-1', ship_id: 's-nono', work_order_id: 'wo-2', worker_id: 'w-ctrl', worker_name: 'CALDERERO PROMEDIO', worker_type: 'Astillero', rubro: 'ESTADISTICA', work_type: 'CONTROL', hours_worked: 9, hours_normal: 9, date_logged: '2026-11-20', approval_status: 'Aprobado' },
      { id: 'l-ctrl-2', ship_id: 's-nono', work_order_id: 'wo-2', worker_id: 'w-ctrl', worker_name: 'CALDERERO PROMEDIO', worker_type: 'Astillero', rubro: 'ESTADISTICA', work_type: null, hours_worked: 9, hours_normal: 9, date_logged: '2026-11-20', approval_status: 'Aprobado' },
      { id: 'l-prc-1', ship_id: 's-nono', work_order_id: 'wo-3', worker_id: 'w-prc', worker_name: 'Alanis, Carlos', worker_type: 'Astillero', rubro: 'Calderería', work_type: 'PRESUPUESTO', hours_worked: 4, hours_normal: 4, date_logged: '2026-11-20', approval_status: 'Aprobado' },
      { id: 'l-hh-1', ship_id: 's-nono', work_order_id: 'wo-2', worker_id: 'w-hh', worker_name: 'AGOUTBORDE OMAR', worker_type: 'Contratista', rubro: 'Calderería', work_type: 'HORA', hours_worked: 6, hours_normal: 6, date_logged: '2026-11-20', approval_status: 'Aprobado' },
    ]

    const enrichedMixed = enrichLaborLogs({ laborLogs: mixedLogs, workers, ships: [ship], workOrders: wos })
    expect(enrichedMixed).toHaveLength(2)
    expect(enrichedMixed.some((r) => r.workType === 'CONTROL')).toBe(false)

    const prcRow = enrichedMixed.find((r) => r.id === 'l-prc-1')
    expect(prcRow.isPresupuesto).toBe(true)
    expect(prcRow.hoursPhysical).toBe(4)
    expect(prcRow.hourlyRateUsd).toBe(0)
    expect(prcRow.costUsd).toBe(0)
    expect(prcRow.approvedUsd).toBe(0)

    const hhRow = enrichedMixed.find((r) => r.id === 'l-hh-1')
    expect(hhRow.isBillableHora).toBe(true)
    expect(hhRow.costUsd).toBe(72)

    const summary = computeShipManagerialSummary({
      shipId: 's-nono',
      activeOtId: 'wo-2',
      ships: [ship],
      workOrders: wos,
      laborRows: enrichedMixed,
    })
    expect(summary.totals.horasUsd).toBe(72)
    expect(summary.totals.directTotalUsd).toBe(72)
    expect(summary.totals.physicalHours).toBe(10) // 6h HORA + 4h PRESUPUESTO (0h CONTROL)
    expect(summary.totals.billableHours).toBe(6)
    expect(summary.totals.presupuestoHours).toBe(4)

    const hover = buildHoursHoverSummary(enrichedMixed, { filterMode: 'ALL' })
    expect(hover.totalHours).toBe(10)
    expect(hover.totalCostUsd).toBe(72)
    expect(hover.items.some((i) => i.workTypeCode === 'CTRL')).toBe(false)

    const unvaluedOt3 = computeOtUnvaluedBreakdown({ otId: 'wo-3', laborRows: enrichedMixed })
    expect(unvaluedOt3.hsCount).toBe(0)

    const kpis = computeHorasKpis(enrichedMixed)
    const prcKpi = kpis.find((k) => k.id === 'DEC_013')
    expect(prcKpi.count).toBe('4.0 hs')
    expect(filterResumenLaborRows(enrichedMixed, { kpiFilter: 'DEC_013' })).toHaveLength(1)

    // 7. Zona 1 y Zona 2 de Resumen Gerencial: Obras Activas en verde, Zona 2 centrada sin duplicados
    const headerSrc = readRepoFile('app/src/components/resumenGerencial/ResumenGerencialHeader.jsx')
    expect(headerSrc).toContain('bg-emerald-500/25 border-emerald-400')
    expect(headerSrc).toContain('border-cyan-400')
    expect(headerSrc).toContain('border-fuchsia-400')

    const chromeSrc = readRepoFile('app/src/components/resumenGerencial/CostSheetChrome.jsx')
    expect(chromeSrc).toContain('lg:grid-cols-[1fr_auto_1fr]')
    expect(chromeSrc).toContain('General Todo el Buque')
    expect(chromeSrc).toContain('Por O.T.')
    expect(chromeSrc).toContain('border-rose-500/85')
    expect(chromeSrc).not.toContain('Vista: Costos Generales')
    expect(chromeSrc).not.toContain('onSelectOt')
  })

  it('FL-025: blinda Escala 3 Capas (findAllBatched sin techo 1000, render progresivo 60+60, ventana 90d y RouteErrorBoundary)', async () => {
    expect(STATUS_BY_ID.get('FL-025')).toBe('blindado')

    // 1. Capa 1: executeBatchedQuery supera el techo silencioso de 1.000 filas de Supabase sin truncar ni duplicar
    const syntheticRows = Array.from({ length: 2350 }, (_, i) => ({ id: `row-${i + 1}`, val: i }))
    const mockClient = {
      from: () => {
        let fromIdx = 0
        let toIdx = 999
        const builder = {
          select: () => builder,
          eq: () => builder,
          neq: () => builder,
          in: () => builder,
          is: () => builder,
          gte: () => builder,
          lte: () => builder,
          gt: () => builder,
          lt: () => builder,
          order: () => builder,
          range: (a, b) => {
            fromIdx = a
            toIdx = b
            return Promise.resolve({ data: syntheticRows.slice(fromIdx, toIdx + 1), error: null })
          },
        }
        return builder
      },
    }
    const batched = await executeBatchedQuery({ table: 'labor_logs', primaryKey: 'id', client: mockClient, batchSize: 1000 })
    expect(batched.error).toBeNull()
    expect(batched.data).toHaveLength(2350)
    expect(batched.data[0].id).toBe('row-1')
    expect(batched.data[2349].id).toBe('row-2350')

    // 2. Capa 2: parámetros canónicos 60+60 y ventana Opción A ('90d') + expansión por teclado
    expect(DEFAULT_PROGRESSIVE_INITIAL).toBe(60)
    expect(DEFAULT_PROGRESSIVE_BATCH).toBe(60)
    expect(DEFAULT_HISTORY_RANGE).toBe('90d')
    expect(buildDateRangeOption('date_logged', '90d')?.from).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(buildDateRangeOption('date_logged', 'all')).toBeNull()
    expect(computeEffectiveVisibleCount({ totalCount: 3000, requestedCount: 60, initialCount: 60, activeIndex: 140 })).toBe(153)

    // 3. Resumen Gerencial y Gas leen 100% del historial sin techos duros (sin limit: 4000 / 3000 / 2000 / 800)
    const mgrSrc = readRepoFile('app/src/lib/managerialSummaryService.js')
    expect(mgrSrc).not.toMatch(/limit:\s*(?:4000|3000|2000)\b/)
    const gasRepoSrc = readRepoFile('app/src/repositories/gasMovementsRepository.js')
    expect(gasRepoSrc).toContain('findAllBatched')
    expect(gasRepoSrc).not.toContain('limit = 800')

    // 4. Paracaídas global RouteErrorBoundary montado sobre <Outlet /> en Layout.jsx
    const layoutSrc = readRepoFile('app/src/components/Layout.jsx')
    expect(layoutSrc).toContain('RouteErrorBoundary')
    expect(layoutSrc).toContain('<Outlet />')

    // 5. Candados mecánicos FL-025 activos en antiRegressionChecks.mjs
    const guardSrc = readRepoFile('app/scripts/lib/antiRegressionChecks.mjs')
    expect(guardSrc).toContain('REQUIRED_PROGRESSIVE_GRID_SURFACES')
    expect(guardSrc).toContain('REQUIRED_HISTORY_RANGE_SURFACES')
    expect(guardSrc).toContain('REQUIRED_BATCHED_REPOSITORIES')
  })

  it('FL-026: blinda Cuentas Corrientes de Talleres en 3 Capas (PER_KG solo MATERIALES, BY_VOUCHER, IVA neto y auditoría)', () => {
    expect(STATUS_BY_ID.get('FL-026')).toBe('blindado')

    // Capa 1: Repositorio sin techo 1000
    const repoSrc = readRepoFile('app/src/repositories/thirdPartyCcRepository.js')
    expect(repoSrc).toContain('findAllBatched')
    expect(repoSrc).toContain('upsertBySourceKey')

    // Capa 2: Motor puro filtra MATERIALES en PER_KG, descuenta IVA 21% y soporta BY_VOUCHER
    expect(computePaymentNetUsd({ paymentType: 'ECHEQ_ARS', amountArs: 1815000, exchangeRate: 1500, hasIva: true, ivaPct: 21 }).netUsd).toBe(1000)

    const perKgLedger = buildThirdPartyCcLedger({
      account: { id: 'a1', worker_id: 'w1', operational_name: 'INA PANTOGRAFO', legal_name: 'PAMPA NAVAL', pricing_mode: 'PER_KG', current_rate_usd: 1.25, opening_balance_usd: 0, cancellation_mode: 'FIFO' },
      materials: [
        { id: 'm1', name: 'CHAPA', category: 'MATERIALES', weight_kg: 52 },
        { id: 'm2', name: 'DISCO', category: 'CONSUMIBLES', weight_kg: 0.3 },
      ],
      panolRemitoTx: [
        { id: 'x1', material_id: 'm1', worker_id: 'w1', voucher_number: '100', quantity_withdrawn: 2, weight_total: 104, transaction_date: '2026-11-10T15:00:00Z' },
        { id: 'x2', material_id: 'm2', worker_id: 'w1', voucher_number: '101', quantity_withdrawn: 10, weight_total: 3, transaction_date: '2026-11-10T15:00:00Z' },
      ],
      payments: [{ id: 'p1', payment_date: '2026-11-12', payment_type: 'EFECTIVO_USD', amount_usd: 130 }],
    })
    expect(perKgLedger.debeRows).toHaveLength(1)
    expect(perKgLedger.totals).toMatchObject({ totalKilos: 104, totalDebeUsd: 130, totalHaberUsd: 130, balanceUsd: 0 })
    expect(perKgLedger.debeRows[0].isCancelled).toBe(true)

    const byVoucherLedger = buildThirdPartyCcLedger({
      account: { id: 'a2', worker_id: 'w2', operational_name: 'TECO TALLER', pricing_mode: 'BY_VOUCHER', cancellation_mode: 'FIFO' },
      thirdPartyServices: [{ id: 's1', contractor_id: 'w2', service_date: '2026-11-01', internal_remito_number: '55', amount_usd: 400 }],
    })
    expect(byVoucherLedger.debeRows).toHaveLength(1)
    expect(byVoucherLedger.totals.balanceUsd).toBe(-400)

    // Capa 3 & Servicio: Canónicos + auditoría obligatoria
    expect(readRepoFile('app/src/components/terceros/cc/TercerosCuentasCorrientesPanel.jsx')).toContain('CanonicalZone3Toolbar')
    expect(readRepoFile('app/src/components/terceros/cc/TercerosCcDebeTable.jsx')).toContain('CanonicalOtBadge')
    expect(readRepoFile('app/src/components/terceros/cc/TercerosCcPaymentModal.jsx')).toContain('CanonicalStepperStep')
    expect(readRepoFile('app/src/services/thirdPartyCcService.js')).toContain('logRowAction')
    expect(readRepoFile('app/src/services/thirdPartyCcLedgerMutations.js')).toContain('logCellChange')
  })

  it('FL-027: blinda Motor General Excel/Sheets en 4 capas (selección, columna, Ctrl+Clic, fórmula click-safe y candado mecánico)', () => {
    expect(STATUS_BY_ID.get('FL-027')).toBe('blindado')

    // Capa 1: Parseo argentino + columna completa + Ctrl+Clic salteado + TSV 2D + orden fecha AR
    expect(parseSheetNumber('US$ 1.146,97')).toBe(1146.97)
    expect(parseSheetNumber('-US$ 101.531,77')).toBe(-101531.77)
    expect(parseSheetNumber('15/01/2025')).toBeNull()

    const cols = [
      { key: 'fecha', label: 'Fecha', type: 'date' },
      { key: 'usd', label: 'Monto US$', isNumeric: true, formatType: 'usd' },
    ]
    const sampleRows = [
      { id: '1', fecha: '15/01/2025', usd: 'US$ 1.146,97' },
      { id: '2', fecha: '20/12/2024', usd: 'US$ 53,03' },
      { id: '3', fecha: '02/05/2025', usd: 'US$ 300,00' },
    ]
    expect(computeSheetStats(buildColumnRange(1, sampleRows.length), sampleRows, cols)).toMatchObject({
      sum: 1500, avg: 500, min: 53.03, max: 1146.97, count: 3, numericCount: 3, unique: 3, scope: 'column', formatType: 'usd',
    })
    expect(computeSheetStats([
      { startRow: 0, endRow: 0, startCol: 1, endCol: 1 },
      { startRow: 2, endRow: 2, startCol: 1, endCol: 1 },
    ], sampleRows, cols)).toMatchObject({ sum: 1446.97, count: 2, scope: 'multi' })
    expect(buildSelectionTsv([{ startRow: 0, endRow: 1, startCol: 0, endCol: 1 }], sampleRows, cols)).toBe('15/01/2025\tUS$ 1.146,97\n20/12/2024\tUS$ 53,03')
    expect(sortRowsByColumn(sampleRows, cols[0], 'asc').map((r) => r.id)).toEqual(['2', '1', '3'])

    // Capa 2 & 3: Formula click-safe + Barra Sheets 7 métricas / 1 por tabla
    const formulaSrc = readRepoFile('app/src/components/canonical/FormulaNumericInput.jsx')
    expect(formulaSrc).toContain('onMouseDown={(e) => e.stopPropagation()}')
    expect(formulaSrc).toContain('onDoubleClick={(e) => e.stopPropagation()}')

    const barSrc = readRepoFile('app/src/components/GridStatusBarBottom.jsx')
    expect(barSrc).toContain('Contar números')
    expect(barSrc).toContain('Únicos')
    expect(barSrc).toContain('isFixed')

    // Capa 4: Candado mecánico <table en antiRegressionChecks.mjs
    const guardSrc = readRepoFile('app/scripts/lib/antiRegressionChecks.mjs')
    expect(guardSrc).toContain('NON_SPREADSHEET_TABLE_ALLOWLIST')
    expect(guardSrc).toContain('FL-027')
  })

  it('FL-028: blinda Salto de renglón canónico en 3 capas (multilineKeyHandler + piezas canónicas + consumidores + candado repo-hygiene)', () => {
    expect(STATUS_BY_ID.get('FL-028')).toBe('blindado')

    // Capa 1: Motor puro en app/src/lib/multilineKeyHandler.js
    expect(fs.existsSync(path.join(ROOT_DIR, 'app/src/lib/multilineKeyHandler.js'))).toBe(true)
    expect(isNewlineChord({ key: 'Enter', ctrlKey: true })).toBe(true)
    expect(isNewlineChord({ key: 'Enter', shiftKey: true })).toBe(true)
    expect(isNewlineChord({ key: 'Enter' })).toBe(false)

    let prevented = false
    let changedVal = null
    const ctrlRes = applyMultilineKeyDown(
      {
        key: 'Enter',
        ctrlKey: true,
        target: { selectionStart: 4, selectionEnd: 4 },
        preventDefault: () => { prevented = true },
      },
      { value: 'HolaMundo', onChange: (v) => { changedVal = v } }
    )
    expect(prevented).toBe(true)
    expect(changedVal).toBe('Hola\nMundo')
    expect(ctrlRes).toEqual({
      insertedNewline: true,
      submitted: false,
      nextValue: 'Hola\nMundo',
      nextCaretPos: 5,
    })

    let shiftVal = null
    const shiftRes = applyMultilineKeyDown(
      {
        key: 'Enter',
        shiftKey: true,
        target: { selectionStart: 1, selectionEnd: 1 },
        preventDefault: () => {},
      },
      { value: 'AB', onChange: (v) => { shiftVal = v } }
    )
    expect(shiftVal).toBe('A\nB')
    expect(shiftRes.insertedNewline).toBe(true)

    let enterPrevented = false
    let submitted = false
    let changedOnSubmit = false
    const submitRes = applyMultilineKeyDown(
      { key: 'Enter', preventDefault: () => { enterPrevented = true } },
      {
        value: 'Texto',
        onChange: () => { changedOnSubmit = true },
        onSubmitEnter: () => { submitted = true },
      }
    )
    expect(enterPrevented).toBe(true)
    expect(submitted).toBe(true)
    expect(changedOnSubmit).toBe(false)
    expect(submitRes).toEqual({ insertedNewline: false, submitted: true, nextCaretPos: null })

    expect(shouldShowMultilinePreview('')).toBe(false)
    expect(shouldShowMultilinePreview('   ')).toBe(false)
    expect(shouldShowMultilinePreview('L1\nL2')).toBe(true)
    expect(shouldShowMultilinePreview('Simple', { isTruncated: false })).toBe(false)
    expect(shouldShowMultilinePreview('Largo', { isTruncated: true })).toBe(true)

    // Capa 2 y 3: Piezas canónicas
    const inputSrc = readRepoFile('app/src/components/canonical/CanonicalMultilineInput.jsx')
    expect(inputSrc).toContain('applyMultilineKeyDown')
    expect(inputSrc).toContain('createPortal')
    expect(inputSrc).toContain('computeGridCellPopoverPosition')
    expect(inputSrc).toContain('grid-cell')

    const textSrc = readRepoFile('app/src/components/canonical/CanonicalMultilineText.jsx')
    expect(textSrc).toContain('whitespace-pre-line')

    const previewSrc = readRepoFile('app/src/components/canonical/CanonicalMultilineCellPreview.jsx')
    expect(previewSrc).toContain('createPortal')
    expect(previewSrc).toContain('whitespace-pre-line')
    expect(previewSrc).toContain('shouldShowMultilinePreview')
    expect(previewSrc).toContain('computeGridCellPopoverPosition')

    // Consumidores migrados (Etapas 2, 3 y 4)
    const multilineInputConsumers = [
      'app/src/components/admin/AdminMaterialPricingPolicyCard.jsx',
      'app/src/components/admin/AdminRolesMatrixPanel.jsx',
      'app/src/components/admin/AdminWorkflowTriggerModals.jsx',
      'app/src/components/admin/AdminWorkflowTriggersMatrixPanel.jsx',
      'app/src/components/admin/SilenceComplianceAlertModal.jsx',
      'app/src/components/admin/ai/AiPromptsVersionCard.jsx',
      'app/src/components/admin/ai/AiSandboxAndLogsSection.jsx',
      'app/src/components/canonical/CanonicalRequestExpansionModal.jsx',
      'app/src/components/canonical/CanonicalShipTanksEditor.jsx',
      'app/src/components/canonical/CanonicalTankTestResolutionCard.jsx',
      'app/src/components/canonical/LaborReviewChatCard.jsx',
      'app/src/components/canonical/Stage3AlertsTray.jsx',
      'app/src/components/compras/ComprasOcrPanel.jsx',
      'app/src/components/compras/ComprasProveedoresPanel.jsx',
      'app/src/components/compras/ComprasRowCells.jsx',
      'app/src/components/compras/OrderAttachmentsModal.jsx',
      'app/src/components/compras/OrderFormModal.jsx',
      'app/src/components/compras/PartialDeliveryModal.jsx',
      'app/src/components/ComprasSettingsPanel.jsx',
      'app/src/components/costControl/CostControlClarificationModal.jsx',
      'app/src/components/costControl/CostControlMaterialRow.jsx',
      'app/src/components/dashboard/DashboardShipWorkflowAlertsCard.jsx',
      'app/src/components/dashboard/DashboardUndockAndZarpeAlertsBlock.jsx',
      'app/src/components/labor/LaborClockAssignSheet.jsx',
      'app/src/components/labor/LaborCrewRow.jsx',
      'app/src/components/labor/LaborModals.jsx',
      'app/src/components/labor/LaborRowTrailingCells.jsx',
      'app/src/components/labor/LaborTabulatorPanel.jsx',
      'app/src/components/labor/resumen/LaborResumenContratadosTable.jsx',
      'app/src/components/panol/GasFinalReturnModal.jsx',
      'app/src/components/panol/GasSupplierMovementModal.jsx',
      'app/src/components/panol/GasTraceabilityGrid.jsx',
      'app/src/components/panol/MultiWithdrawalModal.jsx',
      'app/src/components/panol/PanolBasketFastEntryCard.jsx',
      'app/src/components/panol/PanolModals.jsx',
      'app/src/components/panol/PanolMovimientosPanel.jsx',
      'app/src/components/panol/StockAdjustModal.jsx',
      'app/src/components/panol/StockAuditBatchModal.jsx',
      'app/src/components/personal/PersonalDeactivateWorkerModal.jsx',
      'app/src/components/resumenGerencial/BillingLineItemsBlock.jsx',
      'app/src/components/resumenGerencial/BillingPreSendReviewModal.jsx',
      'app/src/components/resumenGerencial/BillingVisitPaymentForm.jsx',
      'app/src/components/resumenGerencial/BillingVisitPaymentsPanel.jsx',
      'app/src/components/ships/ShipMovementFormModal.jsx',
      'app/src/components/ships/ShipsModals.jsx',
      'app/src/components/ships/ShipVisitUndockDateCard.jsx',
      'app/src/components/terceros/cc/TercerosCcAccountModal.jsx',
      'app/src/components/terceros/cc/TercerosCcPaymentModal.jsx',
      'app/src/components/terceros/cc/TercerosCcRateAndEntryModals.jsx',
      'app/src/components/terceros/prc/TercerosPrcAnnulModal.jsx',
      'app/src/components/terceros/prc/TercerosPrcIssueModal.jsx',
      'app/src/components/terceros/TercerosFilasPanel.jsx',
      'app/src/components/terceros/TercerosModals.jsx',
      'app/src/components/terceros/TercerosVoucherCrossChangeModal.jsx',
      'app/src/components/tesoreria/contratados/TesoreriaContratadosInlineRow.jsx',
      'app/src/components/tesoreria/contratados/TesoreriaContratadosRow.jsx',
      'app/src/components/tesoreria/TesoreriaCcModal.jsx',
      'app/src/components/workOrders/BillingExpansionAlertsCard.jsx',
      'app/src/components/workOrders/ForemanBillingExpansionModal.jsx',
      'app/src/components/workOrders/OtCatalogEditor.jsx',
      'app/src/components/workOrders/OtCatalogLineItemsTable.jsx',
      'app/src/components/workOrders/ReopenWorkOrderModal.jsx',
      'app/src/components/workOrders/WorkOrderSeparateModal.jsx',
      'app/src/components/workOrders/WorkOrdersModals.jsx',
      'app/src/components/workOrders/WorkOrdersUnificadoPanel.jsx',
      'app/src/components/workOrders/WorkOrderUnifyModal.jsx',
    ]
    for (const rel of multilineInputConsumers) {
      expect(readRepoFile(rel)).toMatch(/^\s*import\b[^\r\n]*\bCanonicalMultilineInput\b/m)
    }

    const multilineTextConsumers = [
      'app/src/components/admin/AdminAlertsCompliancePanel.jsx',
      'app/src/components/admin/SilenceComplianceAlertModal.jsx',
      'app/src/components/canonical/Stage3AlertsTray.jsx',
      'app/src/components/costControl/CostControlClarificationModal.jsx',
      'app/src/components/dashboard/MariaJoseShipDocsAndPrcCard.jsx',
      'app/src/components/labor/LaborModals.jsx',
      'app/src/components/personal/MariaJoseContractAlertsCard.jsx',
      'app/src/components/ships/ShipsEstadiasPanel.jsx',
      'app/src/components/ships/ShipsModals.jsx',
      'app/src/components/terceros/cc/TercerosCcHaberTable.jsx',
      'app/src/components/terceros/TercerosFichasPanel.jsx',
      'app/src/components/terceros/TercerosModals.jsx',
      'app/src/components/tesoreria/TesoreriaGovernanceBanner.jsx',
      'app/src/components/workOrders/BillingExpansionAlertsCard.jsx',
      'app/src/components/workOrders/MariaJoseBudgetAlertsCard.jsx',
      'app/src/components/workOrders/WorkOrdersModals.jsx',
      'app/src/components/ZeroCostAlertHoverCard.jsx',
    ]
    for (const rel of multilineTextConsumers) {
      expect(readRepoFile(rel)).toMatch(/^\s*import\b[^\r\n]*\bCanonicalMultilineText\b/m)
    }

    const multilinePreviewConsumers = [
      'app/src/components/compras/ComprasProveedoresPanel.jsx',
      'app/src/components/compras/ComprasRowCells.jsx',
      'app/src/components/labor/LaborRowTrailingCells.jsx',
      'app/src/components/labor/resumen/LaborResumenContratadosTable.jsx',
      'app/src/components/labor/resumen/LaborResumenNovedadesTable.jsx',
      'app/src/components/panol/GasTraceabilityGrid.jsx',
      'app/src/components/panol/PanolEntradasPanel.jsx',
      'app/src/components/panol/PanolMovimientosPanel.jsx',
      'app/src/components/panol/PanolStockAuditPanel.jsx',
      'app/src/components/resumenGerencial/ResumenHojaHorasPanel.jsx',
      'app/src/components/resumenGerencial/ResumenHojaMaterialesPanel.jsx',
      'app/src/components/resumenGerencial/ResumenHojaTercerosPanel.jsx',
      'app/src/components/ships/ShipsEstadiasPanel.jsx',
      'app/src/components/terceros/prc/TercerosPrcRegistryTable.jsx',
      'app/src/components/terceros/TercerosFilasPanel.jsx',
      'app/src/components/tesoreria/contratados/TesoreriaContratadosRow.jsx',
      'app/src/components/tesoreria/TesoreriaCcTable.jsx',
      'app/src/components/workOrders/WorkOrdersUnificadoPanel.jsx',
    ]
    for (const rel of multilinePreviewConsumers) {
      expect(readRepoFile(rel)).toMatch(/^\s*import\b[^\r\n]*\bCanonicalMultilineCellPreview\b/m)
    }

    // Capa 4: Candado mecánico en hygiene.config.json + antiRegressionChecks.mjs
    const hygieneCfg = JSON.parse(readRepoFile('app/scripts/hygiene.config.json'))
    const textareaRule = hygieneCfg.prohibitedPatterns.find((p) => p.id === 'FL-028-TEXTAREA')
    const freetextRule = hygieneCfg.prohibitedPatterns.find((p) => p.id === 'FL-028-FREETEXT-INPUT')
    expect(textareaRule).toBeDefined()
    expect(freetextRule).toBeDefined()
    expect(freetextRule.allowlist).toEqual([
      'app/src/components/admin/AdminComplianceFilterBar.jsx',
      'app/src/components/ships/ShipVisitBitacoraDocsSection.jsx',
      'app/src/components/workOrders/OtCatalogModal.jsx',
    ])
    const guardSrc = readRepoFile('app/scripts/lib/antiRegressionChecks.mjs')
    expect(guardSrc).toContain('pat.allowlist.has(rel)')

    const textareaRe = new RegExp(textareaRule.pattern, textareaRule.flags || '')
    expect(textareaRe.test('<textarea value={v} />')).toBe(true)
    expect(textareaRe.test("tagName === 'TEXTAREA'")).toBe(false)

    const freetextRe = new RegExp(freetextRule.pattern, freetextRule.flags || '')
    expect(freetextRe.test('<input type="text" value={v} onChange={(e) => set(e.target.value)} placeholder="Observaciones" />')).toBe(true)
    expect(freetextRe.test('<input value={notes} onChange={(e) => set(e.target.value)} type="text" />')).toBe(true)
    expect(freetextRe.test('<input type="date" value={d} />\n<span>{notes}</span>')).toBe(false)
    expect(freetextRe.test('<input type="text" value={name} placeholder="Nombre" />\n<p>{description}</p>')).toBe(false)
  })

  it('FL-029: Zona 0 Centro de Notificaciones + Blindaje 4 Zonas (candado mecánico y casos negativos)', () => {
    // 1. Zona 0 cableada en Layout + Zone0ActionsBar + CanonicalNotificationBell
    const layoutSrc = readRepoFile('app/src/components/Layout.jsx')
    expect(layoutSrc).toContain('alon-zone-0')
    expect(layoutSrc).toContain('zone0-topbar')
    expect(layoutSrc).toContain('Zone0ActionsBar')

    const zone0BarSrc = readRepoFile('app/src/components/canonical/Zone0ActionsBar.jsx')
    expect(zone0BarSrc).toContain('zone0-actions-bar')
    expect(zone0BarSrc).toContain('CanonicalNotificationBell')
    expect(zone0BarSrc).toContain('extraActions')

    // 2. Pantallas operativas limpias (sin bandejas inline) y Dashboard con KPI de Deuda en Zona 2
    const dashboardSrc = readRepoFile('app/src/pages/Dashboard.jsx')
    expect(dashboardSrc).toContain('DashboardAlertDebtKpiCard')
    expect(dashboardSrc).not.toMatch(/<(?:Stage3AlertsTray|DashboardShipWorkflowAlertsCard|MariaJoseContractAlertsCard|MariaJoseBudgetAlertsCard|BillingExpansionAlertsCard)\b/)

    expect(readRepoFile('app/src/pages/Personal.jsx')).not.toMatch(/<PersonalGovernanceAlertsCard\b/)
    expect(readRepoFile('app/src/pages/Terceros.jsx')).not.toMatch(/<CanonicalTercerosAlertsCard\b/)
    expect(readRepoFile('app/src/pages/Tesoreria.jsx')).not.toMatch(/<Stage3AlertsTray\b/)
    expect(readRepoFile('app/src/components/labor/LaborCargaPanel.jsx')).not.toMatch(/<LaborClockReconciliationBanner\b/)

    // 3. Candado mecánico FL-029-INLINE-ALERTS y FL-029-ZONE-BUDGET (incluye casos negativos)
    const hygieneCfg = JSON.parse(readRepoFile('app/scripts/hygiene.config.json'))
    const inlineAlertsRule = hygieneCfg.prohibitedPatterns.find((p) => p.id === 'FL-029-INLINE-ALERTS')
    const zoneBudgetRule = hygieneCfg.prohibitedPatterns.find((p) => p.id === 'FL-029-ZONE-BUDGET')
    expect(inlineAlertsRule).toBeDefined()
    expect(zoneBudgetRule).toBeDefined()
    expect(inlineAlertsRule.allowlist).toContain('app/src/components/admin/AdminAlertsCompliancePanel.jsx')
    expect(zoneBudgetRule.includeCanonical).toBe(true)

    const guardSrc = readRepoFile('app/scripts/lib/antiRegressionChecks.mjs')
    expect(guardSrc).toContain('pat.includeCanonical')

    const inlineAlertsRe = new RegExp(inlineAlertsRule.pattern, inlineAlertsRule.flags || '')
    expect(inlineAlertsRe.test('<Stage3AlertsTray alerts={[]} />')).toBe(true)
    expect(inlineAlertsRe.test('<PersonalGovernanceAlertsCard alerts={[]} />')).toBe(true)
    expect(inlineAlertsRe.test('<DashboardAlertDebtKpiCard />')).toBe(false)

    const zoneBudgetRe = new RegExp(zoneBudgetRule.pattern, zoneBudgetRule.flags || '')
    expect(zoneBudgetRe.test('<div className="alon-zone-5">')).toBe(true)
    expect(zoneBudgetRe.test('<div className="alon-zone-alerts">')).toBe(true)
    expect(zoneBudgetRe.test('<div className="alon-zone-0">')).toBe(false)
    expect(zoneBudgetRe.test('<div className="alon-zone-context">')).toBe(false)
    expect(zoneBudgetRe.test('<div className="alon-zone-kpis">')).toBe(false)
    expect(zoneBudgetRe.test('<div className="alon-zone-toolbar">')).toBe(false)
    expect(zoneBudgetRe.test('<div className="alon-zone-grid">')).toBe(false)
  })

  it('FL-030: Motor General de Dictado por Voz -> Datos Tabulados en 3 Capas + Gobernanza /admin?tab=ia', () => {
    // Capa 1: Contrato Zod compartido + permisos extensibles por puesto
    const cfg = VoiceTabulatorConfigSchema.parse({ enabledRoleKeys: ['PANOLERO'] })
    expect(cfg.enabledContexts).toContain('TANQUES_PRUEBAS')
    expect(canRoleUseVoiceTabulator({ orgRole: { role_key: 'JEFE_OBRA_1', security_level: 'OPERATIVO' } })).toBe(true)
    expect(canRoleUseVoiceTabulator({ orgRole: { role_key: 'PANOLERO', security_level: 'OPERATIVO' } })).toBe(false)
    expect(
      canRoleUseVoiceTabulator({
        orgRole: { role_key: 'PANOLERO', security_level: 'OPERATIVO' },
        extraEnabledRoleKeys: cfg.enabledRoleKeys,
      })
    ).toBe(true)

    // Capa 2: Registro multi-contexto con TANQUES_PRUEBAS implementado + parseo determinístico sin escritura ciega
    const contexts = listVoiceTabulatorContexts({ includeUnimplemented: true })
    const tanquesCtx = contexts.find((c) => c.id === 'TANQUES_PRUEBAS')
    expect(tanquesCtx?.implemented).toBe(true)
    const parsed = tanquesCtx.parseLocal('gasoil popa estribor 5.7 m3 sin complicaciones')
    expect(parsed.answer).toBe('SI')
    expect(parsed.items[0].tipo).toBe('COMBUSTIBLE')

    // Capa 3 & 4: UI canónica conectada + AiGovernancePanel modularizado (<=300L) + Edge Function multi-contexto + candado hygiene
    const cardSrc = readRepoFile('app/src/components/canonical/CanonicalTankTestResolutionCard.jsx')
    expect(cardSrc).toContain('CanonicalVoiceTabulatorPanel')
    expect(cardSrc).toContain('canUseVoiceTabulator')

    for (const rel of [
      'app/src/components/AiGovernancePanel.jsx',
      'app/src/components/admin/ai/AiProviderConfigCard.jsx',
      'app/src/components/admin/ai/AiPromptsVersionCard.jsx',
      'app/src/components/admin/ai/AiSandboxAndLogsSection.jsx',
    ]) {
      const lines = readRepoFile(rel).split(/\r?\n/).length
      expect(lines).toBeLessThanOrEqual(300)
    }

    const edgeSrc = readRepoFile('supabase/functions/parse-crew-message/index.ts')
    expect(edgeSrc).toContain('contextId')

    const hygieneCfg = JSON.parse(readRepoFile('app/scripts/hygiene.config.json'))
    const voiceGroup = (hygieneCfg.requiredSurfaces?.groups || []).find((g) => g.id === 'voice-tabulator-3layers')
    expect(voiceGroup?.requiredTokens).toContain('CanonicalVoiceTabulatorPanel')
  })
})
