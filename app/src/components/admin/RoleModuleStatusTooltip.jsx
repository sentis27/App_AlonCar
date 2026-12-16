import { useState, useRef } from 'react'

/**
 * RoleModuleStatusTooltip
 * Celda interactiva de módulo en la Matriz de Puestos con tooltip visual en formato lista
 * (✓ Habilitados / ✕ No habilitados) usando posicionamiento fixed para evitar recortes en tablas con scroll.
 */
export default function RoleModuleStatusTooltip({ moduleDef, selection, onToggle }) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState({ top: 0, left: 0, placeBelow: false })
  const btnRef = useRef(null)

  const isFull = selection.mode === 'full'
  const isPartial = selection.mode === 'partial'
  const children = Array.isArray(moduleDef?.children) ? moduleDef.children : []
  const enabledSet = new Set(selection.enabledChildIds || [])

  function showTooltip() {
    const el = btnRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const placeBelow = rect.top < 170
    const clampedLeft = Math.min(Math.max(rect.left + rect.width / 2, 130), window.innerWidth - 130)
    setCoords({
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      left: clampedLeft,
      placeBelow,
    })
    setOpen(true)
  }

  function hideTooltip() {
    setOpen(false)
  }

  return (
    <div className="relative inline-flex justify-center">
      <button
        ref={btnRef}
        type="button"
        onClick={onToggle}
        onMouseEnter={showTooltip}
        onMouseLeave={hideTooltip}
        onFocus={showTooltip}
        onBlur={() => hideTooltip()}
        aria-label={`${moduleDef.fullName}: ${isFull ? 'Completo' : isPartial ? `Parcial ${selection.enabledCount} de ${selection.totalCount}` : 'Bloqueado'}`}
        className={`min-w-[28px] px-1 h-6 rounded flex items-center justify-center text-[10px] font-black mx-auto transition-all cursor-pointer ${
          isFull
            ? 'bg-emerald-950 text-emerald-300 border border-emerald-600 hover:bg-emerald-900 shadow-sm'
            : isPartial
            ? 'bg-amber-950/80 text-amber-300 border border-amber-500/70 hover:bg-amber-900/70 shadow-sm'
            : 'bg-slate-950 text-slate-600 border border-slate-800 hover:border-slate-700 hover:text-slate-400'
        }`}
      >
        {isFull ? '✓' : isPartial ? `◐${selection.enabledCount}/${selection.totalCount}` : '--'}
      </button>

      {open && (
        <div
          role="tooltip"
          style={{
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            transform: coords.placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
          }}
          className="fixed z-50 w-60 rounded-lg border border-slate-700 bg-slate-950/95 p-2.5 text-left shadow-2xl backdrop-blur-sm pointer-events-none"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5 mb-2">
            <span className="text-[11px] font-bold text-slate-100 truncate">{moduleDef.fullName}</span>
            <span
              className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                isFull
                  ? 'bg-emerald-950/90 text-emerald-300 border-emerald-700'
                  : isPartial
                  ? 'bg-amber-950/90 text-amber-300 border-amber-700'
                  : 'bg-slate-900 text-slate-400 border-slate-700'
              }`}
            >
              {isFull ? 'Completo' : isPartial ? `Parcial ${selection.enabledCount}/${selection.totalCount}` : 'Bloqueado'}
            </span>
          </div>

          {children.length === 0 ? (
            <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${isFull ? 'text-emerald-300' : 'text-rose-300'}`}>
              <span>{isFull ? '✓' : '✕'}</span>
              <span>{isFull ? 'Habilitado' : 'Bloqueado'}</span>
            </div>
          ) : (
            <ul className="space-y-1 text-[10px]">
              {children.map((c) => {
                const isEnabled = enabledSet.has(c.id)
                return (
                  <li
                    key={c.id}
                    className={`flex items-center gap-1.5 truncate ${
                      isEnabled ? 'text-slate-100 font-medium' : 'text-rose-300/70 line-through'
                    }`}
                  >
                    <span className={`shrink-0 font-bold ${isEnabled ? 'text-emerald-400' : 'text-rose-400/80'}`}>
                      {isEnabled ? '✓' : '✕'}
                    </span>
                    <span className="truncate">{c.shortLabel || c.label}</span>
                  </li>
                )
              })}
            </ul>
          )}

          <div className="mt-2 pt-1.5 border-t border-slate-800/80 text-[9px] text-slate-500">
            Clic para alternar · Editá el puesto para ajustar submódulos
          </div>
        </div>
      )}
    </div>
  )
}
