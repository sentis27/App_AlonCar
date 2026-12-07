// ============================================================================
// SUPABASE EDGE FUNCTION: dispatch-compliance-alerts
// ============================================================================
// Motor automático WhatsApp vía Evolution API v2.3.1 (VPS Hostinger)
// Autenticación:
//   - Cron: cabecera `x-cron-secret` verificada contra Supabase Vault.
//   - UI Admin: JWT válido de Supabase Auth (`auth.getUser()`).
// ============================================================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { checkInstanceConnection, sendEvolutionText } from './evolutionClient.ts'
import {
  DEFAULT_WHATSAPP_CONFIG,
  WhatsappConfig,
  computeAlertPostSendState,
  formatGroupedWhatsappMessage,
  isWithinAllowedWindowAr,
  normalizeArWhatsappPhone,
  resolveAdminEscalationRecipient,
  resolveAlertRecipient,
  sortAndGroupDueAlerts,
  toArIsoDate,
} from './rules.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
}

function jsonResp(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function authenticateCaller(req: Request, serviceClient: any, supabaseUrl: string, anonKey: string) {
  const cronHeader = req.headers.get('x-cron-secret')
  if (cronHeader) {
    const { data: vaultSecret, error } = await serviceClient.rpc('get_compliance_cron_secret_internal')
    if (error || !vaultSecret || !timingSafeEqualStr(cronHeader.trim(), String(vaultSecret).trim())) {
      return { ok: false, error: 'Token cron inválido (x-cron-secret).' }
    }
    return { ok: true, caller: 'pg_cron', isCron: true }
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return { ok: false, error: 'Falta cabecera Authorization (sesión Supabase Auth requerida).' }
  const anonClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } })
  const { data: { user }, error: authErr } = await anonClient.auth.getUser()
  if (authErr || !user) return { ok: false, error: 'Sesión JWT inválida o expirada. Ingresá con email y contraseña.' }
  return { ok: true, caller: user.email || user.id, isCron: false }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (!supabaseUrl || !serviceRoleKey) return jsonResp({ error: 'Entorno Supabase incompleto.' }, 500)

    const serviceClient = createClient(supabaseUrl, serviceRoleKey)
    const auth = await authenticateCaller(req, serviceClient, supabaseUrl, anonKey)
    if (!auth.ok) return jsonResp({ error: auth.error }, 401)

    const body = await req.json().catch(() => ({}))
    const action = String(body?.action || 'run_cycle')

    const [cfgRes, keyRes] = await Promise.all([
      serviceClient.from('system_settings').select('value').eq('key', 'compliance_whatsapp_config').maybeSingle(),
      serviceClient.rpc('get_evolution_api_secret_internal'),
    ])
    const rawCfg = cfgRes.data?.value && typeof cfgRes.data.value === 'object' ? cfgRes.data.value : undefined
    const config: WhatsappConfig = { ...DEFAULT_WHATSAPP_CONFIG, ...rawCfg }
    const apiKey = String(keyRes.data || Deno.env.get('EVOLUTION_API_KEY') || '').trim()

    if (action === 'test_connection') {
      const baseUrl = String(body?.baseUrl || config.evolution_base_url || '').trim()
      const instanceName = String(body?.instanceName || config.evolution_instance_name || '').trim()
      const conn = await checkInstanceConnection({ baseUrl, instanceName, apiKey })
      return jsonResp({ ...conn, instanceName }, conn.ok ? 200 : 502)
    }

    if (action === 'send_test_message') {
      const norm = normalizeArWhatsappPhone(body?.phone || config.test_phone)
      if (!norm.valid) return jsonResp({ error: `Teléfono inválido: ${norm.error}` }, 400)
      const text = String(body?.text || '⚓ Prueba de envío AlonCar ERP -> Evolution API v2.3.1 OK.').trim()
      const sendRes = await sendEvolutionText({
        baseUrl: config.evolution_base_url,
        instanceName: config.evolution_instance_name,
        apiKey,
        number: norm.normalized,
        text,
      })
      const { data: logRow } = await serviceClient.from('compliance_notice_logs').insert({
        recipient_phone: norm.normalized,
        message_body: text,
        attempt_number: 1,
        status: sendRes.ok ? 'ENVIADO' : 'FALLIDO',
        notice_kind: 'TEST',
        execution_mode: config.mode,
        cycle_number: 1,
        evolution_api_response: sendRes.responseJson,
        error_message: sendRes.errorMessage,
      }).select('id').maybeSingle()
      return jsonResp({ ok: sendRes.ok, logId: logRow?.id || null, phone: norm.display, statusCode: sendRes.statusCode, error: sendRes.errorMessage, response: sendRes.responseJson }, sendRes.ok ? 200 : 502)
    }

    // Acción principal: run_cycle
    const now = new Date()
    if (auth.isCron && !config.enabled) {
      return jsonResp({ ok: true, skipped: true, reason: 'DISABLED', mode: config.mode })
    }
    const forceWindow = !auth.isCron && Boolean(body?.forceWindow)
    if (!forceWindow && !isWithinAllowedWindowAr(now, config)) {
      return jsonResp({ ok: true, skipped: true, reason: 'OUTSIDE_WINDOW_ART', mode: config.mode })
    }

    const testPhoneNorm = normalizeArWhatsappPhone(config.test_phone)
    if (config.mode === 'TEST_PHONE' && !testPhoneNorm.valid) {
      return jsonResp({ error: 'Modo TEST_PHONE activo sin teléfono de prueba válido.' }, 400)
    }
    if ((config.mode === 'TEST_PHONE' || config.mode === 'LIVE') && (!config.evolution_base_url || !config.evolution_instance_name || !apiKey)) {
      return jsonResp({ error: `Modo ${config.mode} requiere URL de Evolution API, Instancia y API Key configurada en Vault.` }, 400)
    }

    const todayArtStart = `${toArIsoDate(now)}T00:00:00-03:00`
    const [alertsRes, reqsRes, shipsRes, workersRes, rolesRes, todaySkipLogsRes] = await Promise.all([
      serviceClient.from('compliance_alerts').select('*').eq('status', 'PENDIENTE'),
      serviceClient.from('data_requirements').select('*'),
      serviceClient.from('ships').select('id, name'),
      serviceClient.from('workers').select('id, name, phone, notification_enabled'),
      serviceClient.from('organization_roles').select('role_key, holder_name, role_title, phone, status'),
      serviceClient.from('compliance_notice_logs').select('alert_id, status').gte('sent_at', todayArtStart).in('status', ['SIN_TELEFONO', 'NOTIF_DESACTIVADA', 'TELEFONO_INVALIDO']),
    ])
    const dbErr = [alertsRes.error, reqsRes.error, shipsRes.error, workersRes.error, rolesRes.error].find(Boolean)
    if (dbErr) throw new Error(dbErr.message)

    const reqMap = new Map((reqsRes.data || []).map((r: any) => [r.id, r]))
    const shipMap = new Map((shipsRes.data || []).map((s: any) => [s.id, s.name]))
    const workerMap = new Map((workersRes.data || []).map((w: any) => [w.id, w]))
    const orgRoleMap = new Map((rolesRes.data || []).map((r: any) => [r.role_key, r]))
    const loggedSkipToday = new Set((todaySkipLogsRes.data || []).map((l: any) => `${l.alert_id}:${l.status}`))

    const allPending = alertsRes.data || []
    const dueAlerts = allPending.filter((al: any) => {
      const req = reqMap.get(al.requirement_id)
      if (req && req.is_active === false) return false
      if (!al.next_notice_scheduled_at) return true
      return new Date(al.next_notice_scheduled_at).getTime() <= now.getTime()
    })

    const batchId = crypto.randomUUID()
    const readyItems: any[] = []
    let skippedNoPhone = 0

    for (const al of dueAlerts) {
      const req = reqMap.get(al.requirement_id) || null
      const recipient = resolveAlertRecipient({ alert: al, requirement: req, workersById: workerMap, orgRolesByKey: orgRoleMap })
      if (recipient.status !== 'READY') {
        skippedNoPhone += 1
        const logStatus = recipient.status === 'INVALID_PHONE' ? 'TELEFONO_INVALIDO' : recipient.status
        if (!loggedSkipToday.has(`${al.id}:${logStatus}`)) {
          await serviceClient.from('compliance_notice_logs').insert({
            alert_id: al.id,
            ship_id: al.ship_id || null,
            recipient_phone: recipient.rawPhone || logStatus,
            message_body: al.alert_message || req?.name || 'Alerta operativa',
            attempt_number: (Number(al.notices_sent_count) || 0) + 1,
            status: logStatus,
            notice_kind: 'REMINDER',
            execution_mode: config.mode,
            batch_id: batchId,
            cycle_number: (Number(al.escalation_count) || 0) + 1,
            error_message: recipient.error || logStatus,
          })
          loggedSkipToday.add(`${al.id}:${logStatus}`)
        }
        continue
      }
      readyItems.push({
        alert: al,
        requirementName: req?.name || '',
        shipName: al.ship_id ? (shipMap.get(al.ship_id) || '') : '',
        ownerLabel: recipient.recipientName,
        recipient,
      })
    }

    const groups = config.group_messages_by_recipient === false
      ? readyItems.map((it) => ({ phone: it.recipient.phone, recipientName: it.recipient.recipientName, items: [it] }))
      : sortAndGroupDueAlerts(readyItems)

    let batchesSent = 0
    let alertsProcessed = 0
    let failed = 0
    const escalatedItems: any[] = []
    const preview: any[] = []

    for (const group of groups) {
      const msgBody = formatGroupedWhatsappMessage({
        recipientName: group.recipientName,
        items: group.items,
        isAdminEscalation: false,
        isTestMode: config.mode === 'TEST_PHONE',
        realRecipientLabel: `${group.recipientName} (+${group.phone})`,
        now,
      })

      if (config.mode === 'DRY_RUN') {
        preview.push({ recipientName: group.recipientName, phone: group.phone, count: group.items.length, preview: msgBody })
        const logs = group.items.map((it) => ({
          alert_id: it.alert.id,
          ship_id: it.alert.ship_id || null,
          recipient_phone: group.phone,
          message_body: msgBody,
          attempt_number: (Number(it.alert.notices_sent_count) || 0) + 1,
          status: 'SIMULADO_DRY_RUN',
          notice_kind: 'REMINDER',
          execution_mode: 'DRY_RUN',
          batch_id: batchId,
          cycle_number: (Number(it.alert.escalation_count) || 0) + 1,
        }))
        if (logs.length > 0) await serviceClient.from('compliance_notice_logs').insert(logs)
        batchesSent += 1
        alertsProcessed += group.items.length
        continue
      }

      const targetNumber = config.mode === 'TEST_PHONE' ? testPhoneNorm.normalized : group.phone
      const sendRes = await sendEvolutionText({
        baseUrl: config.evolution_base_url,
        instanceName: config.evolution_instance_name,
        apiKey,
        number: targetNumber,
        text: msgBody,
      })

      if (!sendRes.ok) {
        failed += group.items.length
        const errLogs = group.items.map((it) => ({
          alert_id: it.alert.id,
          ship_id: it.alert.ship_id || null,
          recipient_phone: targetNumber,
          message_body: msgBody,
          attempt_number: (Number(it.alert.notices_sent_count) || 0) + 1,
          status: 'FALLIDO',
          notice_kind: 'REMINDER',
          execution_mode: config.mode,
          batch_id: batchId,
          cycle_number: (Number(it.alert.escalation_count) || 0) + 1,
          evolution_api_response: sendRes.responseJson,
          error_message: sendRes.errorMessage,
        }))
        if (errLogs.length > 0) await serviceClient.from('compliance_notice_logs').insert(errLogs)
        continue
      }

      batchesSent += 1
      alertsProcessed += group.items.length

      if (config.mode === 'TEST_PHONE') {
        const testLogs = group.items.map((it) => ({
          alert_id: it.alert.id,
          ship_id: it.alert.ship_id || null,
          recipient_phone: targetNumber,
          message_body: msgBody,
          attempt_number: (Number(it.alert.notices_sent_count) || 0) + 1,
          status: 'ENVIADO',
          notice_kind: 'REMINDER',
          execution_mode: 'TEST_PHONE',
          batch_id: batchId,
          cycle_number: (Number(it.alert.escalation_count) || 0) + 1,
          evolution_api_response: sendRes.responseJson,
        }))
        if (testLogs.length > 0) await serviceClient.from('compliance_notice_logs').insert(testLogs)
        continue
      }

      // Modo LIVE: audita cada alerta y actualiza contadores / escalado cíclico
      for (const it of group.items) {
        const post = computeAlertPostSendState(it.alert, now, config)
        await serviceClient.from('compliance_notice_logs').insert({
          alert_id: it.alert.id,
          ship_id: it.alert.ship_id || null,
          recipient_phone: group.phone,
          message_body: msgBody,
          attempt_number: (Number(it.alert.notices_sent_count) || 0) + 1,
          status: 'ENVIADO',
          notice_kind: 'REMINDER',
          execution_mode: 'LIVE',
          batch_id: batchId,
          cycle_number: (Number(it.alert.escalation_count) || 0) + 1,
          evolution_api_response: sendRes.responseJson,
        })
        await serviceClient.from('compliance_alerts').update(post.patch).eq('id', it.alert.id)
        if (post.shouldEscalateToAdmin) {
          escalatedItems.push({ ...it, cycleNumber: post.nextCycleNumber, isSelfAdminCycle: post.isSelfAdminCycle })
        }
      }
    }

    // Lote consolidado de escalado a Admin (Jorge Sentis) en modo LIVE
    if (config.mode === 'LIVE' && escalatedItems.length > 0) {
      const adminRec = resolveAdminEscalationRecipient(orgRoleMap, config)
      escalatedItems.sort((a, b) => b.cycleNumber - a.cycleNumber || String(a.shipName || '').localeCompare(String(b.shipName || ''), 'es'))
      const escMsg = formatGroupedWhatsappMessage({
        recipientName: adminRec.recipientName,
        items: escalatedItems,
        isAdminEscalation: true,
        now,
      })

      let escSend: any = { ok: false, responseJson: null, errorMessage: adminRec.error || 'SIN_TELEFONO' }
      if (adminRec.status === 'READY') {
        escSend = await sendEvolutionText({
          baseUrl: config.evolution_base_url,
          instanceName: config.evolution_instance_name,
          apiKey,
          number: adminRec.phone,
          text: escMsg,
        })
      }

      const escLogs = escalatedItems.map((it) => ({
        alert_id: it.alert.id,
        ship_id: it.alert.ship_id || null,
        recipient_phone: adminRec.status === 'READY' ? adminRec.phone : 'SIN_TELEFONO',
        message_body: escMsg,
        attempt_number: Math.max(1, Number(it.alert.max_attempts) || 5),
        status: adminRec.status !== 'READY' ? 'SIN_TELEFONO' : escSend.ok ? 'ENVIADO' : 'FALLIDO',
        notice_kind: it.isSelfAdminCycle ? 'ADMIN_CYCLE_REMINDER' : 'ESCALATION_ADMIN',
        execution_mode: 'LIVE',
        batch_id: batchId,
        cycle_number: it.cycleNumber,
        evolution_api_response: escSend.responseJson,
        error_message: adminRec.status !== 'READY' ? adminRec.error : escSend.errorMessage,
      }))
      await serviceClient.from('compliance_notice_logs').insert(escLogs)
    }

    return jsonResp({
      ok: true,
      mode: config.mode,
      caller: auth.caller,
      batchId,
      scanned: allPending.length,
      due: dueAlerts.length,
      batchesSent,
      alertsProcessed,
      escalationsTriggered: escalatedItems.length,
      skippedNoPhone,
      failed,
      preview: config.mode === 'DRY_RUN' ? preview : undefined,
    })
  } catch (err) {
    return jsonResp({ error: err instanceof Error ? err.message : 'Error interno en dispatch-compliance-alerts' }, 500)
  }
})
