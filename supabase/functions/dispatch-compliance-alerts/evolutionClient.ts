/**
 * evolutionClient.ts — Cliente HTTP para Evolution API v2.3.1 (Hostinger VPS).
 */

export interface EvolutionRequestResult {
  ok: boolean
  statusCode: number
  responseJson: unknown
  errorMessage: string | null
  state?: string | null
}

function normalizeBaseUrl(baseUrl: string): string {
  const clean = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (!/^https?:\/\/.+/i.test(clean)) {
    throw new Error('URL base de Evolution API inválida o vacía (debe iniciar con https://).')
  }
  return clean
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function safeReadJson(res: Response): Promise<unknown> {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { rawText: text.slice(0, 500) }
  }
}

export async function checkInstanceConnection(params: {
  baseUrl: string
  instanceName: string
  apiKey: string
}): Promise<EvolutionRequestResult> {
  const base = normalizeBaseUrl(params.baseUrl)
  const inst = String(params.instanceName || '').trim()
  if (!inst) throw new Error('Nombre de instancia Evolution API requerido.')
  if (!params.apiKey) throw new Error('API Key de Evolution API no configurada en Supabase Vault.')

  const url = `${base}/instance/connectionState/${encodeURIComponent(inst)}`
  const res = await fetchWithTimeout(url, { method: 'GET', headers: { apikey: params.apiKey } }, 12000)
  const body = (await safeReadJson(res)) as Record<string, any> | null
  const state = body?.instance?.state || body?.state || null
  return {
    ok: res.ok,
    statusCode: res.status,
    state,
    responseJson: body,
    errorMessage: res.ok ? null : `Evolution API respondió HTTP ${res.status}`,
  }
}

export async function sendEvolutionText(params: {
  baseUrl: string
  instanceName: string
  apiKey: string
  number: string
  text: string
}): Promise<EvolutionRequestResult> {
  const base = normalizeBaseUrl(params.baseUrl)
  const inst = String(params.instanceName || '').trim()
  if (!inst) throw new Error('Nombre de instancia Evolution API requerido.')
  if (!params.apiKey) throw new Error('API Key de Evolution API no configurada en Supabase Vault.')

  const url = `${base}/message/sendText/${encodeURIComponent(inst)}`
  const payload = JSON.stringify({ number: params.number, text: params.text })
  const headers = { 'Content-Type': 'application/json', apikey: params.apiKey }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchWithTimeout(url, { method: 'POST', headers, body: payload }, 15000)
      const body = await safeReadJson(res)
      if (res.ok) {
        return { ok: true, statusCode: res.status, responseJson: body, errorMessage: null }
      }
      if (res.status >= 500 && attempt === 0) {
        await new Promise((r) => setTimeout(r, 2000))
        continue
      }
      const errMsg = typeof (body as any)?.message === 'string'
        ? (body as any).message
        : `Evolution API error HTTP ${res.status}`
      return { ok: false, statusCode: res.status, responseJson: body, errorMessage: errMsg }
    } catch (err) {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 2000))
        continue
      }
      return {
        ok: false,
        statusCode: 0,
        responseJson: null,
        errorMessage: err instanceof Error ? err.message : 'Error de red llamando a Evolution API',
      }
    }
  }
  return { ok: false, statusCode: 0, responseJson: null, errorMessage: 'Error inesperado enviando WhatsApp' }
}
