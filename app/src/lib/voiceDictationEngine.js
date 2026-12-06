/**
 * voiceDictationEngine.js
 * Capa 2 (SKL-019): Motor puro de dictado por voz (Web Speech API `es-AR`).
 * Reutilizable en observaciones de planillas, billing_description, descripciones operativas de OT
 * y formularios/modales de todo el ERP.
 */

export function getSpeechRecognitionConstructor(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return null
  return win.SpeechRecognition || win.webkitSpeechRecognition || null
}

export function isVoiceDictationSupported(win = typeof window !== 'undefined' ? window : null) {
  return Boolean(getSpeechRecognitionConstructor(win))
}

export function mergeDictatedTranscript(baseText = '', transcript = '', { mode = 'append' } = {}) {
  const cleanTranscript = String(transcript || '').trim()
  if (!cleanTranscript) return String(baseText ?? '')
  if (mode === 'replace') return cleanTranscript

  const rawBase = String(baseText ?? '')
  if (!rawBase.trim()) return cleanTranscript

  if (mode === 'newline') {
    return `${rawBase.replace(/\s+$/, '')}\n${cleanTranscript}`
  }
  if (mode === 'html_br') {
    return `${rawBase.replace(/(?:<br\s*\/?>|\s)+$/gi, '')}<br/>${cleanTranscript}`
  }
  return `${rawBase.replace(/\s+$/, '')} ${cleanTranscript}`
}

export function extractTranscriptFromSpeechResults(results = []) {
  if (!results || typeof results.length !== 'number') return ''
  const chunks = []
  for (let i = 0; i < results.length; i += 1) {
    const part = String(results[i]?.[0]?.transcript || '').trim()
    if (part) chunks.push(part)
  }
  return chunks.join(' ').trim()
}

export function mapSpeechErrorToSpanish(errorCode = '') {
  const code = String(errorCode || '').trim().toLowerCase()
  if (code === 'aborted') return ''
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return 'Permiso de micrófono denegado. Habilitalo en el navegador para dictar por voz.'
  }
  if (code === 'no-speech') {
    return 'No se detectó voz. Acercate al micrófono e intentá nuevamente.'
  }
  if (code === 'audio-capture') {
    return 'No se detectó un micrófono activo en este dispositivo.'
  }
  if (code === 'network') {
    return 'Error de conexión con el servicio de dictado por voz.'
  }
  return 'No se pudo captar audio; podés escribir manualmente o usar el micrófono del teclado.'
}
