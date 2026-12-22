import React from 'react'
import { AlertTriangle } from 'lucide-react'

/**
 * Alerta para Administrador cuando una O.T. mezcla horas de Astillero + Contratistas y kilos retirados por Taller.
 */
export default function MaterialTallerAmbiguityBanner({ ambiguities = [], costScope = 'GENERAL', onFilterOt }) {
  if (!ambiguities || ambiguities.length === 0) return null
  return (
    <div className="rounded-xl border border-amber-500/50 bg-amber-950/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2 text-amber-200 min-w-0">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
        <span className="font-bold">Alerta Administrador (Kg Taller en OT Mixta):</span>
        <span className="text-amber-100/90 truncate">
          {ambiguities.map((a) => `${a.otLabel}: ${a.tallerKg} kg (${a.reason})`).join(' · ')}
        </span>
      </div>
      {costScope === 'GENERAL' && ambiguities[0]?.workOrderId && (
        <button
          type="button"
          onClick={() => onFilterOt?.(ambiguities[0].workOrderId)}
          className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 font-bold text-[11px] cursor-pointer shrink-0"
        >
          Ver OT afectada
        </button>
      )}
    </div>
  )
}
