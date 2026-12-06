import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  logCellChange: vi.fn(async () => null),
  shipDocs: { findAll: vi.fn(), uploadToStorage: vi.fn(), insertOne: vi.fn() },
  ships: { updateById: vi.fn() },
  owners: { updateById: vi.fn() },
  shipVisits: { updateById: vi.fn() },
  reqs: { findOne: vi.fn() },
  alerts: { listPending: vi.fn(), insertOne: vi.fn(), updateById: vi.fn(), closeByIds: vi.fn() },
}))

vi.mock('../../src/lib/auditService.js', () => ({ logRowAction: mocks.logRowAction, logCellChange: mocks.logCellChange }))
vi.mock('../../src/repositories/shipsRepository.js', () => ({
  shipDocumentsRepository: mocks.shipDocs,
  shipsRepository: mocks.ships,
}))
vi.mock('../../src/repositories/ownersRepository.js', () => ({ ownersRepository: mocks.owners }))
vi.mock('../../src/repositories/shipVisitsRepository.js', () => ({ shipVisitsRepository: mocks.shipVisits }))
vi.mock('../../src/repositories/complianceAlertsRepository.js', () => ({
  complianceAlertsRepository: mocks.alerts,
  dataRequirementsRepository: mocks.reqs,
}))

import { toggleMissingDocNaFieldService, uploadVisitDocumentService } from '../../src/services/shipVisitDocumentsService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_ROOT = path.resolve(__dirname, '../..')

const SHIP = { id: 'ship-1', name: 'NONO PASCUAL', owner_id: 'own-1', matricula: '', na_fields: {} }
const OWNER = { id: 'own-1', name: 'PESQUERA SRL', cuit: '30-11111111-1', armador_phone: '', email_principal: 'a@b.com', na_fields: {} }
const VISIT = { id: 'vis-1', ship_id: 'ship-1', visit_code: '2026-01', status: 'EN_ASTILLERO', anguilera_status: 'PENDIENTE' }

describe('Etapa 3 · Consola /barcos, Bitácora por Visita y Documentación', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.shipDocs.uploadToStorage.mockResolvedValue({ data: { publicUrl: 'https://cdn.test/plano.pdf' }, error: null })
    mocks.shipDocs.insertOne.mockImplementation(async (p) => ({ data: { id: 'doc-1', ...p }, error: null }))
    mocks.ships.updateById.mockResolvedValue({ data: null, error: null })
    mocks.owners.updateById.mockResolvedValue({ data: null, error: null })
    mocks.shipVisits.updateById.mockImplementation(async (id, patch) => ({ data: { ...VISIT, id, ...patch }, error: null }))
    mocks.reqs.findOne.mockResolvedValue({ data: { id: 'req-1' }, error: null })
    mocks.alerts.listPending.mockResolvedValue({ data: [{ id: 'al-1' }], error: null })
    mocks.alerts.insertOne.mockResolvedValue({ data: { id: 'al-new' }, error: null })
    mocks.alerts.updateById.mockResolvedValue({ data: { id: 'al-1' }, error: null })
    mocks.alerts.closeByIds.mockResolvedValue({ data: [], error: null })
  })

  it('uploadVisitDocumentService sube archivo, enlaza ship_visit_id y cierra alerta de plano_anguilera / informe_pintado', async () => {
    const file = { name: 'Plano Anguilera v1.pdf', size: 12040 }
    const res = await uploadVisitDocumentService({
      ship: SHIP, visit: VISIT, docType: 'plano_anguilera', title: 'Plano Anguilera Nono Pascual', file, actor: 'Ale Camadelli',
    })

    expect(res.publicUrl).toBe('https://cdn.test/plano.pdf')
    expect(mocks.shipDocs.insertOne).toHaveBeenCalledWith(expect.objectContaining({
      ship_id: 'ship-1', ship_visit_id: 'vis-1', doc_type: 'plano_anguilera', file_url: 'https://cdn.test/plano.pdf',
    }))
    expect(mocks.ships.updateById).toHaveBeenCalledWith(
      'ship-1',
      expect.objectContaining({ plan_anguilera_url: 'https://cdn.test/plano.pdf', plan_anguilera_name: 'Plano Anguilera v1.pdf' }),
      { select: null }
    )
    expect(mocks.shipVisits.updateById).toHaveBeenCalledWith(
      'vis-1',
      expect.objectContaining({ anguilera_status: 'SI_COMPLETO', anguilera_doc_id: 'doc-1' }),
      { select: '*' }
    )
    expect(mocks.alerts.closeByIds).toHaveBeenCalledWith(['al-1'], expect.objectContaining({ status: 'COMPLETADO' }))
    expect(mocks.logRowAction).toHaveBeenCalled()
  })

  it('toggleMissingDocNaFieldService actualiza na_fields en ships y owners, resincroniza alerta de María José y audita', async () => {
    const shipRes = await toggleMissingDocNaFieldService({
      ship: SHIP, owner: OWNER, scope: 'ship', fieldKey: 'matricula', isNa: true, actor: 'María José',
    })
    expect(shipRes.naFields.matricula).toBe(true)
    expect(mocks.ships.updateById).toHaveBeenCalledWith('ship-1', { na_fields: { matricula: true } }, { select: null })
    expect(mocks.logCellChange).toHaveBeenCalledWith(expect.objectContaining({ entityType: 'ships', field: 'na_fields.matricula', newValue: true }))

    const updatedShip = { ...SHIP, na_fields: { matricula: true } }
    const ownerRes = await toggleMissingDocNaFieldService({
      ship: updatedShip, owner: OWNER, scope: 'owner', fieldKey: 'armador_phone', isNa: true, actor: 'María José',
    })
    expect(ownerRes.naFields.armador_phone).toBe(true)
    expect(mocks.owners.updateById).toHaveBeenCalledWith('own-1', { na_fields: { armador_phone: true } }, { select: null })
    // Al marcar todos los faltantes como N/A, cierra alerta de María José
    expect(mocks.alerts.closeByIds).toHaveBeenCalledWith(['al-1'], expect.objectContaining({ status: 'COMPLETADO' }))
  })

  it('cumple guardrails arquitectónicos y contratos FL-021 / FL-024 / FL-027 en Etapa 3', () => {
    const uiFiles = [
      'src/components/ships/ShipsLocationConsole.jsx',
      'src/components/ships/ShipMovementFormModal.jsx',
      'src/components/ships/ShipVisitBitacoraModal.jsx',
      'src/components/ships/ShipVisitBitacoraDocsSection.jsx',
    ]
    for (const rel of [...uiFiles, 'src/hooks/useShipsPageState.js', 'src/pages/Ships.jsx']) {
      const code = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8')
      expect(code).not.toMatch(/from\s+['"][^'"]*repositories\//)
      expect(code).not.toMatch(/supabase\.from\s*\(/)
      expect(code).not.toMatch(/new\s+Date\(\)\.toISOString\(\)\.(?:split|slice)/)
      expect(code).not.toMatch(/\.toLocale(?:Date|Time)?String\s*\(/)
    }
    for (const rel of uiFiles) {
      const code = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8')
      expect(code).not.toMatch(/<table\b/)
    }
    const shipsPage = fs.readFileSync(path.join(APP_ROOT, 'src/pages/Ships.jsx'), 'utf8')
    expect(shipsPage).toContain("useModuleTab('barcos')")
    expect(shipsPage).toContain('CanonicalActiveSubmoduleBadge')
    expect(shipsPage).not.toContain('setActiveRolePerspective')
  })
})
