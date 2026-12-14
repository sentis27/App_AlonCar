import CanonicalNotificationBell from './CanonicalNotificationBell'

/**
 * Pieza Canónica (SKL-019): Contenedor extensible de Zona 0 para notificaciones
 * y futuras acciones globales del sistema (barra superior global).
 */
export default function Zone0ActionsBar({ extraActions = null }) {
  return (
    <div
      data-testid="zone0-actions-bar"
      className="flex items-center gap-3 text-xs text-slate-400 shrink-0"
    >
      {extraActions}
      <CanonicalNotificationBell />
      <span>Alon Car S.A. &copy; {new Date().getFullYear()}</span>
    </div>
  )
}
