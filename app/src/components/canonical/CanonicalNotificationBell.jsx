import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, CheckCircle2, ChevronRight, Droplets, MessageSquare, RefreshCw } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useSupabaseRealtimeRefresh } from '../../hooks/useSupabaseRealtimeRefresh.js'
import {
  USER_BELL_REALTIME_TABLES,
  loadUserBellNotificationsService,
} from '../../services/userNotificationBellService.js'
import CanonicalNotificationModal from './CanonicalNotificationModal.jsx'

const EMPTY_BELL_DATA = {
  entries: [], modules: [], activeModules: [], totalCount: 0, badgeLabel: '', laborReviews: [], tankTestItems: [], payloads: {},
}

const TONE_BADGE_MAP = {
  rose: 'bg-rose-950 text-rose-200 border-rose-500/50',
  amber: 'bg-amber-950 text-amber-200 border-amber-500/50',
  cyan: 'bg-cyan-950 text-cyan-200 border-cyan-500/50',
  emerald: 'bg-emerald-950 text-emerald-200 border-emerald-500/50',
  sky: 'bg-sky-950 text-sky-200 border-sky-500/50',
  purple: 'bg-purple-950 text-purple-200 border-purple-500/50',
}

function EntryIcon({ kind }) {
  if (kind === 'LABOR_DIALOGUE') return <MessageSquare className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
  if (kind === 'TANK_TEST') return <Droplets className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
  return <Bell className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
}

/**
 * Pieza Canónica (SKL-019): Campanita de Notificaciones por Usuario en Zona 0.
 * Agrupa alertas por módulo, muestra total con tope `99+` y abre modal portal unificado.
 */
export default function CanonicalNotificationBell() {
  const { user, profile, orgRole, capabilities } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const routeKey = `${location.pathname}${location.search}`
  const [data, setData] = useState(EMPTY_BELL_DATA)
  const [dropdownRoute, setDropdownRoute] = useState(null)
  const [modalState, setModalState] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const containerRef = useRef(null)

  const dropdownOpen = dropdownRoute === routeKey
  const activeModal = modalState && modalState.routeKey === routeKey ? modalState : null
  const setDropdownOpen = useCallback((next) => {
    setDropdownRoute((prev) => {
      const target = typeof next === 'function' ? next(prev === routeKey) : next
      return target ? routeKey : null
    })
  }, [routeKey])
  const openModal = useCallback((payload) => {
    setModalState(payload ? { ...payload, routeKey } : null)
  }, [routeKey])

  const actorName = orgRole?.holder_name || profile?.full_name || user?.email || 'Operador'
  const actorRole = capabilities?.rolePerspective || 'admin'

  const emitSnapshot = useCallback((snapshot) => {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('aloncar:notifications-snapshot', { detail: snapshot }))
    }
  }, [])

  const refresh = useCallback(async ({ silent = true } = {}) => {
    if (!user) return
    if (!silent) setRefreshing(true)
    try {
      const res = await loadUserBellNotificationsService({ profile, orgRole, capabilities })
      setData(res)
      emitSnapshot(res)
    } catch {
      // No bloquear Zona 0 ante fallos transitorios de red
    } finally {
      if (!silent) setRefreshing(false)
    }
  }, [user, profile, orgRole, capabilities, emitSnapshot])

  useEffect(() => {
    if (!user) return undefined
    let cancelled = false
    loadUserBellNotificationsService({ profile, orgRole, capabilities })
      .then((res) => {
        if (cancelled) return
        setData(res)
        emitSnapshot(res)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [user, profile, orgRole, capabilities, emitSnapshot])

  useSupabaseRealtimeRefresh({
    channelName: 'zona0_user_bell',
    tables: USER_BELL_REALTIME_TABLES,
    onSync: () => void refresh({ silent: true }),
    enabled: Boolean(user),
    pauseWhen: Boolean(activeModal || dropdownOpen),
  })

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onManualRefresh = () => void refresh({ silent: true })
    const onOpenCategory = (e) => {
      const detail = e?.detail || {}
      setDropdownOpen(false)
      if (detail.kind === 'TANK_TEST' && detail.workOrderId) {
        openModal({ kind: 'TANK_TEST', workOrderId: detail.workOrderId, fallbackTitle: detail.fallbackTitle, route: detail.route })
      } else if (detail.kind) {
        openModal({ kind: detail.kind, fallbackTitle: detail.fallbackTitle, route: detail.route })
      } else if (detail.moduleKey) {
        openModal({ kind: 'MODULE_BUNDLE', moduleKey: detail.moduleKey, fallbackTitle: detail.fallbackTitle, route: detail.route })
      }
    }
    window.addEventListener('aloncar:notifications-refresh', onManualRefresh)
    window.addEventListener('aloncar:open-notification-category', onOpenCategory)
    return () => {
      window.removeEventListener('aloncar:notifications-refresh', onManualRefresh)
      window.removeEventListener('aloncar:open-notification-category', onOpenCategory)
    }
  }, [refresh, setDropdownOpen, openModal])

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
        openModal(null)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [dropdownOpen, activeModal, setDropdownOpen, openModal])

  if (!user) return null

  const totalCount = data.totalCount || 0
  const activeModules = data.activeModules || []
  const badgeLabel = data.badgeLabel || (totalCount > 99 ? '99+' : (totalCount > 0 ? String(totalCount) : ''))

  const handleOpenEntry = (entry) => {
    setDropdownOpen(false)
    if (entry.kind === 'TANK_TEST') {
      openModal({ kind: 'TANK_TEST', workOrderId: entry.workOrderId, fallbackTitle: entry.title, route: entry.route })
    } else {
      openModal({ kind: entry.kind, fallbackTitle: entry.title, route: entry.route })
    }
  }

  const handleOpenModule = (mod) => {
    if (!mod?.entries?.length) return
    if (mod.entries.length === 1) {
      handleOpenEntry(mod.entries[0])
      return
    }
    setDropdownOpen(false)
    openModal({ kind: 'MODULE_BUNDLE', moduleKey: mod.key, fallbackTitle: mod.label, route: mod.route })
  }

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        type="button"
        data-testid="zone0-notification-bell"
        onClick={() => setDropdownOpen((v) => !v)}
        aria-label="Notificaciones pendientes de tu usuario"
        title={
          totalCount > 0
            ? `${totalCount} pendiente(s) en ${activeModules.length} módulo(s) para ${actorName}`
            : `Sin notificaciones pendientes (${actorName})`
        }
        className={`relative p-1.5 rounded-lg border transition-colors cursor-pointer ${
          totalCount > 0
            ? 'bg-rose-950/70 hover:bg-rose-900/80 border-rose-500/50 text-rose-200'
            : 'bg-slate-800/70 hover:bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
        }`}
      >
        <Bell className="w-4 h-4" />
        {totalCount > 0 && (
          <span
            data-testid="zone0-notification-badge"
            className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow"
          >
            {badgeLabel}
          </span>
        )}
      </button>

      {dropdownOpen && (
        <div
          data-testid="zone0-notification-popover"
          className="absolute right-0 top-full mt-2 w-80 sm:w-[420px] rounded-xl bg-slate-900 border border-slate-700 shadow-2xl z-40 overflow-hidden"
        >
          <div className="px-3.5 py-2.5 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-black text-white uppercase tracking-wider truncate">
                Centro de Notificaciones · {actorName}
              </div>
              <div className="text-[10px] text-slate-400">
                {totalCount > 0
                  ? `${totalCount} pendiente(s) en ${activeModules.length} módulo(s) · Clic para resolver`
                  : 'Al día en todos tus módulos'}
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

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-800/90">
            {activeModules.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400 space-y-1">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 mx-auto" />
                <div>No tenés notificaciones pendientes.</div>
              </div>
            ) : (
              activeModules.map((mod) => (
                <div key={mod.key} className="bg-slate-900/70">
                  <button
                    type="button"
                    onClick={() => handleOpenModule(mod)}
                    className="w-full px-3.5 py-2 bg-slate-950/75 hover:bg-slate-800/70 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-black uppercase tracking-wider text-cyan-300 truncate">{mod.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{mod.ownerHint}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${TONE_BADGE_MAP[mod.tone] || TONE_BADGE_MAP.cyan}`}>{mod.count}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                    </div>
                  </button>

                  <div className="divide-y divide-slate-800/60">
                    {mod.entries.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => handleOpenEntry(entry)}
                        className="w-full px-3.5 py-2 text-left hover:bg-slate-800/60 transition-colors flex items-start justify-between gap-2.5 cursor-pointer"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <EntryIcon kind={entry.kind} />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{entry.title}</div>
                            <div className="text-[11px] text-slate-400 truncate">{entry.subtitle}</div>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 border ${TONE_BADGE_MAP[entry.tone] || TONE_BADGE_MAP.amber}`}>
                          {entry.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <CanonicalNotificationModal
        activeModal={activeModal} data={data} user={user} profile={profile} orgRole={orgRole} capabilities={capabilities}
        actorName={actorName} actorRole={actorRole} onClose={() => openModal(null)}
        onRefresh={() => void refresh({ silent: true })} onNavigate={(to) => navigate(to)}
      />
    </div>
  )
}
