/**
 * facialClockFolderHelper.js
 * Persistencia local de carpeta HikCentral (IndexedDB) y selección de CSV
 * por intervalo de fechas en el nombre (`Transacciones_YYYY-MM-DD_YYYY-MM-DD.csv`).
 */

const DB_NAME = 'aloncar_facial_clock_db'
const STORE_NAME = 'handles'
const HANDLE_KEY = 'hikcentral_root_dir'

export function parseCsvFilenameDateRange(fileName = '') {
  const m = String(fileName || '').match(/(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})/)
  if (!m) return null
  const [, startIso, endIso] = m
  return startIso <= endIso ? { startIso, endIso } : { startIso: endIso, endIso: startIso }
}

function isoToDayNumber(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return null
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000)
}

/**
 * Selecciona el CSV cuyo intervalo `YYYY-MM-DD_YYYY-MM-DD` cubre `targetDateIso`,
 * priorizando el más reciente (`lastModified`), luego el rango más acotado y mayor tamaño.
 */
export function pickBestCsvForDate(files = [], targetDateIso = '') {
  if (!targetDateIso || !Array.isArray(files) || files.length === 0) return null
  const matching = []

  for (const file of files) {
    const range = parseCsvFilenameDateRange(file.name)
    if (!range) continue
    if (range.startIso <= targetDateIso && targetDateIso <= range.endIso) {
      const span = (isoToDayNumber(range.endIso) ?? 0) - (isoToDayNumber(range.startIso) ?? 0)
      matching.push({
        file,
        span,
        lastModified: Number(file.lastModified) || 0,
        size: Number(file.size) || 0,
      })
    }
  }

  if (matching.length === 0) return null
  matching.sort((a, b) => {
    if (b.lastModified !== a.lastModified) return b.lastModified - a.lastModified
    if (a.span !== b.span) return a.span - b.span
    return b.size - a.size
  })
  return matching[0].file
}

function openHandlesDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB no disponible')); return }
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function saveClockDirHandle(dirHandle) {
  try {
    const db = await openHandlesDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(dirHandle, HANDLE_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch { /* sin IndexedDB: ignora silenciosamente */ }
}

export async function loadClockDirHandle() {
  try {
    const db = await openHandlesDb()
    const handle = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY)
      req.onsuccess = () => resolve(req.result || null)
      req.onerror = () => reject(req.error)
    })
    db.close()
    return handle
  } catch {
    return null
  }
}

export async function ensureDirReadPermission(dirHandle) {
  if (!dirHandle) return false
  if ((await dirHandle.queryPermission({ mode: 'read' })) === 'granted') return true
  return (await dirHandle.requestPermission({ mode: 'read' })) === 'granted'
}

export async function findClockCsvInDirectory(dirHandle, targetDateIso) {
  const files = []
  async function scan(handle, depth) {
    for await (const entry of handle.values()) {
      if (entry.kind === 'file' && /\.(csv|txt)$/i.test(entry.name)) {
        files.push(await entry.getFile())
      } else if (entry.kind === 'directory' && depth < 2) {
        await scan(entry, depth + 1)
      }
    }
  }
  await scan(dirHandle, 0)
  return pickBestCsvForDate(files, targetDateIso)
}

export async function pickLinkedCsvForDate(targetDateIso) {
  const dirHandle = await loadClockDirHandle()
  if (!dirHandle || !(await ensureDirReadPermission(dirHandle))) return null
  return findClockCsvInDirectory(dirHandle, targetDateIso)
}

export async function linkAndPickCsvForDate(targetDateIso) {
  const dirHandle = await window.showDirectoryPicker()
  await saveClockDirHandle(dirHandle)
  const file = await findClockCsvInDirectory(dirHandle, targetDateIso)
  return { dirName: dirHandle.name, file }
}

export async function readClockFileText(file) {
  const buf = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('windows-1252').decode(buf)
  }
}
