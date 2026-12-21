import { useState } from 'react'

const CUSTOM_ACTOR = '__CUSTOM__'

export default function RoleParticipantSelector({ label, value, onChange, options, placeholder }) {
  const isKnownOption = !value || options.some((o) => o.value === value)
  const [customMode, setCustomMode] = useState(!isKnownOption)
  const selectVal = customMode ? CUSTOM_ACTOR : value || ''

  return (
    <div>
      <label className="text-[11px] font-bold text-slate-300 block mb-1">{label}</label>
      <select
        value={selectVal}
        onChange={(e) => {
          const v = e.target.value
          if (v === CUSTOM_ACTOR) {
            setCustomMode(true)
            if (isKnownOption) onChange('')
          } else {
            setCustomMode(false)
            onChange(v)
          }
        }}
        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-400 font-semibold"
      >
        <option value="">-- Seleccionar puesto / persona --</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
        <option value={CUSTOM_ACTOR}>➕ Otro / Externo (texto libre)...</option>
      </select>
      {customMode && (
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="mt-1.5 w-full bg-slate-900 border border-emerald-600/70 rounded-xl px-2.5 py-1.5 text-xs text-emerald-200 focus:outline-none focus:border-emerald-400"
        />
      )}
    </div>
  )
}
