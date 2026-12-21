import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import RouteErrorBoundary from './canonical/RouteErrorBoundary'
import Zone0ActionsBar from './canonical/Zone0ActionsBar'
import { Menu } from 'lucide-react'

export default function Layout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const location = useLocation()
  const routeResetKey = `${location.pathname}${location.search}`

  return (
    <div data-testid="app-shell" className="flex h-screen w-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Barra lateral fija en desktop / drawer ágil en móvil */}
      <Sidebar mobileOpen={mobileMenuOpen} onCloseMobile={() => setMobileMenuOpen(false)} />

      {/* Contenedor principal */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden">
        {/* ZONA 0: Barra superior global (Sistema, Notificaciones y Acciones) */}
        <header data-testid="zone0-topbar" className="alon-zone-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú de módulos"
              className="md:hidden p-1.5 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-200 hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
            <span className="text-xs font-medium text-slate-300 md:hidden truncate">Alon Car ERP</span>
            <span className="hidden md:inline text-xs font-medium text-slate-400">Sistema Conectado</span>
            <span className="hidden md:inline text-slate-600">|</span>
            <span className="hidden md:inline text-xs text-slate-400">Base de Datos: Supabase Activa</span>
          </div>

          <Zone0ActionsBar />
        </header>

        {/* Área de contenido con scroll suave y aprovechamiento total del ancho */}
        <main data-testid="app-main-content" className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5">
          <RouteErrorBoundary resetKey={routeResetKey}>
            <Outlet />
          </RouteErrorBoundary>
        </main>
      </div>
    </div>
  )
}
