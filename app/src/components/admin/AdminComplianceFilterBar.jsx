import { useMemo } from 'react'
import { Search } from 'lucide-react'
import { ADMIN_ROLE_FILTER_OPTIONS } from '../../lib/adminComplianceCenterRules.js'

export default function AdminComplianceFilterBar({
  alerts = [],
  roleFilter = 'TODOS',
  onRoleFilterChange,
  searchTerm = '',
  onSearchChange,
}) {
  const countsByRole = useMemo(() => {
    const map = {}
    for (const al of alerts || []) {
      const k = String(al?.responsible_role || 'admin').trim().toLowerCase()
      map[k] = (map[k] || 0) + 1
    }
    return map
  }, [alerts])

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {ADMIN_ROLE_FILTER_OPTIONS.map((opt) => {
          const count = opt.key === 'TODOS' ? alerts.length : (countsByRole[opt.key] || 0)
          const active = roleFilter === opt.key
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => onRoleFilterChange?.(opt.key)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                active
                  ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                  : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-cyan-500/50'
              }`}
            >
              {opt.label} ({count})
            </button>
          )
        })}
      </div>

      <label className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => onSearchChange?.(e.target.value)}
          onBlur={() => onSearchChange?.((searchTerm || '').trim())}
          placeholder="Buscar barco, código o detalle..."
          className="pl-8 pr-3 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white w-56 focus:outline-none focus:border-cyan-400"
        />
      </label>
    </div>
  )
}
