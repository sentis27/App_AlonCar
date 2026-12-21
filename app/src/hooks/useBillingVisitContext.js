import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  listShipRemitoDocumentsService,
  listShipVisitsForBillingService,
} from '../services/billingVisitCloseService.js'
import {
  filterWorkOrdersForVisitBilling,
  resolvePrimaryVisitForShip,
  resolveVisitBudgetNumber,
} from '../lib/billingVisitCloseRules.js'

/**
 * Sincroniza el contexto de Visita/Estadía activo en el Remito Comercial:
 * - Lee ?shipId= y ?visitId= de Bitácora o Dashboard.
 * - Aísla las OTs activas de esa visita (excluyendo visitas cerradas y OTs Facturadas).
 */
export function useBillingVisitContext({
  activeShip = null,
  allShips = [],
  workOrders = [],
  workItems = [],
} = {}) {
  const [searchParams] = useSearchParams()
  const urlShipId = searchParams.get('shipId') || ''
  const urlVisitId = searchParams.get('visitId') || ''

  const [selectedVisitByShip, setSelectedVisitByShip] = useState({})
  const [visitNonce, setVisitNonce] = useState(0)
  const [ctxState, setCtxState] = useState({ shipId: '', visits: [], documents: [] })

  const activeShipId = activeShip?.id || ''

  useEffect(() => {
    if (!activeShipId) return undefined
    let mounted = true
    Promise.all([
      listShipVisitsForBillingService(activeShipId),
      listShipRemitoDocumentsService(activeShipId),
    ])
      .then(([visits, documents]) => {
        if (mounted) setCtxState({ shipId: activeShipId, visits: visits || [], documents: documents || [] })
      })
      .catch(() => {
        if (mounted) setCtxState({ shipId: activeShipId, visits: [], documents: [] })
      })
    return () => { mounted = false }
  }, [activeShipId, visitNonce])

  const visits = useMemo(() => (ctxState.shipId === activeShipId ? ctxState.visits : []), [ctxState, activeShipId])
  const remitoDocuments = useMemo(() => (ctxState.shipId === activeShipId ? ctxState.documents : []), [ctxState, activeShipId])

  const activeVisit = useMemo(() => {
    if (!activeShipId || visits.length === 0) return null
    const chosenId = selectedVisitByShip[activeShipId]
    if (chosenId) {
      const chosen = visits.find((v) => v.id === chosenId)
      if (chosen) return chosen
    }
    if (urlShipId === activeShipId && urlVisitId) {
      const fromUrl = visits.find((v) => v.id === urlVisitId)
      if (fromUrl) return fromUrl
    }
    return resolvePrimaryVisitForShip(visits)
  }, [activeShipId, visits, urlShipId, urlVisitId, selectedVisitByShip])

  const handleSelectVisit = useCallback((visitId) => {
    if (!activeShipId || !visitId) return
    setSelectedVisitByShip((prev) => ({ ...prev, [activeShipId]: visitId }))
  }, [activeShipId])

  const refreshVisits = useCallback(() => {
    setVisitNonce((n) => n + 1)
  }, [])

  const visitScopedShipWos = useMemo(() => {
    if (!activeShipId) return []
    const shipWos = (workOrders || []).filter((w) => w.ship_id === activeShipId && !w.merged_into_wo_id)
    return filterWorkOrdersForVisitBilling({ shipWos, activeVisit, shipVisits: visits, workItems })
  }, [activeShipId, workOrders, activeVisit, visits, workItems])

  const effectiveBudgetNumber = useMemo(
    () => resolveVisitBudgetNumber(activeVisit, activeShip),
    [activeVisit, activeShip]
  )

  const urlShipObj = useMemo(
    () => (urlShipId ? (allShips || []).find((s) => s.id === urlShipId) || null : null),
    [urlShipId, allShips]
  )

  return {
    urlShipId,
    urlVisitId,
    urlShipObj,
    visits,
    remitoDocuments,
    activeVisit,
    effectiveBudgetNumber,
    visitScopedShipWos,
    handleSelectVisit,
    refreshVisits,
  }
}
