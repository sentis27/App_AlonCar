/**
 * facialClockService.js
 * Servicio compartido de Reloj Facial en Supabase (flujo 08:30 AM en dos archivos + alertas vivas).
 */
import { logCellChange, logRowAction } from '../lib/auditService.js'
import { formatDateAr, getTodayArIso } from '../lib/dateTimeCanonical.js'
import {
  buildProjectedMorningEntryRecords,
  computeClockShiftSplit,
  evaluate0830UploadCompliance,
  getPreviousWorkdayIso,
  isWeekendIso,
  reconcileClosingCsvAgainstLogs,
  sumLoggedHoursForWorker,
} from '../lib/facialClockRules.js'
import { facialClockRecordsRepository, facialClockUploadsRepository } from '../repositories/facialClockRepository.js'
import { emitStage3AlertService, resolveStage3AlertService } from './stage3AlertsCoreService.js'

const SHEET_NAME = 'Horas · Reloj Biométrico'
const MODULE_ROUTE = '/horas?tab=carga'

const isMissingTableError = (err) => {
  const s = String(err || '')
  return s.includes('42P01') || s.includes('PGRST205') || s.includes('does not exist')
}

export async function importFacialClockCsvService({
  uploadDate = getTodayArIso(),
  uploadType = 'ENTRADA_DIA',
  fileName = 'reloj.csv',
  rawCsv = '',
  parsedRows = [],
  workers = [],
  existingLogs = [],
  isHoliday = false,
  actor = 'Sabrina',
}) {
  if (!Array.isArray(parsedRows) || parsedRows.length === 0) {
    throw new Error('No hay fichajes válidos en el archivo CSV seleccionado.')
  }

  let uploadRow = null
  const upRes = await facialClockUploadsRepository.upsertUpload({
    upload_date: uploadDate,
    upload_type: uploadType,
    file_name: fileName,
    uploaded_by: actor,
    total_workers: parsedRows.length,
    raw_csv: rawCsv ? rawCsv.slice(0, 120000) : null,
    updated_at: new Date().toISOString(),
  })
  if (upRes.error && !isMissingTableError(upRes.error)) throw new Error(upRes.error)
  uploadRow = upRes.data || null

  const existingRecRes = await facialClockRecordsRepository.listByDate(uploadDate)
  const existingRecords = existingRecRes.error ? [] : (existingRecRes.data || [])

  if (uploadType === 'ENTRADA_DIA') {
    const built = buildProjectedMorningEntryRecords({ parsedRows, workers, workDate: uploadDate, isHoliday, existingLogs })
    const recsWithUpload = built.records.map((r) => ({ ...r, upload_id: uploadRow?.id || null }))
    if (recsWithUpload.length > 0 && !isMissingTableError(upRes.error)) {
      const recRes = await facialClockRecordsRepository.upsertRecords(recsWithUpload)
      if (recRes.error && !isMissingTableError(recRes.error)) throw new Error(recRes.error)
    }

    if (built.pendingWorkers.length > 0) {
      await emitStage3AlertService({
        code: 'REQ_RELOJ_HORAS_PENDIENTES', entityType: 'facial_clock_uploads', entityId: `PENDING:${uploadDate}`,
        responsibleRole: 'sabrina', escalatedToAdmin: true,
        alertMessage: `Reloj ${formatDateAr(uploadDate)}: ${built.pendingWorkers.length} persona(s) con horas pendientes de distribuir hasta 0.`,
      })
    }
    for (const abs of built.absentWorkers) {
      await emitStage3AlertService({
        code: 'REQ_RELOJ_AUSENCIA', entityType: 'workers', entityId: `${abs.id}:${uploadDate}`,
        responsibleRole: 'sabrina',
        alertMessage: `Ausencia ${formatDateAr(uploadDate)}: ${abs.name} (Astillero) sin fichaje en entrada.`,
      })
    }
    for (const late of built.lateWorkers) {
      await emitStage3AlertService({
        code: 'REQ_RELOJ_ENTRADA_TARDIA', entityType: 'workers', entityId: `${late.worker_id || late.worker_name}:${uploadDate}`,
        responsibleRole: 'sabrina',
        alertMessage: `Llegada tarde ${formatDateAr(uploadDate)}: ${late.worker_name} fichó ${late.entry_time} (+${late.late_arrival_minutes} min).`,
      })
    }

    await logRowAction({
      action: 'ROW_INSERT', entityType: 'daily_labor_logs', entityId: uploadRow?.id || `CLOCK_IN:${uploadDate}`, entityName: `Reloj Entrada ${uploadDate}`,
      changes: { uploadType, count: recsWithUpload.length, absents: built.absentWorkers.length, lates: built.lateWorkers.length },
      user: actor, sheetName: SHEET_NAME, moduleRoute: MODULE_ROUTE,
    })
    return { uploadRow, tableMissing: isMissingTableError(upRes.error), ...built }
  }

  const recon = reconcileClosingCsvAgainstLogs({ parsedRows, workers, existingRecords, existingLogs, workDate: uploadDate, isHoliday })
  const recsWithUpload = recon.records.map((r) => ({ ...r, upload_id: uploadRow?.id || null }))
  if (recsWithUpload.length > 0 && !isMissingTableError(upRes.error)) {
    const recRes = await facialClockRecordsRepository.upsertRecords(recsWithUpload)
    if (recRes.error && !isMissingTableError(recRes.error)) throw new Error(recRes.error)
  }

  if (recon.discrepancies.length > 0) {
    await emitStage3AlertService({
      code: 'REQ_RELOJ_DIFERENCIA_HORAS', entityType: 'facial_clock_uploads', entityId: `DIFF:${uploadDate}`,
      responsibleRole: 'sabrina', escalatedToAdmin: true,
      alertMessage: `Diferencia reloj vs parte (${formatDateAr(uploadDate)}): ${recon.discrepancies.length} persona(s) requieren revisión de Sabrina/Jorge.`,
    })
  } else {
    await resolveStage3AlertService({ code: 'REQ_RELOJ_DIFERENCIA_HORAS', entityType: 'facial_clock_uploads', entityId: `DIFF:${uploadDate}`, completedBy: actor })
  }

  await logRowAction({
    action: 'ROW_INSERT', entityType: 'daily_labor_logs', entityId: uploadRow?.id || `CLOCK_CLOSE:${uploadDate}`, entityName: `Reloj Cierre ${uploadDate}`,
    changes: { uploadType, count: recsWithUpload.length, discrepancies: recon.discrepancies.length },
    user: actor, sheetName: SHEET_NAME, moduleRoute: MODULE_ROUTE,
  })
  return { uploadRow, tableMissing: isMissingTableError(upRes.error), ...recon }
}

export async function toggleEarlyArrivalDiscardService({ record, discarded, existingLogs = [], isHoliday = false, actor = 'Sabrina' }) {
  if (!record?.id) return record
  const isContractor = Math.round(record.projected_hours || 9) === 8
  const split = computeClockShiftSplit({
    entryTime: record.entry_time || '08:00',
    exitTime: record.exit_time || '',
    isHoliday,
    isWeekend: isWeekendIso(record.work_date),
    isContractor,
    earlyArrivalDiscarded: Boolean(discarded),
  })
  const logged = sumLoggedHoursForWorker(existingLogs, record.work_date, record.worker_name)
  const discrepancy = Math.round((split.totalHours - logged) * 100) / 100
  const patch = {
    early_arrival_discarded: Boolean(discarded),
    actual_normal_hours: split.normalHours,
    actual_extra_50_hours: split.extra50Hours,
    actual_extra_100_hours: split.extra100Hours,
    discrepancy_hours: discrepancy,
    discrepancy_resolved: Math.abs(discrepancy) < 0.25,
    status: Math.abs(discrepancy) < 0.25 ? 'CONCILIADO' : 'DIFERENCIA',
    updated_at: new Date().toISOString(),
  }
  const { data, error } = await facialClockRecordsRepository.updateById(record.id, patch)
  if (error) throw new Error(error)
  await logCellChange({
    entityType: 'daily_labor_logs', entityId: record.id, entityName: `${record.worker_name} (${record.work_date})`,
    field: 'early_arrival_discarded', oldValue: !discarded, newValue: Boolean(discarded),
    user: actor, sheetName: SHEET_NAME, moduleRoute: MODULE_ROUTE,
  })
  return data
}

export async function resolveClockDiscrepancyService({ record, note = 'Revisado', actor = 'Sabrina' }) {
  if (!record?.id) return record
  const { data, error } = await facialClockRecordsRepository.updateById(record.id, {
    discrepancy_resolved: true,
    discrepancy_note: note,
    status: 'CONCILIADO',
    updated_at: new Date().toISOString(),
  })
  if (error) throw new Error(error)
  const dayRes = await facialClockRecordsRepository.listByDate(record.work_date)
  const stillOpen = (dayRes.data || []).some((r) => Math.abs(r.discrepancy_hours || 0) >= 0.25 && !r.discrepancy_resolved)
  if (!stillOpen) {
    await resolveStage3AlertService({ code: 'REQ_RELOJ_DIFERENCIA_HORAS', entityType: 'facial_clock_uploads', entityId: `DIFF:${record.work_date}`, completedBy: actor })
  }
  await logRowAction({
    action: 'STATUS_CHANGE', entityType: 'daily_labor_logs', entityId: record.id, entityName: `${record.worker_name} (${record.work_date})`,
    changes: { discrepancy_resolved: { from: false, to: true }, note },
    user: actor, sheetName: SHEET_NAME, moduleRoute: MODULE_ROUTE,
  })
  return data
}

export async function loadFacialClockDayStateService({ workDate = getTodayArIso(), existingLogs = [], now = new Date() } = {}) {
  const prevWorkdayIso = getPreviousWorkdayIso(workDate)
  const [uploadsRes, recordsRes, prevRecordsRes] = await Promise.all([
    facialClockUploadsRepository.listByDates([workDate, prevWorkdayIso]),
    facialClockRecordsRepository.listByDate(workDate),
    facialClockRecordsRepository.listByDate(prevWorkdayIso),
  ])
  if (uploadsRes.error && isMissingTableError(uploadsRes.error)) {
    return {
      tableMissing: true,
      uploads: [],
      records: [],
      prevDiscrepancies: [],
      pendingWorkers: [],
      compliance0830: evaluate0830UploadCompliance({ now, uploads: [] }),
    }
  }
  const uploads = uploadsRes.data || []
  const records = (recordsRes.data || []).map((r) => {
    const logged = sumLoggedHoursForWorker(existingLogs, workDate, r.worker_name)
    const pendingHours = Math.max(0, Math.round(((r.projected_hours ?? 9) - logged) * 100) / 100)
    return { ...r, distributed_hours: logged, pendingHours }
  })
  const pendingWorkers = records.filter((r) => r.pendingHours > 0)
  const prevDiscrepancies = (prevRecordsRes.data || []).filter((r) => Math.abs(r.discrepancy_hours || 0) >= 0.25 && !r.discrepancy_resolved)
  const todayDiscrepancies = records.filter((r) => Math.abs(r.discrepancy_hours || 0) >= 0.25 && !r.discrepancy_resolved)
  const compliance0830 = evaluate0830UploadCompliance({ now, uploads })
  return {
    tableMissing: false,
    uploads,
    records,
    pendingWorkers,
    prevWorkdayIso,
    discrepancies: [...todayDiscrepancies, ...prevDiscrepancies],
    compliance0830,
  }
}
