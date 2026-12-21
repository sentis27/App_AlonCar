import React from 'react'
import { Ship, Anchor, Plus, BellRing, AlertCircle, BookOpen, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useModuleTab } from '../hooks/useModuleTab'
import { useShipsPageState } from '../hooks/useShipsPageState'
import { resolveUserRolePerspective } from '../lib/navigationCatalog'
import { PREDEFINED_VESSEL_TYPES } from '../lib/shipsConstants'
import { getTodayArIso } from '../lib/dateTimeCanonical'
import CanonicalActiveSubmoduleBadge from '../components/canonical/CanonicalActiveSubmoduleBadge'
import ShipsBarcosPanel from '../components/ships/ShipsBarcosPanel'
import ShipsEstadiasPanel from '../components/ships/ShipsEstadiasPanel'
import ShipsArmadoresPanel from '../components/ships/ShipsArmadoresPanel'
import ShipsLocationConsole from '../components/ships/ShipsLocationConsole'
import ShipMovementFormModal from '../components/ships/ShipMovementFormModal'
import ShipVisitBitacoraModal from '../components/ships/ShipVisitBitacoraModal'
import ShipsModalsContainer from '../components/ships/ShipsModals'

export default function Ships() {
  const { user, profile, capabilities } = useAuth()
  const { activeTab, setActiveTab, activeSubmodule } = useModuleTab('barcos')
  const activeRolePerspective = capabilities?.rolePerspective || resolveUserRolePerspective(profile)

  const state = useShipsPageState({ user, profile, activeRolePerspective, setActiveTab })
  const actorLabel = user?.email || profile?.full_name || activeRolePerspective || 'Operador'

  const {
    ships, setShips, owners, setOwners, stays, setStays, visits, workers, workOrders, workItems,
    getShipOtMetrics, kpiMetrics, statusMessage, setStatusMessage,
    locationFilter, setLocationFilter, requestFilter, setRequestFilter, roleQuickFilter, setRoleQuickFilter,
    selectedShip360, setSelectedShip360, subTab360, setSubTab360,
    modalShip, setModalShip, modalStay, setModalStay, modalOwner, setModalOwner,
    modalDeleteOwner, setModalDeleteOwner, modalAssignOrphan, setModalAssignOrphan, modalRequestInfo, setModalRequestInfo,
    movementModal, setMovementModal, bitacoraShipId, bitacoraVisitId,
    handleOpenShip360, handleOpenMovementModal, handleOpenBitacora, handleCloseBitacora,
    handleKpiClick, handleToggleShipActive, handleMarkRequestComplete, handleDismissOrphanAlert, loadInitialData,
  } = state

  const handleOpenNewShip = () => setModalShip({ isOpen: true, ship: { name: '', owner_id: '', current_location: 'VARADERO', vessel_type: 'Pesquero', eslora_mts: '', manga_mts: '', puntal_mts: '', superficie_casco_m2: '', notes: '', technical_specs: {} }, isCustomVesselType: false, customVesselTypeVal: '' })
  const handleOpenEditShip = (ship) => setModalShip({ isOpen: true, ship: { ...ship }, isCustomVesselType: !PREDEFINED_VESSEL_TYPES.includes(ship.vessel_type || 'Pesquero'), customVesselTypeVal: ship.vessel_type || '' })
  const handleOpenNewStay = (shipId = '') => setModalStay({ isOpen: true, stay: { ship_id: shipId || (ships[0]?.id || ''), location: 'VARADERO', start_date: getTodayArIso(), end_date: '', notes: '' }, defaultShipId: shipId })
  const handleOpenEditStay = (stay) => setModalStay({ isOpen: true, stay: { ...stay }, defaultShipId: stay.ship_id })
  const handleOpenNewOwner = () => setModalOwner({ isOpen: true, owner: { name: '', armador_name: '', armador_phone: '', email_principal: '', email_secundario: '', cuit: '', notes: '' } })
  const handleOpenEditOwner = (owner) => setModalOwner({ isOpen: true, owner: { ...owner } })
  const handleOpenDeleteOwner = (owner) => setModalDeleteOwner({ isOpen: true, owner, linkedShips: ships.filter((s) => s.owner_id === owner.id) })

  return (
    <div className="space-y-4">
      <div className="alon-zone-context p-4 rounded-2xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl md:text-2xl font-black text-white tracking-tight flex items-center gap-2">
              <Ship className="w-6 h-6 text-primary" />
              <span>Flota Naval &amp; Estadías</span>
            </h1>
            <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-cyan-950/80 text-cyan-300 border border-cyan-800">
              v3.5 CANÓNICA
            </span>
            <CanonicalActiveSubmoduleBadge
              label={activeSubmodule?.label || '1. Buques'}
              suffix={`(${activeTab === 'movimientos' ? stays.length : activeTab === 'armadores' ? owners.length : ships.length})`}
              theme={activeSubmodule?.theme || 'cyan'}
            />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Relevamiento técnico 360°, bitácoras acumulables por visita y control de muelle y varadero de AlonCar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleOpenBitacora()}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-200 font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <BookOpen className="w-4 h-4 text-cyan-400" />
            <span>Bitácoras</span>
          </button>
          <button
            type="button"
            onClick={activeTab === 'buques' ? handleOpenNewShip : activeTab === 'movimientos' ? () => handleOpenMovementModal() : handleOpenNewOwner}
            className="px-4 py-2 bg-gradient-to-r from-primary to-blue-500 hover:brightness-110 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-lg transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>{activeTab === 'buques' ? 'Nuevo Buque' : activeTab === 'movimientos' ? 'Nuevo Movimiento / Ingreso' : 'Nuevo Armador'}</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${statusMessage.type === 'success' ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300' : statusMessage.type === 'info' ? 'bg-cyan-950/80 border-cyan-500/50 text-cyan-300' : 'bg-rose-950/80 border-rose-500/50 text-rose-300'}`}>
          <span>{statusMessage.text}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="alon-zone-kpis p-4 space-y-3">
        <span className="text-xs font-black uppercase tracking-wider text-amber-400">📊 RADAR DE KPIS Y ALERTAS OPERATIVAS (CLIC PARA FILTRAR)</span>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { id: 'todos', label: 'Total Buques', val: kpiMetrics.totalShips, icon: <Ship className="w-3.5 h-3.5 text-primary" />, cls: 'text-slate-400', valCls: 'text-white', active: locationFilter === 'todos' && requestFilter === 'todos' && roleQuickFilter === 'todos' },
            { id: 'VARADERO', label: 'Varadero', val: kpiMetrics.varaderoCount, icon: <Anchor className="w-3.5 h-3.5 text-amber-400" />, cls: 'text-amber-400', valCls: 'text-amber-300', active: locationFilter === 'VARADERO' },
            { id: 'MUELLE', label: 'Muelle', val: kpiMetrics.muelleCount, icon: <Anchor className="w-3.5 h-3.5 text-cyan-400" />, cls: 'text-cyan-400', valCls: 'text-cyan-300', active: locationFilter === 'MUELLE' },
            { id: 'PUERTO', label: 'Puerto', val: kpiMetrics.puertoCount, icon: <Anchor className="w-3.5 h-3.5 text-slate-400" />, cls: 'text-slate-300', valCls: 'text-slate-200', active: locationFilter === 'PUERTO' },
            { id: 'pendientes', label: 'Solicitudes', val: kpiMetrics.pendingRequestsCount, icon: <BellRing className="w-3.5 h-3.5 text-amber-400" />, cls: 'text-amber-400', valCls: 'text-amber-300', active: requestFilter === 'pendientes' },
            { id: 'sin_ot', label: 'Costos s/OT', val: kpiMetrics.shipsWithOrphanCostsCount, icon: <AlertCircle className="w-3.5 h-3.5 text-rose-400" />, cls: 'text-rose-400', valCls: 'text-rose-300', active: roleQuickFilter === 'sin_ot' },
          ].map((k) => (
            <button key={k.id} type="button" onClick={() => handleKpiClick(k.id)} className={`p-3 rounded-xl bg-slate-900/80 border text-left flex flex-col justify-between cursor-pointer transition-all hover:border-cyan-500/50 ${k.active ? 'border-cyan-400 ring-1 ring-cyan-400/50' : 'border-slate-800'}`}>
              <span className={`text-[11px] font-bold flex items-center gap-1.5 ${k.cls}`}>{k.icon} {k.label}</span>
              <span className={`text-2xl font-black font-mono mt-2 ${k.valCls}`}>{k.val}</span>
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'buques' && (
        <ShipsBarcosPanel ships={ships} setShips={setShips} owners={owners} stays={stays} getShipOtMetrics={getShipOtMetrics} user={user} activeRolePerspective={activeRolePerspective} locationFilter={locationFilter} setLocationFilter={setLocationFilter} requestFilter={requestFilter} setRequestFilter={setRequestFilter} roleQuickFilter={roleQuickFilter} setRoleQuickFilter={setRoleQuickFilter} onOpenNewShip={handleOpenNewShip} onOpenEditShip={handleOpenEditShip} onOpenShip360={handleOpenShip360} onOpenRequestInfo={(s) => setModalRequestInfo({ isOpen: true, ship: s, requestType: 'pendiente_jefe_obra', notes: '' })} onOpenNewStay={handleOpenNewStay} onDismissOrphanAlert={handleDismissOrphanAlert} onAssignOrphan={(s) => setModalAssignOrphan({ isOpen: true, ship: s, selectedOwnerId: '' })} onToggleShipActive={handleToggleShipActive} onMarkRequestComplete={handleMarkRequestComplete} setStatusMessage={setStatusMessage} loadInitialData={loadInitialData} onOpenMovementModal={handleOpenMovementModal} />
      )}
      {activeTab === 'movimientos' && (
        <div className="space-y-4">
          <ShipsLocationConsole ships={ships} visits={visits} stays={stays} owners={owners} user={user} activeRolePerspective={activeRolePerspective} onOpenMovementModal={handleOpenMovementModal} onOpenBitacora={handleOpenBitacora} setStatusMessage={setStatusMessage} onRefresh={loadInitialData} />
          <ShipsEstadiasPanel stays={stays} setStays={setStays} ships={ships} setShips={setShips} user={user} activeRolePerspective={activeRolePerspective} onOpenNewStay={handleOpenNewStay} onOpenEditStay={handleOpenEditStay} setStatusMessage={setStatusMessage} loadInitialData={loadInitialData} />
        </div>
      )}
      {activeTab === 'armadores' && (
        <ShipsArmadoresPanel owners={owners} setOwners={setOwners} ships={ships} setShips={setShips} user={user} activeRolePerspective={activeRolePerspective} onOpenNewOwner={handleOpenNewOwner} onOpenEditOwner={handleOpenEditOwner} onOpenDeleteOwner={handleOpenDeleteOwner} setStatusMessage={setStatusMessage} loadInitialData={loadInitialData} />
      )}

      <ShipsModalsContainer selectedShip360={selectedShip360} setSelectedShip360={setSelectedShip360} subTab360={subTab360} setSubTab360={setSubTab360} modalShip={modalShip} setModalShip={setModalShip} modalStay={modalStay} setModalStay={setModalStay} modalOwner={modalOwner} setModalOwner={setModalOwner} modalDeleteOwner={modalDeleteOwner} setModalDeleteOwner={setModalDeleteOwner} modalAssignOrphan={modalAssignOrphan} setModalAssignOrphan={setModalAssignOrphan} modalRequestInfo={modalRequestInfo} setModalRequestInfo={setModalRequestInfo} ships={ships} setShips={setShips} owners={owners} setOwners={setOwners} stays={stays} setStays={setStays} workOrders={workOrders} workItems={workItems} getShipOtMetrics={getShipOtMetrics} user={user} activeRolePerspective={activeRolePerspective} setStatusMessage={setStatusMessage} loadInitialData={loadInitialData} handleOpenEditShip={handleOpenEditShip} handleOpenNewStay={handleOpenNewStay} handleDismissOrphanAlert={handleDismissOrphanAlert} onOpenMovementModal={handleOpenMovementModal} />

      {movementModal.isOpen && (
        <ShipMovementFormModal
          key={movementModal.openKey}
          isOpen={movementModal.isOpen}
          defaultShipId={movementModal.defaultShipId}
          ships={ships}
          visits={visits}
          stays={stays}
          owners={owners}
          workers={workers}
          actor={actorLabel}
          onClose={() => setMovementModal({ isOpen: false, defaultShipId: '', openKey: 0 })}
          onSaved={loadInitialData}
          setStatusMessage={setStatusMessage}
        />
      )}

      {Boolean(bitacoraShipId) && (
        <ShipVisitBitacoraModal
          key={`${bitacoraShipId}:${bitacoraVisitId}`}
          isOpen={Boolean(bitacoraShipId)}
          shipId={bitacoraShipId}
          initialVisitId={bitacoraVisitId}
          ships={ships}
          visits={visits}
          stays={stays}
          owners={owners}
          workers={workers}
          workOrders={workOrders}
          actor={actorLabel}
          onClose={handleCloseBitacora}
          onRefresh={loadInitialData}
          setStatusMessage={setStatusMessage}
        />
      )}
    </div>
  )
}
