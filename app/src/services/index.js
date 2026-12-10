/**
 * services/index.js
 * Fachada Central de Servicios y Clean Architecture para AlonCar ERP.
 * 
 * Formaliza la arquitectura de 4 capas:
 * Route / Page (Presentación) -> Component (Subpaneles Modulares) -> Service (Capa de Negocio) -> Supabase (Persistencia)
 * 
 * Elimina la fuga de capas (Domain Leaks) y centraliza todas las mutaciones con auditoría obligatoria.
 */

// Servicios de Dominio
export * from './personalService.js'
export * from './personalTarifarioService.js'
export * from './comprasService.js'
export * from './comprasOcrSettingsService.js'
export * from './adminGovernanceService.js'
export * from './laborService.js'
export * from './shipsService.js'
export * from './shipVisitsService.js'
export * from './shipVisitWorkflowResponsesService.js'
export * from './shipVisitPaymentsService.js'
export * from './shipVisitDocumentsService.js'
export * from './workflowTriggersService.js'
export * from './workOrdersVisitGuardService.js'
export * from './tankTestsWorkflowService.js'
export * from './userNotificationBellService.js'
export * from './dashboardShipWorkflowService.js'
export * from './costControlService.js'

// Servicios Unificados desde lib/ (Retrocompatibilidad e Indexación Central)
export * from '../lib/panolService.js'
export * from '../lib/workOrdersService.js'
export * from '../lib/tercerosService.js'
export * from '../lib/auditService.js'
export * from '../lib/macroVariablesService.js'
