import { useState } from 'react'
import { stampNewRecordWithFolio } from '../lib/monotonicFolioEngine'
import { syncContractExpiryAlertsService } from '../lib/contractorDeductionsService'
import { buildWorkerGroupSyncPatch, buildWorkerSavePayload } from '../lib/personalNominaFormHelpers'
import {
  persistWorkerWithSchemaFallbackService,
  logWorkerModalSaveAuditService,
  saveOrganizationRolesService
} from '../services/personalNominaService'
import {
  triggerPostCreateWorkerAlertsService,
  deactivateWorkerWithDateService,
  reactivateWorkerService,
  persistMasterTradesService
} from '../services/personalGovernanceService'

export function usePersonalNominaModalActions({
  workers,
  setWorkers,
  reloadWorkers,
  dollarRate,
  state,
  applyWorkerSinglePatch
}) {
  const [deactivateTarget, setDeactivateTarget] = useState(null)
  const [deactivatingWorker, setDeactivatingWorker] = useState(false)
  const {
    showGridFeedback,
    editingWorker, setEditingWorker,
    setIsNewModalOpen,
    setSavingWorker,
    isCustomGroup, customGroupName, formData,
    rolesFormData, setOrgRoles, setIsRolesModalOpen, setSavingRoles,
    customTrades, setCustomTrades, newTradeInput, setNewTradeInput,
    targetWorkerForNewTrade, setTargetWorkerForNewTrade, setIsAddTradeModalOpen
  } = state

  const handleSaveSubmit = async (e) => {
    e.preventDefault()
    setSavingWorker(true)
    try {
      const { payload, finalGroup } = buildWorkerSavePayload(formData, {
        isCustomGroup,
        customGroupName,
        dollarRate
      })

      if (editingWorker) {
        const { data, missingContractCols } = await persistWorkerWithSchemaFallbackService({
          mode: 'update',
          targetId: editingWorker.id,
          payload,
          syncGroup: finalGroup
        })

        const groupPatch = finalGroup !== 'ASTILLERO' ? buildWorkerGroupSyncPatch(payload) : null
        const updatedWorkersList = workers.map((w) => {
          if (w.id === editingWorker.id) return { ...w, ...payload }
          if (groupPatch && w.work_group === finalGroup) return { ...w, ...groupPatch }
          return w
        })
        setWorkers(updatedWorkersList)
        syncContractExpiryAlertsService(updatedWorkersList)
        await triggerPostCreateWorkerAlertsService(data?.[0] || { ...editingWorker, ...payload })
        await logWorkerModalSaveAuditService({ isEdit: true, workerId: editingWorker.id, payload })

        showGridFeedback(
          missingContractCols ? 'info' : 'success',
          missingContractCols
            ? 'Operario actualizado. Ejecutá migraciones pendientes en Supabase para guardar todos los campos.'
            : `Registro de ${payload.name} (${finalGroup}) actualizado con éxito.`,
          3500
        )
        setEditingWorker(null)
      } else {
        const { data, missingContractCols } = await persistWorkerWithSchemaFallbackService({ mode: 'insert', payload, syncGroup: finalGroup })
        const createdObj = data?.[0] || { ...payload, id: Date.now().toString() }
        const newRecord = stampNewRecordWithFolio(createdObj, workers)
        const groupPatch = finalGroup !== 'ASTILLERO' ? buildWorkerGroupSyncPatch(payload) : null
        const updatedWorkersList = [
          newRecord,
          ...(groupPatch ? workers.map((w) => (w.work_group === finalGroup ? { ...w, ...groupPatch } : w)) : workers)
        ]
        setWorkers(updatedWorkersList)
        syncContractExpiryAlertsService(updatedWorkersList)
        await triggerPostCreateWorkerAlertsService(newRecord)
        await logWorkerModalSaveAuditService({ isEdit: false, workerId: newRecord.id, payload, rowData: payload })

        showGridFeedback(
          missingContractCols ? 'info' : 'success',
          missingContractCols
            ? `Operario ${payload.name} creado (aplicá migraciones para campos extendidos).`
            : `Operario ${payload.name} agregado al Grupo ${finalGroup}. Avisos enviados según rol.`,
          3500
        )
        setIsNewModalOpen(false)
      }
    } catch (err) {
      console.error(err)
      showGridFeedback('error', `Error al guardar: ${err.message}`, 3500)
    } finally {
      setSavingWorker(false)
    }
  }

  const handleSaveRolesSubmit = async (e) => {
    e.preventDefault()
    setSavingRoles(true)
    try {
      const updatedMap = await saveOrganizationRolesService({ rolesFormData })
      if (Object.keys(updatedMap).length > 0) setOrgRoles((prev) => ({ ...prev, ...updatedMap }))
      showGridFeedback('success', 'Titulares de puestos organizacionales actualizados en todo el sistema.', 3500)
      setIsRolesModalOpen(false)
    } catch (err) {
      console.error(err)
      showGridFeedback('error', `Error al actualizar puestos: ${err.message}`, 3500)
    } finally {
      setSavingRoles(false)
    }
  }

  const handleAddTradeSubmit = async (e) => {
    e.preventDefault()
    const cleaned = newTradeInput.trim().toUpperCase()
    if (!cleaned) {
      showGridFeedback('error', 'Por favor ingresá el nombre del rubro.')
      return
    }
    try {
      const nextList = Array.from(new Set([...(customTrades || []), cleaned])).sort()
      await persistMasterTradesService({ trades: nextList })
      setCustomTrades(nextList)
      if (targetWorkerForNewTrade) {
        await applyWorkerSinglePatch(targetWorkerForNewTrade.id, 'trade', cleaned)
        showGridFeedback('success', `Rubro "${cleaned}" guardado en maestro y asignado a ${targetWorkerForNewTrade.name}.`)
      } else {
        showGridFeedback('success', `Rubro "${cleaned}" agregado y persistido en el catálogo maestro.`)
      }
      setIsAddTradeModalOpen(false)
      setNewTradeInput('')
      setTargetWorkerForNewTrade(null)
    } catch (err) {
      showGridFeedback('error', `No se pudo guardar el rubro: ${err.message}`)
    }
  }

  const confirmDeactivateWorker = async ({ worker, inactiveFromDate, reason }) => {
    try {
      setDeactivatingWorker(true)
      const updated = await deactivateWorkerWithDateService({ worker, inactiveFromDate, reason })
      setWorkers((prev) => prev.map((w) => (w.id === worker.id ? { ...w, ...updated, status: 'INACTIVO', inactive_from_date: inactiveFromDate } : w)))
      showGridFeedback('info', `${worker.name} dado de baja desde ${inactiveFromDate}. Se avisó a Sabrina para retirarlo del reloj.`, 4000)
      setDeactivateTarget(null)
    } catch (err) {
      showGridFeedback('error', `Error al dar de baja: ${err.message}`, 3500)
      reloadWorkers?.()
    } finally {
      setDeactivatingWorker(false)
    }
  }

  const confirmReactivateWorker = async ({ worker, newWorkGroup }) => {
    try {
      setDeactivatingWorker(true)
      const updated = await reactivateWorkerService({ worker, newWorkGroup })
      setWorkers((prev) => prev.map((w) => (w.id === worker.id ? { ...w, ...updated, status: 'ACTIVO', inactive_from_date: null } : w)))
      showGridFeedback('success', `${worker.name} reactivado preservando historial. Se avisó a Sabrina para re-enrolar en reloj.`, 4000)
      setDeactivateTarget(null)
    } catch (err) {
      showGridFeedback('error', `Error al reactivar: ${err.message}`, 3500)
      reloadWorkers?.()
    } finally {
      setDeactivatingWorker(false)
    }
  }

  return {
    handleSaveSubmit,
    handleSaveRolesSubmit,
    handleAddTradeSubmit,
    deactivateTarget,
    setDeactivateTarget,
    deactivatingWorker,
    confirmDeactivateWorker,
    confirmReactivateWorker
  }
}
