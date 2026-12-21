/**
 * exportEngine.js
 * 
 * Motor Canónico de Exportación de Datos para AlonCar ERP.
 * Permite descargar planillas filtradas o seleccionadas en formato CSV
 * compatible nativamente con Microsoft Excel y Google Sheets.
 */

// Escapar valores para CSV preservando saltos intra-celda (\n) y duplicando comillas
export function escapeCsvValue(val) {
  if (val === null || val === undefined) return '""'
  const str = String(val).replace(/\r\n?/g, '\n').replace(/"/g, '""')
  return `"${str}"`
}

/**
 * Construye el contenido CSV (UTF-8 con BOM y separador ;) para descarga o prueba unitaria.
 */
export function buildSpreadsheetCsvContent({ rows = [], columns = null } = {}) {
  if (!rows || rows.length === 0) return ''

  let headers = []
  let colKeys = []
  const formatters = {}

  if (columns && columns.length > 0) {
    headers = columns.map((c) => c.label || c.key)
    colKeys = columns.map((c) => c.key)
    columns.forEach((c) => {
      if (typeof c.formatter === 'function') {
        formatters[c.key] = c.formatter
      }
    })
  } else {
    const firstRow = rows[0]
    colKeys = Object.keys(firstRow).filter((k) => typeof firstRow[k] !== 'object' || firstRow[k] === null)
    headers = colKeys.map((k) => k.replace(/_/g, ' ').toUpperCase())
  }

  const csvRows = [headers.map(escapeCsvValue).join(';')]
  for (const row of rows) {
    const values = colKeys.map((key) => {
      const val = formatters[key] ? formatters[key](row[key], row) : row[key]
      return escapeCsvValue(val)
    })
    csvRows.push(values.join(';'))
  }

  // Usar BOM \uFEFF para que Excel reconozca tildes, ñ y caracteres latinos
  return '\uFEFF' + csvRows.join('\r\n')
}

/**
 * Convierte un arreglo de objetos o filas a un archivo CSV con formato estándar Excel (UTF-8 con BOM)
 * @param {Object} options
 * @param {string} options.filename - Nombre del archivo (sin extensión o con .csv)
 * @param {Array<Object>} options.rows - Lista de registros a exportar
 * @param {Array<{ key: string, label: string, formatter?: (val: any, row: any) => string }>} [options.columns] - Definición de columnas opcional
 */
export function exportToSpreadsheet({ filename = 'exportacion_aloncar', rows = [], columns = null }) {
  if (!rows || rows.length === 0) {
    alert('No hay datos para exportar con los filtros actuales.')
    return
  }

  const csvContent = buildSpreadsheetCsvContent({ rows, columns })
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const cleanName = filename.endsWith('.csv') ? filename : `${filename}.csv`
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', cleanName)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
