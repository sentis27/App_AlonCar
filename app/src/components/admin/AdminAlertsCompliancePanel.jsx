import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Package, ShieldAlert } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import {
  loadAdminAlertsComplianceService, resolveAdminComplianceAlertService,
  approveWorkerPanolPermissionService, approveMaterialRubroHomologationService
} from '../../services/adminGovernanceService.js'
import { loadAdminPanolGovernanceDataService } from '../../services/panolComplianceService.js'
import { fetchDashboardZeroCostAlerts } from '../../lib/zeroCostAlertsService.js'
import { fetchComprasDepartmentAlertsService } from '../../services/comprasAlertsService.js'
import { fetchBillingExpansionAlertsService } from '../../lib/billingWorkflowService.js'
import { classifyAdminComplianceAlert } from '../../lib/billingExpansionRules.js'
import { classifyAdminStage4Alert, filterAdminComplianceAlerts } from '../../lib/adminComplianceCenterRules.js'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'
import { loadLiveAdminGovernanceKpisService } from '../../services/stage3AdminAlertsService.js'
import { fetchAdminStage4EconomicCloseService } from '../../services/adminStage4AlertsService.js'
import AdminAlertsKpiGrid from './AdminAlertsKpiGrid.jsx'
import AdminStage4EconomicCloseCard from './AdminStage4EconomicCloseCard.jsx'
import AdminComplianceFilterBar from './AdminComplianceFilterBar.jsx'
import AdminPanolDeletionsCard from './AdminPanolDeletionsCard.jsx'
import AdminPanolStockGasesAlertsCard from './AdminPanolStockGasesAlertsCard.jsx'
import ZeroCostDashboardAlertCard from '../ZeroCostDashboardAlertCard.jsx'
import ComprasDepartmentAlertsCard from '../ComprasDepartmentAlertsCard.jsx'
import MariaJoseBudgetAlertsCard from '../workOrders/MariaJoseBudgetAlertsCard.jsx'
import MariaJoseContractAlertsCard from '../personal/MariaJoseContractAlertsCard.jsx'
import BillingExpansionAlertsCard from '../workOrders/BillingExpansionAlertsCard.jsx'
import ForemanBillingExpansionModal from '../workOrders/ForemanBillingExpansionModal.jsx'
import CanonicalTercerosAlertsCard from '../canonical/CanonicalTercerosAlertsCard.jsx'

export default function AdminAlertsCompliancePanel({ onSummaryChange }) {
  const { profile, user } = useAuth()
  const [alertSummary, setAlertSummary] = useState({ redContractorsCount: 0, panolWithoutHoursCount: 0, auditedHoursCount: 0, pendingRubroCount: 0, complianceAlertsCount: 0 })
  const [pendingRubroMaterials, setPendingRubroMaterials] = useState([])
  const [complianceAlerts, setComplianceAlerts] = useState([])
  const [panolGovernance, setPanolGovernance] = useState({ pendingDeletions: [], criticalMaterials: [], gasAlerts: [], gasMovements: [], silencedCount: 0 })
  const [zeroCostAlerts, setZeroCostAlerts] = useState(null)
  const [comprasDeptAlerts, setComprasDeptAlerts] = useState(null)
  const [expansionAlerts, setExpansionAlerts] = useState({ requested: [], resolved: [] })
  const [stage4Summary, setStage4Summary] = useState(null)
  const [syncingStage4, setSyncingStage4] = useState(false)
  const [roleFilter, setRoleFilter] = useState('TODOS')
  const [alertSearch, setAlertSearch] = useState('')
  const [activeExpansionWo, setActiveExpansionWo] = useState(null)
  const [panelError, setPanelError] = useState('')

  useEffect(() => {
    loadAlertData()
  }, [])

  async function loadAlertData() {
    try {
      setPanelError('')
      const [{ pendingMaterials: pendingMats, complianceAlerts: compAlerts }, panolData, zeroData, comprasData, expData, liveKpis, s4Data] = await Promise.all([
        loadAdminAlertsComplianceService(),
        loadAdminPanolGovernanceDataService(),
        fetchDashboardZeroCostAlerts(),
        fetchComprasDepartmentAlertsService(),
        fetchBillingExpansionAlertsService(),
        loadLiveAdminGovernanceKpisService().catch(() => ({ redContractorsCount: 0, panolWithoutHoursCount: 0, auditedHoursCount: 0 })),
        fetchAdminStage4EconomicCloseService().catch(() => null),
      ])

      setPendingRubroMaterials(pendingMats)
      setComplianceAlerts(compAlerts)
      setPanolGovernance(panolData)
      setZeroCostAlerts(zeroData)
      setComprasDeptAlerts(comprasData)
      setExpansionAlerts(expData || { requested: [], resolved: [] })
      setStage4Summary(s4Data)

      const tableAlertsCount = compAlerts.filter((a) => !classifyAdminComplianceAlert(a).isContractAlert).length
      const summary = {
        redContractorsCount: liveKpis.redContractorsCount,
        panolWithoutHoursCount: liveKpis.panolWithoutHoursCount,
        auditedHoursCount: liveKpis.auditedHoursCount,
        pendingRubroCount: pendingMats.length,
        complianceAlertsCount: tableAlertsCount
      }

      setAlertSummary(summary)
      onSummaryChange?.({ summary, alertsCount: tableAlertsCount, pendingRubroCount: pendingMats.length })
    } catch (err) {
      console.error('Error cargando alertas operativas:', err)
      setPanelError(err?.message || 'Error cargando tablero de alertas en /admin.')
    }
  }

  async function handleSyncTercerosDigest() {
    try {
      setSyncingStage4(true)
      const actor = profile?.full_name || user?.email || 'Jorge Sentis'
      await fetchAdminStage4EconomicCloseService({ syncTercerosDigest: true, actor })
      await loadAlertData()
    } catch (err) {
      setPanelError(err?.message || 'Error sincronizando alertas de Terceros.')
    } finally {
      setSyncingStage4(false)
    }
  }

  async function handleResolveComplianceAlert(alertItem, resolutionNotes = 'Resuelto por Administrador') {
    try {
      const userIdentifier = profile?.full_name || user?.email || 'Jorge Sentis'
      await resolveAdminComplianceAlertService(alertItem.id, {
        status: 'COMPLETADO',
        completed_at: new Date().toISOString(),
        completed_by: userIdentifier,
        notes: alertItem.notes ? `${alertItem.notes} - [${resolutionNotes}]` : resolutionNotes
      })

      setComplianceAlerts((prev) => {
        const next = prev.filter((a) => a.id !== alertItem.id)
        setAlertSummary((prevSum) => {
          const tableLen = next.filter((a) => !classifyAdminComplianceAlert(a).isContractAlert).length
          const updatedSum = {
            ...prevSum,
            complianceAlertsCount: tableLen,
          }
          onSummaryChange?.({ summary: updatedSum, alertsCount: tableLen, pendingRubroCount: pendingRubroMaterials.length })
          return updatedSum
        })
        return next
      })
    } catch (err) {
      alert('Error al resolver la alerta: ' + err.message)
    }
  }

  async function handleApproveWorkerPermission(alertItem) {
    try {
      if (alertItem.entity_id) {
        await approveWorkerPanolPermissionService(alertItem.entity_id)
      }
      await handleResolveComplianceAlert(alertItem, 'Permiso de retiro en Pañol habilitado')
    } catch (err) {
      alert('Error habilitando permiso de operario: ' + err.message)
    }
  }

  async function handleApproveMaterialRubro(materialId, finalRubro) {
    if (!finalRubro || !finalRubro.trim()) return alert('Debe indicar el rubro definitivo.')
    try {
      await approveMaterialRubroHomologationService(materialId, finalRubro)

      setPendingRubroMaterials((prev) => {
        const next = prev.filter((m) => m.id !== materialId)
        setAlertSummary((prevSum) => {
          const updatedSum = { ...prevSum, pendingRubroCount: next.length }
          onSummaryChange?.({ summary: updatedSum, alertsCount: complianceAlerts.length, pendingRubroCount: next.length })
          return updatedSum
        })
        return next
      })
    } catch (err) {
      alert('Error homologando rubro: ' + err.message)
    }
  }

      const contractAlerts = complianceAlerts.filter((a) => classifyAdminComplianceAlert(a).isContractAlert)
      const tableAlerts = complianceAlerts.filter((a) => !classifyAdminComplianceAlert(a).isContractAlert)
      const visibleTableAlerts = filterAdminComplianceAlerts(tableAlerts, { roleFilter, searchTerm: alertSearch })

      return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {panelError && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-950/90 border border-rose-500/60 text-rose-200 text-xs font-bold">{panelError}</div>
      )}

      <AdminAlertsKpiGrid alertSummary={alertSummary} pendingRubroCount={pendingRubroMaterials.length} />
      <AdminStage4EconomicCloseCard data={stage4Summary} syncing={syncingStage4} onSyncDigest={handleSyncTercerosDigest} />
      <CanonicalTercerosAlertsCard scope="admin" capabilities={{ isMasterAdmin: true, rolePerspective: 'admin' }} profile={profile} user={user} onUpdated={() => loadAlertData()} />
      <ZeroCostDashboardAlertCard alerts={zeroCostAlerts} compact />
      <ComprasDepartmentAlertsCard alerts={comprasDeptAlerts} compact />
      <BillingExpansionAlertsCard requested={expansionAlerts.requested} resolved={expansionAlerts.resolved} userName={profile?.full_name || user?.email || 'Jorge Sentis'} moduleRoute="/admin?tab=alertas" onUpdated={() => loadAlertData()} />
      <AdminPanolDeletionsCard pendingDeletions={panolGovernance.pendingDeletions} gasMovements={panolGovernance.gasMovements} user={profile || user} onChanged={loadAlertData} />
      <AdminPanolStockGasesAlertsCard criticalMaterials={panolGovernance.criticalMaterials} gasAlerts={panolGovernance.gasAlerts} silencedCount={panolGovernance.silencedCount} user={profile || user} onChanged={loadAlertData} />
      <MariaJoseBudgetAlertsCard alerts={complianceAlerts.filter((a) => a.entity_type === 'work_items')} user={user} userName={profile?.full_name || user?.email || 'María José'} onResolved={() => loadAlertData()} />
      <MariaJoseContractAlertsCard alerts={contractAlerts} user={user} userName={profile?.full_name || user?.email || 'María José'} onResolved={() => loadAlertData()} />

      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-amber-400" />Bandeja Integral de Cumplimiento & Alertas por Puesto (Etapas 1–4)</h3>
            <p className="text-xs text-slate-400">Solicitudes operativas en tiempo real de Barcos, Pañol, Horas, Control de Gastos, Terceros y Tesorería.</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-950 border border-amber-800 text-amber-300 text-xs font-bold">{visibleTableAlerts.length} / {tableAlerts.length} pendiente(s)</span>
        </div>
        <AdminComplianceFilterBar alerts={tableAlerts} roleFilter={roleFilter} onRoleFilterChange={setRoleFilter} searchTerm={alertSearch} onSearchChange={setAlertSearch} />
        {visibleTableAlerts.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">✓ No hay solicitudes operativas pendientes para el filtro seleccionado.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="alon-grid-thead">
                  <th className="py-2.5 px-3">Fecha</th>
                  <th className="py-2.5 px-3">Tipo / Puesto</th>
                  <th className="py-2.5 px-3">Buque / Obra</th>
                  <th className="py-2.5 px-3">Detalle / Motivo</th>
                  <th className="py-2.5 px-3">Origen / Notas</th>
                  <th className="py-2.5 px-3 text-center">Acción Administrador</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {visibleTableAlerts.map((alert) => {
                  const meta = classifyAdminStage4Alert(alert)
                  const openExpansionModal = () => {
                    const matched = expansionAlerts.requested.find((w) => w.id === alert.entity_id)
                    setActiveExpansionWo(matched || { id: alert.entity_id, ot_number: 'OT', title: alert.alert_message || 'Solicitud de Ampliación', ships: alert.ships || null, foreman_review_note: alert.notes || '' })
                  }
                  return (
                    <tr key={alert.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px] whitespace-nowrap">{alert.created_at ? formatDateAr(alert.created_at) : '—'}</td>
                      <td className="py-2.5 px-3 space-y-1">
                        <div><span className={`px-2 py-0.5 rounded border font-bold text-[10px] ${meta.badgeClass}`}>{meta.badgeLabel}</span></div>
                        <div className="text-[10px] text-slate-300 font-semibold">{meta.roleLabel}</div>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-white">{alert.ships?.name || 'Astillero General'}</td>
                      <td className="py-2.5 px-3 text-slate-200">{alert.alert_message}</td>
                      <td className="py-2.5 px-3 text-slate-400 text-[11px] font-mono">{alert.notes || '—'}</td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link to={meta.route} className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-bold inline-flex items-center gap-0.5"><span>Ir</span><ArrowUpRight className="w-3 h-3" /></Link>
                          {meta.isWorkerReq ? (
                            <button type="button" onClick={() => handleApproveWorkerPermission(alert)} className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs cursor-pointer">✓ Habilitar (P)</button>
                          ) : meta.isExpansion ? (
                            <button type="button" onClick={openExpansionModal} className="px-2.5 py-1.5 bg-orange-500 hover:bg-orange-400 text-slate-950 font-black rounded-lg text-xs cursor-pointer">📣 Responder</button>
                          ) : (
                            <button type="button" onClick={() => handleResolveComplianceAlert(alert, meta.isOtOpening ? 'OT Creada / Asignada' : 'Auditado por Administrador')} className="px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-lg text-xs cursor-pointer">✓ Resolver</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2"><Package className="w-4 h-4 text-purple-400" />Solicitudes de Apertura / Ajuste de Rubro en Catálogo de Materiales</h3>
            <p className="text-xs text-slate-400">Cuando Compras da de alta un material cuyo rubro no existe, queda registrado aquí para que el Administrador valide o ajuste el nombre del rubro definitivo.</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-purple-950 border border-purple-800 text-purple-300 text-xs font-bold shrink-0">{pendingRubroMaterials.length} pendiente(s)</span>
        </div>
        {pendingRubroMaterials.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">No hay solicitudes pendientes de apertura de rubro en el catálogo maestro de materiales.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="alon-grid-thead">
                  <th className="py-2.5 px-3">Material Creado</th>
                  <th className="py-2.5 px-3">Categoría</th>
                  <th className="py-2.5 px-3">Unidad / % Seg.</th>
                  <th className="py-2.5 px-3">Rubro Propuesto (Editable)</th>
                  <th className="py-2.5 px-3 text-center">Acción Administrador</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {pendingRubroMaterials.map((mat) => (
                  <tr key={mat.id} className="hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-bold text-white">{mat.name}</td>
                    <td className="py-2.5 px-3"><span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-semibold text-[10px]">{mat.category}</span></td>
                    <td className="py-2.5 px-3 text-slate-300 font-mono">{mat.unit_measure} • {Math.round(((Number(mat.security_factor) || 1.06) - 1) * 100)}%</td>
                    <td className="py-2.5 px-3"><input type="text" defaultValue={mat.suggested_rubro || ''} id={`rubro-input-${mat.id}`} className="bg-slate-950 border border-purple-500/50 rounded-lg px-2.5 py-1 text-xs text-purple-200 font-bold uppercase focus:outline-none focus:border-purple-400" /></td>
                    <td className="py-2.5 px-3 text-center">
                      <button type="button" onClick={() => { const el = document.getElementById(`rubro-input-${mat.id}`); handleApproveMaterialRubro(mat.id, el ? el.value : mat.suggested_rubro) }} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs cursor-pointer transition-colors">✓ Aprobar y Asignar Rubro</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <ForemanBillingExpansionModal isOpen={Boolean(activeExpansionWo)} onClose={() => setActiveExpansionWo(null)} requestedOrders={activeExpansionWo ? [activeExpansionWo] : []} userName={profile?.full_name || user?.email || 'Jorge Sentis'} moduleRoute="/admin?tab=alertas" onRefresh={() => loadAlertData()} onResolved={() => { setActiveExpansionWo(null); loadAlertData() }} />
    </div>
  )
}
