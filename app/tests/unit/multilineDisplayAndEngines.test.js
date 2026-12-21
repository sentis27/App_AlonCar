import { describe, it, expect } from 'vitest'
import { estimateBillingBlockHeightPx } from '../../src/lib/billingA4Layout.js'
import { buildCleanBillingPrintHtml } from '../../src/lib/billingPrintHelper.js'
import { buildBillingRemitoPdfBytes } from '../../src/lib/billingPdfArchiveEngine.js'
import { buildSpreadsheetCsvContent, escapeCsvValue } from '../../src/lib/exportEngine.js'
import { formatGroupedWhatsappMessage } from '../../src/lib/complianceWhatsappEngine.js'
import { buildBatchOrderWhatsAppText } from '../../src/lib/comprasAuxHelpers.js'

describe('Etapa 4 — Visualización multilínea en PDF, Excel y WhatsApp', () => {
  const ship = { id: 'ship-1', name: 'ARESIT', matricula: '02481', eslora_mts: 28, manga_mts: 7, puntal_mts: 3.5 }

  it('billingA4Layout estima mayor altura ante saltos \\n / \\r\\n en ITEMS y prosa', () => {
    const singleItem = {
      blockType: 'WORK_ORDER',
      billing_pricing_mode: 'ITEMS',
      billing_line_items: [{ id: '1', text: 'Linea A Linea B', qty: 1, unit_price_usd: 100 }],
    }
    const multiItem = {
      blockType: 'WORK_ORDER',
      billing_pricing_mode: 'ITEMS',
      billing_line_items: [{ id: '1', text: 'Linea A\r\nLinea B\nLinea C', qty: 1, unit_price_usd: 100 }],
    }
    expect(estimateBillingBlockHeightPx(multiItem)).toBeGreaterThan(estimateBillingBlockHeightPx(singleItem))

    const singleProse = { blockType: 'WORK_ORDER', billing_pricing_mode: 'UNITARIO', billing_description: 'Linea 1 Linea 2' }
    const multiProse = { blockType: 'WORK_ORDER', billing_pricing_mode: 'UNITARIO', billing_description: 'Linea 1\r\nLinea 2\nLinea 3' }
    expect(estimateBillingBlockHeightPx(multiProse)).toBeGreaterThan(estimateBillingBlockHeightPx(singleProse))
  })

  it('billingPrintHelper conserva \\n en .prose con white-space:pre-wrap y normaliza \\r\\n', () => {
    const blocks = [
      {
        id: 'b1',
        blockType: 'WORK_ORDER',
        billing_pricing_mode: 'ITEMS',
        billing_description: '<b>CARENADO</b>',
        billing_line_items: [{ id: 's1', text: '1) Lavado\r\n   Alta presión', qty: 1, unit_price_usd: 500 }],
      },
      {
        id: 'b2',
        blockType: 'WORK_ORDER',
        billing_pricing_mode: 'UNITARIO',
        billing_description: '<b>CASCO</b><br/>Detalle 1\r\nDetalle 2',
        billing_unit_price_usd: 200,
      },
    ]
    const html = buildCleanBillingPrintHtml({
      ship,
      owner: { name: 'ARMADOR SA' },
      budgetNumber: '901/26',
      issueDate: '2026-12-13',
      pages: [blocks],
      pageSummaries: [{ pageNumber: 1, totalPages: 1, exentoUsd: 700, gravadoUsd: 0, ivaUsd: 0, totalUsd: 700 }],
    })
    expect(html).toContain('white-space:pre-wrap')
    expect(html).toContain('1) Lavado\n   Alta presión')
    expect(html).toContain('Detalle 1\nDetalle 2')
    expect(html).not.toContain('\r')
  })

  it('billingPdfArchiveEngine genera PDF 1.4 válido emitiendo líneas separadas ante \\n', () => {
    const blocks = [
      {
        id: 'b1',
        blockType: 'WORK_ORDER',
        billing_pricing_mode: 'ITEMS',
        billing_description: '<b>TUBERIAS</b>',
        billing_line_items: [{ id: 's1', text: 'Tramo proa\nTramo popa', qty: 1, unit_price_usd: 300 }],
      },
      {
        id: 'b2',
        blockType: 'WORK_ORDER',
        billing_pricing_mode: 'UNITARIO',
        billing_description: 'VALVULA FONDO\nPRUEBA HIDRAULICA',
        billing_unit_price_usd: 150,
      },
    ]
    const bytes = buildBillingRemitoPdfBytes({
      ship,
      owner: { name: 'ARMADOR SA' },
      budgetNumber: '902/26',
      issueDate: '2026-12-13',
      pages: [blocks],
      pageSummaries: [{ pageNumber: 1, totalPages: 1, exentoUsd: 450, gravadoUsd: 0, ivaUsd: 0, totalUsd: 450 }],
    })
    const raw = Buffer.from(bytes).toString('latin1')
    expect(raw.startsWith('%PDF-1.4')).toBe(true)
    expect(raw.endsWith('%%EOF')).toBe(true)
    expect(raw).toContain('(Tramo proa)')
    expect(raw).toContain('(Tramo popa)')
    expect(raw).toContain('(VALVULA FONDO)')
    expect(raw).toContain('(PRUEBA HIDRAULICA)')
  })

  it('exportEngine preserva BOM, ;, \\r\\n entre filas, \\n intra-celda y comillas escapadas', () => {
    expect(escapeCsvValue('A\r\n"B"\rC')).toBe('"A\n""B""\nC"')
    const csv = buildSpreadsheetCsvContent({
      columns: [
        { key: 'ot', label: 'OT' },
        { key: 'obs', label: 'Observaciones' },
      ],
      rows: [
        { ot: 'OT-1', obs: 'Renglón 1\r\nRenglón 2\n"Comilla"' },
        { ot: 'OT-2', obs: 'Simple' },
      ],
    })
    expect(csv.startsWith('\uFEFF')).toBe(true)
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe('"OT";"Observaciones"')
    expect(lines[1]).toBe('"OT-1";"Renglón 1\nRenglón 2\n""Comilla"""')
    expect(lines[2]).toBe('"OT-2";"Simple"')
  })

  it('complianceWhatsappEngine mantiene 1 línea idéntica y evita romper *negrita* con \\n', () => {
    const baseItem = {
      shipName: 'ARESIT',
      ownerLabel: 'MARTIN OBREGOZO',
      alert: { notices_sent_count: 0, max_attempts: 5, escalation_count: 0, alert_message: 'Cargar remito' },
    }
    const singleMsg = formatGroupedWhatsappMessage({ recipientName: 'MARTIN', items: [baseItem], now: new Date('2026-12-07T12:00:00Z') })
    expect(singleMsg).toContain('1. *[ARESIT] Cargar remito*\n   _Aviso 1/5 · MARTIN OBREGOZO_')

    const multiItem = {
      ...baseItem,
      alert: { ...baseItem.alert, alert_message: 'Cargar remito\r\nHablar con Pañol antes de las 15 hs' },
    }
    const multiMsg = formatGroupedWhatsappMessage({ recipientName: 'MARTIN', items: [multiItem], now: new Date('2026-12-07T12:00:00Z') })
    expect(multiMsg).toContain('1. *[ARESIT] Cargar remito*\n   Hablar con Pañol antes de las 15 hs\n   _Aviso 1/5 · MARTIN OBREGOZO_')
  })

  it('comprasAuxHelpers mantiene _(Nota: ...)_ en 1 línea y evita _roto_ con \\n', () => {
    const buyer = { name: 'Jorge Sentis', phone: '+5492235000001' }
    const singleText = decodeURIComponent(buildBatchOrderWhatsAppText('PROVEEDOR', [
      { material_name_raw: 'ELECTRODO', quantity: 5, unit_measure: 'kg', observations: 'Urgente' },
    ], buyer))
    expect(singleText).toContain('_(Nota: Urgente)_')

    const multiText = decodeURIComponent(buildBatchOrderWhatsAppText('PROVEEDOR', [
      { material_name_raw: 'ELECTRODO', quantity: 5, unit_measure: 'kg', observations: 'Marca Conarco\r\nEntregar en Pañol' },
    ], buyer))
    expect(multiText).toContain('*1.* ELECTRODO — Cantidad: *5 kg*\n   _Nota:_\n   Marca Conarco\n   Entregar en Pañol')
    expect(multiText).not.toContain('_(Nota: Marca Conarco\n')
  })
})
