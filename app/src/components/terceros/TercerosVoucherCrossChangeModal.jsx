/**
 * TercerosVoucherCrossChangeModal.jsx
 * Modal de validación cruzada cuando se modifica Tipo o Nº de Comprobante en Terceros:
 * - Cambiar tipo de comprobante exige cargar número (salvo SDT).
 * - Cambiar número de comprobante exige confirmar a qué tipo refiere.
 */
import React, { useState, useEffect } from 'react'
import { FileCheck, X, Save, AlertTriangle } from 'lucide-react'
import { VOUCHER_TYPES } from '../../lib/tercerosConstants.js'
import { validateVoucherCrossChange } from '../../lib/tercerosGovernanceRules.js'
import { changeVoucherWithAuditService } from '../../services/tercerosPrcSyncService.js'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

const NON_PRC_VOUCHERS = VOUCHER_TYPES.filter((v) => v.code !== 'PRC')
const INPUT_CLS = 'w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400'

export default function TercerosVoucherCrossChangeModal({
  target = null,
  onClose,
  onSaved,
  actor = 'MARIA JOSE',
}) {
  const [voucherType, setVoucherType] = useState('RMO')
  const [voucherNumber, setVoucherNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (!target?.service) return
    setVoucherType(target.nextType || target.service.voucher_type || 'RMO')
    setVoucherNumber(target.nextNumber !== undefined ? String(target.nextNumber || '') : String(target.service.voucher_number || ''))
    setNotes('')
    setErrorMsg('')
  }, [target])

  if (!target?.service) return null
  const { service, mode } = target
  const isTypeChange = mode === 'type'

  const handleSubmit = async (e) => {
    e.preventDefault()
    const check = validateVoucherCrossChange({
      prevType: service.voucher_type,
      nextType: voucherType,
      prevNumber: service.voucher_number,
      nextNumber: voucherNumber,
      targetVoucherTypeExplicit: Boolean(voucherType),
    })
    if (!check.ok) {
      setErrorMsg(check.message)
      return
    }
    try {
      setSaving(true)
      setErrorMsg('')
      await changeVoucherWithAuditService({
        service,
        nextVoucherType: voucherType,
        nextVoucherNumber: voucherNumber,
        notes,
        actor,
      })
      await onSaved?.()
      onClose?.()
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo guardar el cambio de comprobante.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-cyan-500/40 shadow-2xl overflow-hidden font-sans">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
          <div className="flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-black text-white">
              {isTypeChange ? 'Confirmar Número de Comprobante' : 'Confirmar Tipo de Comprobante'}
            </h3>
          </div>
          <button type="button" onClick={() => onClose?.()} className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
          <div className="p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/40 text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {isTypeChange
                ? `Cambiaste el comprobante de ${service.contractor_name} a ${voucherType}. Cargá el número para dejarlo asentado.`
                : `Cambiaste el número a "${voucherNumber || 'S/N'}" para ${service.contractor_name}. Confirmá a qué tipo de comprobante corresponde.`}
            </span>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Tipo de Comprobante *</label>
            <select
              value={voucherType}
              onChange={(e) => setVoucherType(e.target.value)}
              onBlur={() => {}}
              className={INPUT_CLS}
            >
              {NON_PRC_VOUCHERS.map((v) => (
                <option key={v.code} value={v.code}>{v.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
              Número de Comprobante {voucherType !== 'SDT' ? '*' : '(opcional en SDT)'}
            </label>
            <input
              type="text"
              autoFocus={isTypeChange}
              value={voucherNumber}
              onChange={(e) => setVoucherNumber(e.target.value)}
              onBlur={() => {}}
              placeholder={voucherType === 'FCR' ? 'Ej: FAC-A-0001-00012345' : 'Ej: RMO-789'}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Motivo / Nota para Auditoría</label>
            <CanonicalMultilineInput
              variant="field"
              minRows={1}
              maxHeight={96}
              value={notes}
              onChange={setNotes}
              onBlur={() => {}}
              placeholder="Ej: Llegó factura oficial o corrección de remito..."
              className="w-full bg-slate-950 rounded-xl px-3 py-2"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-200 font-semibold">
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button type="button" onClick={() => onClose?.()} className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold cursor-pointer">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Guardando...' : 'Confirmar Cambio'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
