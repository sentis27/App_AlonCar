/**
 * useShipsPageState.js
 * Estado centralizado, suscripción Realtime y acciones operativas de /barcos
 * manteniendo Ships.jsx <= 200L y 100% libre de acceso directo a repositories/.
 */
import { useState, useEffect, useMemo, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { resolveInitialModuleFilters } from './useModuleFilterMemory'
import { useSupabaseRealtimeRefresh } from './useSupabaseRealtimeRefresh'
import { cleanLocation, computeShipOtMetrics, cleanShipName } from '../lib/shipsConstants'
import {
  fetchShipsModuleData,
  toggleShipActiveService,
  markShipRequestCompleteService,
  dismissShipOrphanAlertService,
} from '../lib/shipsService'
import { fetchShipVisitsWorkspaceService } from '../services/shipVisitsService'

const SHIPS_REALTIME_TABLES = [
  'ships', 'owners', 'ship_stays', 'ship_visits', 'ship_documents',
  'contacts', 'work_orders', 'work_items', 'labor_logs', 'third_party_services', 'purchase_orders',
]

export function useShipsPageState({ user, profile, activeRolePerspective = 'admin', setActiveTab }) {
  const initialShared = useMemo(
    () => resolveInitialModuleFilters(user, profile, 'ships_buques'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  const [ships, setShips] = useState([])
  const [owners, setOwners] = useState([])
  const [stays, setStays] = useState([])
  const [visits, setVisits] = useState([])
  const [workers, setWorkers] = useState([])
  const [payments, setPayments] = useState([])
  const [workOrders, setWorkOrders] = useState([])
  const [workItems, setWorkItems] = useState([])
  const [orphanLabor, setOrphanLabor] = useState([])
  const [orphanTerceros, setOrphanTerceros] = useState([])
  const [orphanCompras, setOrphanCompras] = useState([])
  const [statusMessage, setStatusMessage] = useState(null)

  const [locationFilter, setLocationFilter] = useState(initialShared.locationFilter)
  const [requestFilter, setRequestFilter] = useState(initialShared.requestFilter)
  const [roleQuickFilter, setRoleQuickFilter] = useState(initialShared.roleQuickFilter)

  const [selectedShip360, setSelectedShip360] = useState(null)
  const [subTab360, setSubTab360] = useState('tecnica')
  const [modalShip, setModalShip] = useState({ isOpen: false, ship: null, isCustomVesselType: false, customVesselTypeVal: '' })
  const [modalStay, setModalStay] = useState({ isOpen: false, stay: null, defaultShipId: '' })
  const [modalOwner, setModalOwner] = useState({ isOpen: false, owner: null })
  const [modalDeleteOwner, setModalDeleteOwner] = useState({ isOpen: false, owner: null, linkedShips: [] })
  const [modalAssignOrphan, setModalAssignOrphan] = useState({ isOpen: false, ship: null, selectedOwnerId: '' })
  const [modalRequestInfo, setModalRequestInfo] = useState({ isOpen: false, ship: null, requestType: 'pendiente_jefe_obra', notes: '' })
  const [movementModal, setMovementModal] = useState({ isOpen: false, defaultShipId: '', openKey: 0 })
  const [bitacoraShipId, setBitacoraShipId] = useState('')
  const [bitacoraVisitId, setBitacoraVisitId] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()

  const loadInitialData = useCallback(async () => {
    try {
      const [legacyData, visitsWs] = await Promise.all([
        fetchShipsModuleData(),
        fetchShipVisitsWorkspaceService(),
      ])
      setOrphanLabor(legacyData.orphanLabor)
      setOrphanTerceros(legacyData.orphanTerceros)
      setOrphanCompras(legacyData.orphanCompras)
      setShips(legacyData.ships)
      setOwners(legacyData.owners)
      setStays(legacyData.stays)
      setWorkOrders(legacyData.workOrders)
      setWorkItems(legacyData.workItems)
      setVisits(visitsWs.visits)
      setWorkers(visitsWs.workers)
      setPayments(visitsWs.payments)
    } catch (err) {
      console.error('Error cargando módulo barcos:', err)
      setStatusMessage({ type: 'error', text: 'Error al conectar con Supabase: ' + err.message })
    }
  }, [])

  useSupabaseRealtimeRefresh({
    channelName: 'ships_live',
    tables: SHIPS_REALTIME_TABLES,
    onSync: loadInitialData,
    pauseWhen: Boolean(
      modalShip.isOpen || modalStay.isOpen || modalOwner.isOpen || modalDeleteOwner.isOpen ||
      modalAssignOrphan.isOpen || modalRequestInfo.isOpen || movementModal.isOpen || Boolean(bitacoraShipId)
    ),
  })

  useEffect(() => {
    void loadInitialData()
  }, [loadInitialData])

  useEffect(() => {
    if (searchParams.get('openBitacora') !== '1' || ships.length === 0) return
    const targetShipId = searchParams.get('shipId') || (visits.find((v) => v.status === 'EN_ASTILLERO')?.ship_id || ships[0]?.id || '')
    const targetVisitId = searchParams.get('visitId') || ''
    if (targetShipId) {
      setBitacoraShipId(targetShipId)
      setBitacoraVisitId(targetVisitId)
    }
    const next = new URLSearchParams(searchParams)
    next.delete('openBitacora')
    next.delete('shipId')
    next.delete('visitId')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, ships, visits])

  const getShipOtMetrics = useMemo(
    () => computeShipOtMetrics(ships, workOrders, workItems, orphanLabor, orphanTerceros, orphanCompras),
    [ships, workOrders, workItems, orphanLabor, orphanTerceros, orphanCompras]
  )

  const kpiMetrics = useMemo(() => ({
    totalShips: ships.length,
    varaderoCount: ships.filter((s) => cleanLocation(s.current_location) === 'VARADERO' && s.is_active !== false).length,
    muelleCount: ships.filter((s) => cleanLocation(s.current_location) === 'MUELLE' && s.is_active !== false).length,
    puertoCount: ships.filter((s) => cleanLocation(s.current_location).includes('PUERTO') && s.is_active !== false).length,
    pendingRequestsCount: ships.filter((s) => s.info_request_status && s.info_request_status !== 'completo').length,
    shipsWithOrphanCostsCount: ships.filter((s) => (getShipOtMetrics[s.id]?.orphanTotal || 0) > 0).length,
  }), [ships, getShipOtMetrics])

  const handleOpenShip360 = (ship) => {
    setSelectedShip360(ship)
    setSubTab360(activeRolePerspective === 'maria_jose' ? 'armador' : 'tecnica')
  }
  const handleOpenMovementModal = (shipId = '') => setMovementModal({ isOpen: true, defaultShipId: shipId || '', openKey: Date.now() })
  const handleOpenBitacora = (shipId = '', visitId = '') => {
    setBitacoraVisitId(visitId || '')
    setBitacoraShipId(shipId || (visits.find((v) => v.status === 'EN_ASTILLERO')?.ship_id || ships[0]?.id || ''))
  }
  const handleCloseBitacora = () => {
    setBitacoraShipId('')
    setBitacoraVisitId('')
  }

  const handleKpiClick = (type) => {
    setActiveTab?.('buques')
    if (type === 'todos') {
      setLocationFilter('todos'); setRequestFilter('todos'); setRoleQuickFilter('todos')
    } else if (type === 'pendientes') {
      setLocationFilter('todos'); setRoleQuickFilter('todos')
      setRequestFilter((prev) => (prev === 'pendientes' ? 'todos' : 'pendientes'))
    } else if (type === 'sin_ot') {
      setLocationFilter('todos'); setRequestFilter('todos')
      setRoleQuickFilter((prev) => (prev === 'sin_ot' ? 'todos' : 'sin_ot'))
    } else {
      setRequestFilter('todos'); setRoleQuickFilter('todos')
      setLocationFilter((prev) => (prev === type ? 'todos' : type))
    }
  }

  const handleToggleShipActive = async (ship) => {
    const nextStatus = ship.is_active === false
    if (!window.confirm(`¿Confirmás ${nextStatus ? 'reactivar' : 'desactivar'} el buque "${cleanShipName(ship.name)}"?`)) return
    try {
      await toggleShipActiveService({ ship, user: user?.email })
      setStatusMessage({ type: 'info', text: `Buque "${cleanShipName(ship.name)}" ${nextStatus ? 'reactivado' : 'desactivado'}.` })
      await loadInitialData()
    } catch (err) { setStatusMessage({ type: 'error', text: err.message }) }
  }

  const handleMarkRequestComplete = async (ship) => {
    try {
      await markShipRequestCompleteService({ ship, user: user?.email })
      setStatusMessage({ type: 'success', text: 'Solicitud marcada como completada.' })
      await loadInitialData()
    } catch (err) { setStatusMessage({ type: 'error', text: err.message }) }
  }

  const handleDismissOrphanAlert = async (ship) => {
    if (!window.confirm(`¿Apagar la alerta de buque huérfano para "${cleanShipName(ship.name)}"?`)) return
    try {
      await dismissShipOrphanAlertService({ ship, user: user?.email })
      if (selectedShip360?.id === ship.id) setSelectedShip360((prev) => ({ ...prev, orphan_owner_alert: false }))
      setStatusMessage({ type: 'info', text: 'Alerta de buque huérfano apagada.' })
      await loadInitialData()
    } catch (err) { setStatusMessage({ type: 'error', text: err.message }) }
  }

  return {
    ships, setShips, owners, setOwners, stays, setStays, visits, workers, payments, workOrders, workItems,
    getShipOtMetrics, kpiMetrics, statusMessage, setStatusMessage,
    locationFilter, setLocationFilter, requestFilter, setRequestFilter, roleQuickFilter, setRoleQuickFilter,
    selectedShip360, setSelectedShip360, subTab360, setSubTab360,
    modalShip, setModalShip, modalStay, setModalStay, modalOwner, setModalOwner,
    modalDeleteOwner, setModalDeleteOwner, modalAssignOrphan, setModalAssignOrphan, modalRequestInfo, setModalRequestInfo,
    movementModal, setMovementModal, bitacoraShipId, setBitacoraShipId, bitacoraVisitId,
    handleOpenShip360, handleOpenMovementModal, handleOpenBitacora, handleCloseBitacora,
    handleKpiClick, handleToggleShipActive, handleMarkRequestComplete, handleDismissOrphanAlert, loadInitialData,
  }
}
