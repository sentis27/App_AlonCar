import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  dataReqRepo: { findOne: vi.fn() },
  complianceRepo: {
    listPending: vi.fn(),
    insertOne: vi.fn(),
    updateById: vi.fn(),
    closeByIds: vi.fn(),
  },
}))

vi.mock('../../src/lib/auditService.js', () => ({
  logRowAction: mocks.logRowAction,
}))

vi.mock('../../src/repositories/complianceAlertsRepository.js', () => ({
  dataRequirementsRepository: mocks.dataReqRepo,
  complianceAlertsRepository: mocks.complianceRepo,
}))

import {
  emitStage3AlertService,
  resolveStage3AlertService,
  toDeterministicUuid,
} from '../../src/services/stage3AlertsCoreService.js'

describe('Validación funcional Bloque 1 — Alertas de Cumplimiento (compliance_alerts)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.dataReqRepo.findOne.mockResolvedValue({
      data: { id: 'req-100', responsible_role: 'admin' },
      error: null,
    })
    mocks.complianceRepo.listPending.mockResolvedValue({ data: [], error: null })
    mocks.complianceRepo.insertOne.mockResolvedValue({
      data: { id: 'alert-new-1', status: 'PENDIENTE' },
      error: null,
    })
    mocks.complianceRepo.updateById.mockResolvedValue({ data: { id: 'alert-upd-1' }, error: null })
    mocks.complianceRepo.closeByIds.mockResolvedValue({ error: null })
  })

  it('valores esperados: emite alerta PENDIENTE nueva y registra auditoría cuando hay actor', async () => {
    const res = await emitStage3AlertService({
      code: 'REQ_ADMIN_TEST',
      entityType: 'system_settings',
      entityId: '2026-11-1Q',
      responsibleRole: 'admin',
      alertMessage: 'Falta valor de dólar para 2026-11-1Q',
      actor: { id: 'u1', name: 'Jorge Sentís' },
    })

    expect(res).toEqual({ id: 'alert-new-1', status: 'PENDIENTE' })
    expect(mocks.complianceRepo.insertOne).toHaveBeenCalledTimes(1)
    expect(mocks.complianceRepo.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        requirement_id: 'req-100',
        entity_type: 'system_settings',
        responsible_role: 'admin',
        status: 'PENDIENTE',
        alert_message: 'Falta valor de dólar para 2026-11-1Q',
      })
    )
    expect(mocks.logRowAction).toHaveBeenCalledTimes(1)
  })

  it('valores esperados: actualiza alerta existente si cambia el mensaje y evita duplicar si es idéntica', async () => {
    mocks.complianceRepo.listPending.mockResolvedValueOnce({
      data: [{ id: 'alert-ex-1', alert_message: 'Mensaje previo', responsible_role: 'admin' }],
      error: null,
    })

    await emitStage3AlertService({
      code: 'REQ_ADMIN_TEST',
      entityType: 'system_settings',
      entityId: '2026-11-1Q',
      responsibleRole: 'admin',
      alertMessage: 'Mensaje actualizado',
    })
    expect(mocks.complianceRepo.updateById).toHaveBeenCalledTimes(1)
    expect(mocks.complianceRepo.insertOne).not.toHaveBeenCalled()

    vi.clearAllMocks()
    mocks.dataReqRepo.findOne.mockResolvedValue({ data: { id: 'req-100', responsible_role: 'admin' }, error: null })
    mocks.complianceRepo.listPending.mockResolvedValueOnce({
      data: [{ id: 'alert-ex-1', alert_message: 'Mensaje actualizado', responsible_role: 'admin' }],
      error: null,
    })

    const unchanged = await emitStage3AlertService({
      code: 'REQ_ADMIN_TEST',
      entityType: 'system_settings',
      entityId: '2026-11-1Q',
      responsibleRole: 'admin',
      alertMessage: 'Mensaje actualizado',
    })
    expect(unchanged).toEqual({ id: 'alert-ex-1', alert_message: 'Mensaje actualizado', responsible_role: 'admin' })
    expect(mocks.complianceRepo.updateById).not.toHaveBeenCalled()
    expect(mocks.complianceRepo.insertOne).not.toHaveBeenCalled()
  })

  it('valores esperados: resuelve alertas pendientes marcándolas COMPLETADO', async () => {
    mocks.complianceRepo.listPending.mockResolvedValueOnce({
      data: [{ id: 'a1' }, { id: 'a2' }],
      error: null,
    })

    const closedCount = await resolveStage3AlertService({
      code: 'REQ_ADMIN_TEST',
      entityType: 'system_settings',
      entityId: '2026-11-1Q',
      completedBy: 'Jorge Sentís',
    })

    expect(closedCount).toBe(2)
    expect(mocks.complianceRepo.closeByIds).toHaveBeenCalledWith(
      ['a1', 'a2'],
      expect.objectContaining({ status: 'COMPLETADO', completed_by: 'Jorge Sentís' })
    )
  })

  it('casos de falla: devuelve null / 0 sin escribir en BD si el requisito no existe o no hay pendientes', async () => {
    mocks.dataReqRepo.findOne.mockResolvedValue({ data: null, error: 'not found' })

    const emitted = await emitStage3AlertService({
      code: 'REQ_INEXISTENTE',
      entityType: 'system_settings',
      entityId: 'x',
      alertMessage: 'No debería insertarse',
    })
    expect(emitted).toBeNull()
    expect(mocks.complianceRepo.insertOne).not.toHaveBeenCalled()

    const resolvedMissingReq = await resolveStage3AlertService({
      code: 'REQ_INEXISTENTE',
      entityType: 'system_settings',
      entityId: 'x',
    })
    expect(resolvedMissingReq).toBe(0)

    mocks.dataReqRepo.findOne.mockResolvedValueOnce({ data: { id: 'req-100' }, error: null })
    mocks.complianceRepo.listPending.mockResolvedValueOnce({ data: [], error: null })
    const resolvedEmpty = await resolveStage3AlertService({
      code: 'REQ_ADMIN_TEST',
      entityType: 'system_settings',
      entityId: 'x',
    })
    expect(resolvedEmpty).toBe(0)
    expect(mocks.complianceRepo.closeByIds).not.toHaveBeenCalled()
  })

  it('toDeterministicUuid preserva UUID válido y genera UUID determinístico para claves de texto', () => {
    const valid = '11111111-2222-4333-8444-555555555555'
    expect(toDeterministicUuid(valid)).toBe(valid)

    const a = toDeterministicUuid('2026-11-1Q')
    const b = toDeterministicUuid('2026-11-1Q')
    const c = toDeterministicUuid('2026-11-2Q')
    expect(a).toBe(b)
    expect(a).not.toBe(c)
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/i)
  })
})
