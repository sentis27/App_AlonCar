import { Play, ScrollText } from 'lucide-react'
import { formatDateTimeAr } from '../../../lib/dateTimeCanonical'
import CanonicalMultilineInput from '../../canonical/CanonicalMultilineInput.jsx'

/**
 * Secciones 3 (Sandbox multi-contexto) y 4 (Auditoría LOG_PROCESAMIENTO) de /admin?tab=ia.
 */
export default function AiSandboxAndLogsSection({
  contexts = [],
  sandboxContextId,
  onChangeSandboxContext,
  sandboxText,
  setSandboxText,
  sandboxResult,
  running,
  onRunSandbox,
  logs = [],
}) {
  const implementedContexts = contexts.filter((c) => c.implemented)

  return (
    <>
      <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="text-xs uppercase tracking-wider font-bold text-primary flex items-center gap-2">
            <Play className="w-4 h-4" /> Sandbox de Prueba (no guarda datos)
          </h3>
          <select
            value={sandboxContextId}
            onChange={(e) => onChangeSandboxContext(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-primary"
          >
            <option value="HORAS_PARTE">Parte Diario de Horas (Motor Cuadrilla)</option>
            {implementedContexts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <CanonicalMultilineInput
          variant="field"
          minRows={3}
          maxHeight={144}
          value={sandboxText}
          onChange={setSandboxText}
          className="w-full bg-slate-950 rounded-xl px-3 py-2 focus:border-primary font-mono"
        />
        <button
          type="button"
          disabled={running}
          onClick={onRunSandbox}
          className="px-4 py-2 bg-primary text-slate-950 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" /> {running ? 'Procesando...' : 'Probar con prompts actuales'}
        </button>

        {sandboxResult && (
          <div className="space-y-2">
            {sandboxResult.error ? (
              <div className="text-xs text-rose-300">Error: {sandboxResult.error}</div>
            ) : (
              <>
                <div className="text-[11px] text-slate-300 font-mono">
                  Motor: {sandboxResult.engineUsed} · Prompt {sandboxResult.promptVersion} · Tokens{' '}
                  {sandboxResult.tokensIn}/{sandboxResult.tokensOut}
                  {sandboxResult.llmError ? ` · Fallback: ${sandboxResult.llmError}` : ''}
                </div>

                {sandboxResult.contextId ? (
                  <div className="space-y-2">
                    <div className="text-xs text-cyan-300 font-semibold">{sandboxResult.summary}</div>
                    {sandboxResult.warnings?.length > 0 && (
                      <div className="text-[11px] text-amber-300">{sandboxResult.warnings.join(' · ')}</div>
                    )}
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] text-left">
                        <thead className="text-slate-400">
                          <tr>
                            <th className="p-1.5">Ítem / Tanque</th>
                            <th className="p-1.5">Prueba</th>
                            <th className="p-1.5">Resultado</th>
                            <th className="p-1.5">Sync</th>
                            <th className="p-1.5">Observación</th>
                          </tr>
                        </thead>
                        <tbody className="text-slate-200">
                          {(sandboxResult.items || []).map((item, idx) => (
                            <tr key={item.tank_id || idx} className="border-t border-slate-800">
                              <td className="p-1.5">{item.label || item.tipo}</td>
                              <td className="p-1.5">{item.test_type}</td>
                              <td className="p-1.5">{item.resultado}</td>
                              <td className="p-1.5 font-mono">{item.syncAction}</td>
                              <td className="p-1.5">{item.observacion || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] text-left">
                      <thead className="text-slate-400">
                        <tr>
                          <th className="p-1.5">Operario</th>
                          <th className="p-1.5">Rubro</th>
                          <th className="p-1.5">Hs</th>
                          <th className="p-1.5">Tarea</th>
                        </tr>
                      </thead>
                      <tbody className="text-slate-200">
                        {(sandboxResult.rows || []).map((r) => (
                          <tr key={r.id} className="border-t border-slate-800">
                            <td className="p-1.5">{r.worker_name || r.worker_raw}</td>
                            <td className="p-1.5">{r.rubro}</td>
                            <td className="p-1.5">{r.hours_normal}</td>
                            <td className="p-1.5">{r.notes}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
        <h3 className="text-xs uppercase tracking-wider font-bold text-primary flex items-center gap-2">
          <ScrollText className="w-4 h-4" /> Auditoría de Ejecuciones (LOG_PROCESAMIENTO)
        </h3>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500">Aún no hay ejecuciones registradas.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] text-left">
              <thead className="text-slate-400">
                <tr>
                  <th className="p-1.5">Fecha</th>
                  <th className="p-1.5">Usuario</th>
                  <th className="p-1.5">Canal</th>
                  <th className="p-1.5">Motor</th>
                  <th className="p-1.5">Prompt</th>
                  <th className="p-1.5">Filas</th>
                  <th className="p-1.5">Revisar</th>
                  <th className="p-1.5">Tokens</th>
                </tr>
              </thead>
              <tbody className="text-slate-200">
                {logs.map((l, i) => (
                  <tr key={l.id || i} className="border-t border-slate-800">
                    <td className="p-1.5">{formatDateTimeAr(l.fecha_procesamiento || l.created_at)}</td>
                    <td className="p-1.5">{l.usuario_emisor}</td>
                    <td className="p-1.5 font-mono">{l.canal_detectado || '—'}</td>
                    <td className="p-1.5">{l.engine_used}</td>
                    <td className="p-1.5">{l.prompt_version}</td>
                    <td className="p-1.5">{l.total_filas}</td>
                    <td className="p-1.5">{l.filas_review}</td>
                    <td className="p-1.5">
                      {l.tokens_in}/{l.tokens_out}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
