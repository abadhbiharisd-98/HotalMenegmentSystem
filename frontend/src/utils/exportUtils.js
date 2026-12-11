import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import * as XLSX from 'xlsx'

/**
 * Sanitize currency symbols for standard PDF built-in fonts (Helvetica does not support Unicode ₹)
 */
function sanitizePdfText(val) {
  if (val === null || val === undefined) return '-'
  return String(val).replace(/₹/g, 'Rs. ')
}

/**
 * Export tabular report to a branded PDF file
 */
export function exportToPDF({
  title = 'Hotel Report',
  subtitle = '',
  hotelName = 'GITA DEVI HOTEL',
  columns = [],
  rows = [],
  summaryItems = [],
  filename = 'gita-devi-report.pdf',
  orientation = 'landscape',
}) {
  const doc = new jsPDF({ orientation, unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()

  // Dark & Gold Luxury Header Banner
  doc.setFillColor(10, 16, 32)
  doc.rect(0, 0, pageWidth, 74, 'F')
  doc.setDrawColor(212, 175, 55)
  doc.setLineWidth(2)
  doc.line(0, 74, pageWidth, 74)

  doc.setTextColor(254, 240, 138)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(17)
  doc.text(sanitizePdfText(hotelName), 36, 32)

  doc.setTextColor(212, 175, 55)
  doc.setFontSize(11)
  doc.text(sanitizePdfText(title), 36, 52)

  doc.setTextColor(148, 163, 184)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  const generatedText = `Generated: ${new Date().toLocaleString('en-IN')}`
  doc.text(generatedText, pageWidth - 36, 32, { align: 'right' })
  if (subtitle) {
    doc.text(sanitizePdfText(subtitle), pageWidth - 36, 52, { align: 'right' })
  }

  let currentY = 94

  // Optional Summary KPI strip
  if (summaryItems && summaryItems.length > 0) {
    const colCount = Math.min(summaryItems.length, 4)
    const boxWidth = (pageWidth - 72 - (colCount - 1) * 10) / colCount
    summaryItems.slice(0, 4).forEach((item, idx) => {
      const x = 36 + idx * (boxWidth + 10)
      doc.setFillColor(248, 250, 252)
      doc.setDrawColor(203, 213, 225)
      doc.roundedRect(x, currentY, boxWidth, 42, 4, 4, 'FD')

      doc.setTextColor(100, 116, 139)
      doc.setFontSize(8)
      doc.setFont('helvetica', 'bold')
      doc.text(sanitizePdfText(item.label).toUpperCase(), x + 10, currentY + 15)

      doc.setTextColor(15, 23, 42)
      doc.setFontSize(12)
      doc.text(sanitizePdfText(item.value), x + 10, currentY + 33)
    })
    currentY += 58
  }

  // Table
  const head = [columns.map((c) => sanitizePdfText(c.header))]
  const body = rows.map((row) =>
    columns.map((c) => {
      const raw = typeof c.accessor === 'function' ? c.accessor(row) : row[c.key]
      return sanitizePdfText(raw)
    }),
  )

  autoTable(doc, {
    startY: currentY,
    head,
    body,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [254, 240, 138],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 36, right: 36, bottom: 36 },
  })

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`)
}

/**
 * Export single or multiple sheets to a genuine .xlsx Excel file
 */
export function exportToExcel({
  sheets = [],
  filename = 'gita-devi-export.xlsx',
}) {
  const wb = XLSX.utils.book_new()

  sheets.forEach(({ sheetName = 'Sheet1', columns = [], rows = [] }) => {
    const headers = columns.map((c) => c.header)
    const dataRows = rows.map((row) =>
      columns.map((c) => {
        const val = typeof c.accessor === 'function' ? c.accessor(row) : row[c.key]
        return val === null || val === undefined ? '' : val
      }),
    )

    const wsData = [headers, ...dataRows]
    const ws = XLSX.utils.aoa_to_sheet(wsData)

    // Auto-calculate column widths
    ws['!cols'] = headers.map((h, colIdx) => {
      let maxLen = String(h).length
      dataRows.forEach((r) => {
        const cellLen = String(r[colIdx] ?? '').length
        if (cellLen > maxLen) maxLen = cellLen
      })
      return { wch: Math.min(45, Math.max(12, maxLen + 3)) }
    })

    const safeName = String(sheetName).replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Data'
    XLSX.utils.book_append_sheet(wb, ws, safeName)
  })

  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}

/**
 * Convenience single-table Excel export
 */
export function exportTableToExcel({ sheetName = 'Report', columns = [], rows = [], filename = 'report.xlsx' }) {
  exportToExcel({
    sheets: [{ sheetName, columns, rows }],
    filename,
  })
}

/**
 * Export an official Guest Invoice Folio as a downloadable PDF
 */
export function exportInvoiceFolioPDF(invoice) {
  if (!invoice) return
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()

  doc.setFillColor(10, 16, 32)
  doc.rect(0, 0, pageWidth, 84, 'F')
  doc.setDrawColor(212, 175, 55)
  doc.setLineWidth(2)
  doc.line(0, 84, pageWidth, 84)

  doc.setTextColor(254, 240, 138)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text('GITA DEVI HOTEL', 36, 36)
  doc.setFontSize(10)
  doc.setTextColor(212, 175, 55)
  doc.text('LUXURY PALACE & RESORT • OFFICIAL TAX INVOICE', 36, 56)

  doc.setTextColor(255, 255, 255)
  doc.setFontSize(11)
  doc.text(sanitizePdfText(invoice.invoice_number || `INV-${invoice.id}`), pageWidth - 36, 36, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(`Status: ${String(invoice.payment_status || 'unpaid').toUpperCase()}`, pageWidth - 36, 54, { align: 'right' })
  doc.text(`Date: ${invoice.invoice_date ? String(invoice.invoice_date).split('T')[0] : '-'}`, pageWidth - 36, 68, { align: 'right' })

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('BILLED TO:', 36, 112)
  doc.setFont('helvetica', 'normal')
  doc.text(sanitizePdfText(invoice.guest_name || `Reservation #${invoice.reservation_id}`), 36, 128)
  if (invoice.guest_phone) doc.text(`Phone: ${sanitizePdfText(invoice.guest_phone)}`, 36, 143)
  if (invoice.room_number) doc.text(`Room: ${sanitizePdfText(invoice.room_number)} (${sanitizePdfText(invoice.room_type || '')})`, 36, 158)

  const lineItems = Array.isArray(invoice.items) && invoice.items.length > 0
    ? invoice.items
    : [{
        name: `Room Accommodation Stay (Room ${invoice.room_number || '-'})`,
        item_type: 'room_charge',
        quantity: 1,
        unit_price: invoice.subtotal,
        tax_amount: invoice.tax_amount,
        total_amount: invoice.total_amount,
      }]

  autoTable(doc, {
    startY: 180,
    head: [['Description', 'Type', 'Qty', 'Unit Price', 'Tax', 'Total']],
    body: lineItems.map((it) => [
      sanitizePdfText(it.name),
      sanitizePdfText(String(it.item_type || 'charge').toUpperCase()),
      sanitizePdfText(it.quantity),
      sanitizePdfText(`Rs. ${Number(it.unit_price || 0).toFixed(2)}`),
      sanitizePdfText(`Rs. ${Number(it.tax_amount || 0).toFixed(2)}`),
      sanitizePdfText(`Rs. ${Number(it.total_amount || 0).toFixed(2)}`),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [254, 240, 138] },
    margin: { left: 36, right: 36 },
  })

  const finalY = (doc.lastAutoTable?.finalY || 280) + 24
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Subtotal: Rs. ${Number(invoice.subtotal || 0).toFixed(2)}`, pageWidth - 36, finalY, { align: 'right' })
  doc.text(`Tax (GST): Rs. ${Number(invoice.tax_amount || 0).toFixed(2)}`, pageWidth - 36, finalY + 16, { align: 'right' })
  doc.text(`Discount: Rs. ${Number(invoice.discount_amount || 0).toFixed(2)}`, pageWidth - 36, finalY + 32, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(`Grand Total: Rs. ${Number(invoice.total_amount || 0).toFixed(2)}`, pageWidth - 36, finalY + 52, { align: 'right' })

  doc.save(`${invoice.invoice_number || `invoice-${invoice.id}`}.pdf`)
}
