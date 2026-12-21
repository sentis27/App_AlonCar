import { describe, it, expect } from 'vitest'
import { OrganizationRoleSchema } from '../../src/schemas/organizationRoles.schema.js'
import {
  splitDepartmentalLinks,
  mergeDepartmentalLinks,
  createEmptyChainedTask,
  formatRoleParticipantLabel,
  formatModuleSubmoduleLabel,
} from '../../src/lib/chainedTasksModel.js'

describe('chainedTasksModel + OrganizationRoleSchema', () => {
  it('separa y vuelve a unir tareas encadenadas sin perder vínculos legacy', () => {
    const legacy = { dept: 'Tesorería (Graciela)', type: 'SALIDA', interaction: 'Envío de liquidación' }
    const chained = {
      ...createEmptyChainedTask('LIQUIDACION_SUELDOS'),
      task_name: 'Carga de comprobantes en Terceros',
      trigger_alert: 'Cuando llega un remito firmado',
      input_from_role: 'OFICINA_TECNICA',
      output_to_role: 'TESORERIA',
      module_id: 'terceros',
      submodule_id: 'servicios',
      key_data_rule: 'Verificar CUIT y OT antes de aprobar',
    }

    const { chainedTasks, legacyLinks } = splitDepartmentalLinks([legacy, chained])
    expect(chainedTasks).toHaveLength(1)
    expect(legacyLinks).toHaveLength(1)
    expect(chainedTasks[0].task_name).toBe('Carga de comprobantes en Terceros')

    const merged = mergeDepartmentalLinks(chainedTasks, legacyLinks)
    expect(merged).toHaveLength(2)
    expect(merged[1]).toEqual(legacy)
  })

  it('valida OrganizationRoleSchema con tareas encadenadas y rechaza columna trampa id', () => {
    const validRole = {
      role_key: 'LIQUIDACION_SUELDOS',
      role_title: 'Responsable de Liquidación',
      departmental_links: [
        { dept: 'Supervisión (Jorge)', type: 'ENTRADA', interaction: 'Remitos ordenados' },
        {
          task_id: 'task_1',
          kind: 'chained_task',
          task_name: 'Cierre de anexos',
          responsible_role_key: 'LIQUIDACION_SUELDOS',
          trigger_alert: 'Al cierre de quincena',
          input_from_role: 'OFICINA_TECNICA',
          output_to_role: 'TESORERIA',
          module_id: 'terceros',
          submodule_id: 'servicios',
          key_data_rule: 'Sin diferencias de horas',
        },
      ],
    }

    const ok = OrganizationRoleSchema.safeParse(validRole)
    expect(ok.success).toBe(true)

    const withTrap = OrganizationRoleSchema.safeParse({ ...validRole, id: 99 })
    expect(withTrap.success).toBe(false)
  })

  it('formatea etiquetas de participantes y módulos/submódulos del ERP', () => {
    const roles = [{ role_key: 'TESORERIA', role_title: 'Tesorería', holder_name: 'Graciela' }]
    expect(formatRoleParticipantLabel('TESORERIA', roles)).toBe('Tesorería (Graciela)')
    expect(formatRoleParticipantLabel('Proveedor Externo', roles)).toBe('Proveedor Externo')
    expect(formatModuleSubmoduleLabel('terceros', 'servicios')).toBe('Terceros y Talleres › Servicios')
  })
})
