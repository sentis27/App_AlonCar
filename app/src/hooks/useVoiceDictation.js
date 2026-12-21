import { useCallback, useEffect, useRef, useState } from 'react'
import {
  extractTranscriptFromSpeechResults,
  getSpeechRecognitionConstructor,
  isVoiceDictationSupported,
  mapSpeechErrorToSpanish,
  mergeDictatedTranscript
} from '../lib/voiceDictationEngine.js'

/**
 * Hook plug-and-play de dictado por voz (`es-AR`) para cualquier input, textarea o celda del ERP.
 */
export function useVoiceDictation({
  value = '',
  onChange,
  mode = 'append',
  lang = 'es-AR',
  continuous = true,
  disabled = false
} = {}) {
  const [isListening, setIsListening] = useState(false)
  const [speechError, setSpeechError] = useState('')
  const recognitionRef = useRef(null)
  const baseTextRef = useRef('')
  const valueRef = useRef(value)
  const onChangeRef = useRef(onChange)
  const modeRef = useRef(mode)

  valueRef.current = value
  onChangeRef.current = onChange
  modeRef.current = mode

  const isSupported = isVoiceDictationSupported()

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop?.()
    } catch {
      // noop si ya fue detenido
    }
    setIsListening(false)
  }, [])

  const clearError = useCallback(() => setSpeechError(''), [])

  useEffect(() => {
    if (disabled && isListening) stopListening()
  }, [disabled, isListening, stopListening])

  useEffect(() => () => {
    try {
      recognitionRef.current?.stop?.()
    } catch {
      // noop al desmontar
    }
  }, [])

  const toggleListening = useCallback(() => {
    setSpeechError('')
    if (disabled) return
    if (isListening) {
      stopListening()
      return
    }

    const SpeechRec = getSpeechRecognitionConstructor()
    if (!SpeechRec) {
      setSpeechError('Este navegador no soporta dictado directo; podés usar el micrófono del teclado.')
      return
    }

    const rec = new SpeechRec()
    rec.lang = lang
    rec.continuous = Boolean(continuous)
    rec.interimResults = true
    baseTextRef.current = String(valueRef.current ?? '')

    rec.onresult = (event) => {
      const transcript = extractTranscriptFromSpeechResults(event?.results)
      if (!transcript) return
      const nextText = mergeDictatedTranscript(baseTextRef.current, transcript, { mode: modeRef.current })
      onChangeRef.current?.(nextText)
    }

    rec.onerror = (ev) => {
      const msg = mapSpeechErrorToSpanish(ev?.error)
      if (msg) setSpeechError(msg)
      setIsListening(false)
    }

    rec.onend = () => {
      setIsListening(false)
    }

    recognitionRef.current = rec
    try {
      setIsListening(true)
      rec.start()
    } catch {
      setIsListening(false)
      setSpeechError('No se pudo iniciar el micrófono. Intentá nuevamente.')
    }
  }, [continuous, disabled, isListening, lang, stopListening])

  return {
    isSupported,
    isListening,
    speechError,
    toggleListening,
    stopListening,
    clearError
  }
}
