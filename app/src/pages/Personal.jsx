import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Users, Building2, Settings, Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { fetchPersonalBaseDataService } from '../services/personalNominaService'
import { getActiveUnionRatesForPeriod } from '../lib/personalGovernanceRules'
import { syncPersonalTarifarioAlertsService } from '../services/personalGovernanceService'
import { useModuleTab } from '../hooks/useModuleTab'
import { useSupabaseRealtimeRefresh } from '../hooks/useSupabaseRealtimeRefresh'
import CanonicalActiveSubmoduleBadge from '../components/canonical/CanonicalActiveSubmoduleBadge'
import PersonalNominaPanel from '../components/personal/PersonalNominaPanel'
import PersonalTarifarioPanel from '../components/personal/PersonalTarifarioPanel'
import PersonalAnalisisPanel from '../components/personal/PersonalAnalisisPanel'

const PERSONAL_REALTIME_TABLES = ['workers', 'rate_cards', 'organization_roles', 'system_settings']

export default function Personal() {
  const { capabilities } = useAuth()
  const canCreateWorkers = capabilities ? Boolean(capabilities.canCreateWorkers) : true
  const { activeTab, activeSubmodule } = useModuleTab('personal')
  const [workers, setWorkers] = useState([])
  const [rateCards, setRateCards] = useState([])
  const [currentPeriodKey, setCurrentPeriodKey] = useState('')
  const [dollarRate, setDollarRate] = useState(1500)
  const [showGroupsView, setShowGroupsView] = useState(false)
  const nominaActionsRef = useRef(null)

  const loadWorkers = useCallback(async ({ silent = false } = {}) => {
    try {
      const data = await fetchPersonalBaseDataService()
      setWorkers(data.workers)
      setRateCards(data.rateCards || [])
      if (!silent) {
        if (data.periodKey) setCurrentPeriodKey(data.periodKey)
        if (data.dollarRate) setDollarRate(data.dollarRate)
        syncPersonalTarifarioAlertsService({
          workers: data.workers,
          rateCards: data.rateCards || [],
          periodKey: data.periodKey || ''
        }).catch(() => {})
      }
    } catch (err) {
      console.error('Error al cargar nómina desde workers:', err)
      if (!silent) setWorkers([])
    }
  }, [])

  const unionRates = useMemo(
    () => getActiveUnionRatesForPeriod(rateCards, currentPeriodKey),
    [rateCards, currentPeriodKey]
  )

  const uniqueWorkGroupsCount = useMemo(
    () => new Set(workers.map((w) => w.work_group).filter(Boolean)).size,
    [workers]
  )

  useSupabaseRealtimeRefresh({
    channelName: 'personal_live',
    tables: PERSONAL_REALTIME_TABLES,
    onSync: () => loadWorkers({ silent: true })
  })

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadWorkers({ silent: false })
    })
    return () => { active = false }
  }, [loadWorkers])

  return (
    <div className="space-y-6 w-full pb-10">
      {/* ZONA 1 (CONTEXTO): CABECERA LIMPIA + ACCIONES GLOBALES DEL SUBMÓDULO */}
      <div className="alon-zone-context rounded-2xl p-5 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-1">
            <span className="text-slate-300">Recursos Humanos & Mano de Obra</span>
            <span>&bull;</span>
            <span className="text-primary font-medium">GS-008: B.D.NewSystemm</span>
            <CanonicalActiveSubmoduleBadge
              label={activeSubmodule?.label || 'Padrón de Personal'}
              suffix={
                activeTab === 'nomina'
                  ? `(${workers.length})`
                  : activeTab === 'tarifario'
                  ? `[${currentPeriodKey}]`
                  : null
              }
              theme={activeSubmodule?.theme || 'cyan'}
            />
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight flex items-center gap-3">
            <Users className="w-8 h-8 text-primary" />
            <span>Padrón de Personal, Talleres & Tarifas</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Gestión centralizada de personal propio (Astillero), cuadrillas externas (Contratistas), talleres y costos quincenales.
          </p>
        </div>

        {activeTab === 'nomina' && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGroupsView((prev) => !prev)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border cursor-pointer ${
                showGroupsView
                  ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md shadow-cyan-950/40'
                  : 'bg-slate-900 hover:bg-slate-800 text-cyan-300 border-cyan-800/60'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>{showGroupsView ? 'Ver Grilla Detallada de Personas' : `Ver por Grupos de Trabajo (${uniqueWorkGroupsCount})`}</span>
            </button>

            <button
              type="button"
              onClick={() => nominaActionsRef.current?.openRolesModal?.()}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-all flex items-center gap-1.5 cursor-pointer"
              title="Administrar Puestos y Titulares Organizacionales"
            >
              <Settings className="w-3.5 h-3.5 text-emerald-400" />
              <span>Puestos Organizacionales</span>
            </button>

            <button
              type="button"
              disabled={!canCreateWorkers}
              onClick={() => nominaActionsRef.current?.openNewWorkerModal?.()}
              title={!canCreateWorkers ? 'Solo María José (RRHH) puede dar de alta personal nuevo.' : 'Cargar nuevo operario o contratista'}
              className="px-4 py-2 bg-gradient-to-r from-primary to-blue-600 hover:brightness-110 text-slate-950 font-extrabold rounded-xl text-xs shadow-lg shadow-cyan-500/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Cargar Operario / Contratista</span>
            </button>
          </div>
        )}
      </div>

      {/* PESTAÑA 1: PADRÓN OPERATIVO DE PERSONAS & GRUPOS DE TRABAJO */}
      {activeTab === 'nomina' && (
        <PersonalNominaPanel
          workers={workers}
          setWorkers={setWorkers}
          reloadWorkers={loadWorkers}
          dollarRate={unionRates.dollarRate || dollarRate}
          rateOficial={unionRates.rateOficial}
          rateMedioOficial={unionRates.rateMedioOficial}
          rateAyudante={unionRates.rateAyudante}
          showGroupsView={showGroupsView}
          onShowGroupsViewChange={setShowGroupsView}
          actionsRef={nominaActionsRef}
        />
      )}

      {/* PESTAÑA 2: TARIFARIO QUINCENAL OFICIAL */}
      {activeTab === 'tarifario' && (
        <PersonalTarifarioPanel
          currentPeriodKey={currentPeriodKey}
          onPeriodChange={setCurrentPeriodKey}
          workers={workers}
        />
      )}

      {/* PESTAÑA 3: ANÁLISIS DE EVOLUCIÓN SALARIAL VS INFLACIÓN Y FX */}
      {activeTab === 'analisis' && (
        <PersonalAnalisisPanel
          workers={workers}
        />
      )}
    </div>
  )
}
