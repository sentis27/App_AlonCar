/**
 * whatsappIntegrationsRepository.js
 * Acceso a RPCs Vault, estado de sesión Auth real y Edge Function `dispatch-compliance-alerts`.
 */
import { supabase as defaultClient } from '../lib/supabase.js'

async function extractFunctionErrorMessage(error) {
  if (!error) return null
  try {
    if (error.context && typeof error.context.json === 'function') {
      const body = await error.context.json()
      if (body?.error) return String(body.error)
    }
  } catch {
    // Fallback al mensaje estándar del SDK
  }
  return error.message || 'Error invocando Edge Function dispatch-compliance-alerts'
}

export function createWhatsappIntegrationsRepository({ client = defaultClient } = {}) {
  return {
    async getAuthSessionStatus() {
      try {
        const { data, error } = await client.auth.getSession()
        if (error) return { hasSupabaseJwt: false, email: null }
        const session = data?.session || null
        return {
          hasSupabaseJwt: Boolean(session?.access_token),
          email: session?.user?.email || null,
        }
      } catch {
        return { hasSupabaseJwt: false, email: null }
      }
    },

    async getSecretStatus() {
      const { data, error } = await client.rpc('get_evolution_api_secret_status')
      if (error) return { data: null, error: error.message || 'No se pudo consultar estado de Vault' }
      return { data: data || { configured: false, masked_hint: null, updated_at: null }, error: null }
    },

    async saveEvolutionApiSecret({ apiKey, actor = 'Administrador' }) {
      const { data, error } = await client.rpc('set_evolution_api_secret', {
        p_api_key: String(apiKey || '').trim(),
        p_actor: String(actor || 'Administrador').trim() || 'Administrador',
      })
      if (error) return { data: null, error: error.message || 'No se pudo guardar API Key en Vault' }
      return { data, error: null }
    },

    async invokeDispatchFunction(body = {}) {
      const { data, error } = await client.functions.invoke('dispatch-compliance-alerts', { body })
      if (error) {
        const msg = await extractFunctionErrorMessage(error)
        return { data: null, error: msg }
      }
      if (data?.error) return { data: null, error: String(data.error) }
      return { data, error: null }
    },
  }
}

export const whatsappIntegrationsRepository = createWhatsappIntegrationsRepository()
export default whatsappIntegrationsRepository
