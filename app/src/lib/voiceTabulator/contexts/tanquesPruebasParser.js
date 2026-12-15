/**
 * tanquesPruebasParser.js
 * Capa 2 (SKL-019): Parser determinístico naval es-AR y constructor de prompt para `TANQUES_PRUEBAS`.
 */
import { formatTankDisplayLabel, getShipTanksInventory } from '../../shipTanksEngine.js'

const stripAccents = (s = '') =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const NEGATIVE_RE =
  /\b(no\s+se\s+(?:hicieron|hizo|realizaron|realizo|efectuaron|efectuo|probo|probaron)\s+(?:pruebas?|ningun\s+tanque|tanques?)|no\s+hubo\s+pruebas?|sin\s+pruebas?|no\s+aplica|negativo)\b/i

const ISSUE_RE =
  /\b(con\s+novedad(?:es)?|perdida|fuga|pinchadura|fisura|falla|fallo|problema|reparar|soldar|rechazad[oa]|no\s+paso)\b/i

const OK_PHRASE_RE =
  /\b(sin\s+complicaciones|sin\s+novedad(?:es)?|sin\s+perdidas?|sin\s+fugas?|todo\s+ok|aprobado|aprobada|hermetico|perfecto)\b/i

const detectTankType = (n) =>
  /\b(gasoil|gas\s*oil|diesel|combustible|fuel|nafta)\b/.test(n) ? 'COMBUSTIBLE'
    : /\b(agua|potable|dulce|lastre)\b/.test(n) ? 'AGUA'
      : /\b(boyante|flotacion)\b/.test(n) ? 'BOYANTE' : null

const detectTankZone = (n) =>
  /\bpopa\b/.test(n) ? 'POPA'
    : /\bproa\b/.test(n) ? 'PROA'
      : /\b(?:sala\s+de\s+)?maquinas?\b/.test(n) ? 'MAQUINA'
        : /\bbodega\b/.test(n) ? 'BODEGA' : null

const detectTankSide = (n) =>
  /\b(estribor|eb)\b/.test(n) ? 'ESTRIBOR'
    : /\b(babor|bb)\b/.test(n) ? 'BABOR'
      : /\b(centro|central|crujia)\b/.test(n) ? 'CENTRO' : null

function detectTestType(norm) {
  const hasNeu = /\b(neumatic[oa]s?|aire)\b/.test(norm)
  const hasHid = /\b(hidraulic[oa]s?|presion\s+de\s+agua)\b/.test(norm)
  if (/\bambas\b/.test(norm) || (hasNeu && hasHid)) return 'AMBAS'
  if (hasHid) return 'HIDRAULICA'
  if (hasNeu) return 'NEUMATICA'
  return null
}

function detectCapacityM3(norm) {
  const m = norm.match(/(\d+(?:[.,]\d+)?)\s*(?:m3|m³|metros?\s*cubicos?)\b/)
  if (!m) return null
  const val = Number(m[1].replace(',', '.'))
  return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : null
}

const hasTankCue = (seg) => {
  const n = stripAccents(seg)
  return Boolean(detectTankType(n) || detectTankZone(n) || detectTankSide(n) || detectCapacityM3(n))
}

function splitTankClauses(transcript) {
  const rawParts = String(transcript || '').split(/[;\n]+|\.(?!\d)/).map((s) => s.trim()).filter(Boolean)
  const clauses = []
  for (const part of rawParts) {
    const subParts = part.split(/,?\s+(?:y\s+(?:el\s+de\s+|el\s+tanque\s+de\s+|en\s+el\s+|tambien\s+|tambi[eé]n\s+)?|adem[aá]s\s+|luego\s+)/i)
    let buffer = ''
    for (const sub of subParts) {
      const clean = sub.trim()
      if (!clean) continue
      if (!buffer) buffer = clean
      else if (hasTankCue(clean) && hasTankCue(buffer)) {
        clauses.push(buffer)
        buffer = clean
      } else {
        buffer = `${buffer} y ${clean}`
      }
    }
    if (buffer) clauses.push(buffer)
  }
  return clauses
}

function extractObservation(rawClause, resultado) {
  const explicit = rawClause.match(/\bobservaci[oó]n[:\s]+(.+)$/i)
  if (explicit) return explicit[1].trim()
  if (resultado !== 'CON_NOVEDAD') return ''
  const issueMatch = rawClause.match(/\b(con\s+novedad(?:es)?[^.;]*|con\s+p[eé]rdida[^.;]*|con\s+fuga[^.;]*|p[eé]rdida[^.;]*|fuga[^.;]*|pinchadura[^.;]*|fisura[^.;]*|falla[^.;]*|reparar[^.;]*)\b/i)
  return issueMatch ? issueMatch[1].trim() : rawClause.trim()
}

export function parseTanquesPruebasLocal(transcript = '') {
  const clean = String(transcript || '').trim()
  if (!clean) return { answer: null, items: [], tank_test_notes: '' }
  const normFull = stripAccents(clean)
  if (NEGATIVE_RE.test(normFull)) return { answer: 'NO', items: [], tank_test_notes: clean }

  const globalTestType = detectTestType(normFull)
  const items = []
  for (const clause of splitTankClauses(clean)) {
    const norm = stripAccents(clause)
    const tipo = detectTankType(norm)
    const zona = detectTankZone(norm)
    const lugar = detectTankSide(norm)
    const capacidad_m3 = detectCapacityM3(norm)
    const test_type = detectTestType(norm) || globalTestType || 'NEUMATICA'
    if (!tipo && !zona && !lugar && capacidad_m3 == null) continue

    const isIssue = ISSUE_RE.test(norm) && !OK_PHRASE_RE.test(norm)
    const resultado = isIssue ? 'CON_NOVEDAD' : 'OK'
    items.push({
      tipo: tipo || 'COMBUSTIBLE',
      zona: zona || 'POPA',
      lugar: lugar || 'ESTRIBOR',
      capacidad_m3,
      test_type,
      resultado,
      observacion: extractObservation(clause, resultado),
      _inferred: { tipo: !tipo, zona: !zona, lugar: !lugar, test_type: !detectTestType(norm) && !globalTestType },
    })
  }
  return items.length === 0 ? { answer: null, items: [], tank_test_notes: '' } : { answer: 'SI', items, tank_test_notes: '' }
}

export function buildTanquesPruebasPrompt(transcript, contextData = {}, prompts = []) {
  const base = prompts.find((p) => p.slug === 'voice_ctx_tanques_pruebas')?.prompt_template
  const inv = getShipTanksInventory(contextData?.ship).map((t) => `${t.id}: ${formatTankDisplayLabel(t)}`).join('\n') || 'Sin tanques cargados'
  return `${base || 'Sos un asistente técnico naval de Astillero AlonCar. Tabulá dictados de pruebas de tanques en JSON estricto.'}

Reglas obligatorias:
1. Aunque el inventario diga "Sin tanques cargados" o un tanque dictado no figure en el inventario, extraé igualmente todos los tanques mencionados en "items" con "answer": "SI" (se crearán en la ficha del buque al confirmar).
2. Devolvé "answer": "NO" con "items": [] únicamente si el usuario niega explícitamente haber hecho pruebas (ej: "no se hicieron pruebas", "sin pruebas", "no hubo pruebas", "no aplica", "negativo").
3. Ante ruido de transcripción de voz (ej: "página de 50 metros cúbicos" por capacidad, muletillas) o mención de limpieza/trabajos/inspección en tanques, interpretá la intención naval y extraé los tanques en "items" con "answer": "SI" (si no especifica tipo de prueba usá "NEUMATICA"; si no especifica novedad/fuga/falla usá "OK").

Inventario actual del buque (${contextData?.ship?.name || 'BUQUE'}):
${inv}

Devolvé SOLO JSON con este esquema:
{
  "answer": "SI" | "NO",
  "tank_test_notes": "string opcional",
  "items": [{ "tipo": "COMBUSTIBLE" | "AGUA" | "BOYANTE", "zona": "PROA" | "POPA" | "MAQUINA" | "BODEGA", "lugar": "ESTRIBOR" | "BABOR" | "CENTRO", "capacidad_m3": number | null, "test_type": "NEUMATICA" | "HIDRAULICA" | "AMBAS", "resultado": "OK" | "CON_NOVEDAD", "observacion": "string" }]
}`
}
