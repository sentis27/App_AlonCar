import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bell, CheckCircle2, Droplets, MessageSquare, RefreshCw, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useSupabaseRealtimeRefresh } from '../../hooks/useSupabaseRealtimeRefresh.js'
import {
  USER_BELL_REALTIME_TABLES,
  loadUserBellNotificationsService,
} from '../../services/userNotificationBellService.js'
import CanonicalTankTestResolutionCard from './CanonicalTankTestResolutionCard.jsx'
import LaborReviewChatCard from './LaborReviewChatCard.jsx'

/**
 * Pieza Canónica (SKL-019): Campanita de Notificaciones por Usuario en Zona 0.
 * Muestra lista desplegable filtrada por puesto y abre ventana emergente (`createPortal`).
 */
export default function CanonicalNotificationBell() {
  const { user, profile, orgRole, capabilities } = useAuth()
  const [data, setData] = useState({ laborReviews: [], tankTestItems: [], entries: [], totalCount: 0 })
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [activeModal, setActiveModal] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const containerRef = useRef(null)

  const actorName = orgRole?.holder_name || profile?.full_name || user?.email || 'Operador'
  const actorRole = capabilities?.rolePerspective || 'admin'

  const refresh = useCallback(async ({ silent = true } = {}) => {
    if (!user) return
    if (!silent) setRefreshing(true)
    try {
      const res = await loadUserBellNotificationsService({ profile, orgRole, capabilities })
      setData(res)
    } catch {
      // No bloquear Zona 0 ante fallos transitorios de red
    } finally {
      if (!silent) setRefreshing(false)
    }
  }, [user, profile, orgRole, capabilities])

  useEffect(() => {
    if (!user) return undefined
    let cancelled = false
    loadUserBellNotificationsService({ profile, orgRole, capabilities })
      .then((res) => { if (!cancelled) setData(res) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [user, profile, orgRole, capabilities])

  useSupabaseRealtimeRefresh({
    channelName: 'zona0_user_bell',
    tables: USER_BELL_REALTIME_TABLES,
    onSync: () => void refresh({ silent: true }),
    enabled: Boolean(user),
    pauseWhen: Boolean(activeModal),
  })

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onManualRefresh = () => void refresh({ silent: true })
    window.addEventListener('aloncar:notifications-refresh', onManualRefresh)
    return () => window.removeEventListener('aloncar:notifications-refresh', onManualRefresh)
  }, [refresh])

  useEffect(() => {
    if (!dropdownOpen && !activeModal) return undefined
    const onDocClick = (e) => {
      if (dropdownOpen && containerRef.current && !containerRef.current.contains(e.target)) {
        setDropdownOpen(false)
      }
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false)
        setActiveModal(null)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [dropdownOpen, activeModal])

  const selectedTankItems = useMemo(() => {
    if (activeModal?.kind !== 'TANK_TEST') return []
    return (data.tankTestItems || []).filter((x) => x.workOrder?.id === activeModal.workOrderId)
  }, [activeModal, data.tankTestItems])

  if (!user) return null

  const totalCount = data.totalCount || 0

  const handleEntryClick = (entry) => {
    setDropdownOpen(false)
    if (entry.kind === 'LABOR_DIALOGUE') {
      setActiveModal({ kind: 'LABOR_DIALOGUE' })
    } else if (entry.kind === 'TANK_TEST') {
      setActiveModal({ kind: 'TANK_TEST', workOrderId: entry.workOrderId })
    }
  }

  const modalNode = activeModal && typeof document !== 'undefined'
    ? createPortal(
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/60">
              <div className="flex items-center gap-2 min-w-0">
                {activeModal.kind === 'LABOR_DIALOGUE'
                  ? <MessageSquare className="w-4 h-4 text-rose-400 shrink-0" />
                  : <Droplets className="w-4 h-4 text-amber-400 shrink-0" />}
                <h3 className="text-sm font-black text-white truncate">
                  {activeModal.kind === 'LABOR_DIALOGUE'
                    ? `Diálogo Directo Horas Jorge ↔ Sabrina (${data.laborReviews.length})`
                    : 'Pruebas Neumáticas / Hidráulicas · OT TANQUES'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                title="Cerrar ventana"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1">
              {activeModal.kind === 'LABOR_DIALOGUE' ? (
                <LaborReviewChatCard
                  logs={data.laborReviews}
                  actor={actorName}
                  actorRole={actorRole}
                  embeddedInModal
                  maxItems={50}
                  onUpdated={() => void refresh({ silent: true })}
                />
              ) : selectedTankItems.length > 0 ? (
                <CanonicalTankTestResolutionCard
                  items={selectedTankItems}
                  actor={actorName}
                  moduleRoute="/"
                  onUpdated={() => void refresh({ silent: true })}
                />
              ) : (
                <div className="py-10 text-center space-y-2 text-xs text-slate-300">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                  <p className="font-bold text-white">Consulta resuelta y archivada en Bitácora.</p>
                </div>
              )}
            </div>

            <div className="px-5 py-2.5 border-t border-slate-800 bg-slate-950/60 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )
    : null

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        type="button"
        onClick={() => setDropdownOpen((v) => !v)}
        aria-label="Notificaciones pendientes de tu usuario"
        title={totalCount > 0 ? `${totalCount} pendiente(s) para ${actorName}` : `Sin notificaciones pendientes (${actorName})`}
        className={`relative p-1.5 rounded-lg border transition-colors cursor-pointer ${
          totalCount > 0
            ? 'bg-rose-950/70 hover:bg-rose-900/80 border-rose-500/50 text-rose-200'
            : 'bg-slate-800/70 hover:bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
        }`}
      >
        <Bell className="w-4 h-4" />
        {totalCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow">
            {totalCount}
          </span>
        )}
      </button>

      {dropdownOpen && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl z-40 overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-black text-white uppercase tracking-wider truncate">
                Pendientes de {actorName}
              </div>
              <div className="text-[10px] text-slate-400">
                Clic en un ítem para abrir su menú de resolución
              </div>
            </div>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void refresh({ silent: false })}
              title="Actualizar notificaciones"
              className="p-1 rounded-md text-slate-400 hover:text-cyan-300 hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/80">
            {data.entries.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400 space-y-1">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 mx-auto" />
                <div>No tenés notificaciones pendientes.</div>
              </div>
            ) : (
              data.entries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => handleEntryClick(entry)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-800/75 transition-colors flex items-start justify-between gap-2.5 cursor-pointer"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {entry.kind === 'LABOR_DIALOGUE'
                      ? <MessageSquare className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      : <Droplets className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{entry.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">{entry.subtitle}</div>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 border ${
                    entry.tone === 'rose'
                      ? 'bg-rose-950 text-rose-200 border-rose-500/50'
                      : 'bg-amber-950 text-amber-200 border-amber-500/50'
                  }`}>
                    {entry.count}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {modalNode}
    </div>
  )
}
