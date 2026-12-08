/** Browser-side exports: CSV downloads (opens in Excel) and printable documents. */

import { getLang } from './locale'

type Cell = string | number | boolean | null | undefined

/**
 * One CSV cell. Excel runs text starting with = + - @ (or a tab/return) as a formula, so a
 * student named "=HYPERLINK(...)" could run something on the admin's computer. A leading
 * apostrophe makes Excel show it as plain text. Numbers (amounts) are left alone.
 */
export function csvCell(value: Cell): string {
  let text = value == null ? '' : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The BOM makes Excel read UTF-8 correctly, so Bangla text and ৳ survive. */
export function downloadCsv(filename: string, headers: string[], rows: Cell[][]): void {
  const lines = [headers, ...rows].map((r) => r.map(csvCell).join(','))
  downloadFile(filename, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8')
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Escapes values interpolated into printable HTML — use for every piece of user data. */
export const h = (value: Cell) => escapeHtml(value == null ? '' : String(value))

const PRINT_FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Hind+Siliguri:wght@400;600;700&display=swap">'

const PRINT_STYLES = `
  *{box-sizing:border-box} body{font-family:Inter,'Hind Siliguri',system-ui,sans-serif;color:#111827;margin:32px;font-size:13px}
  h1{font-size:20px;margin:0} h2{font-size:15px;margin:24px 0 8px} .muted{color:#6b7280}
  .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #4f46e5;padding-bottom:16px;margin-bottom:20px}
  .brand{color:#4f46e5;font-weight:700;font-size:18px}
  table{width:100%;border-collapse:collapse;margin-top:8px} th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #e8eaf0}
  th{background:#f6f7fb;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#6b7280}
  .right{text-align:right} .total{font-size:16px;font-weight:700;color:#4338ca}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 32px} .grid div{display:flex;justify-content:space-between;border-bottom:1px dashed #e8eaf0;padding:6px 0}
  .foot{margin-top:40px;display:flex;justify-content:space-between;color:#6b7280;font-size:12px}
  @page{margin:12mm}
`

/** Prints HTML through a hidden iframe so the app itself stays untouched. Pass pre-escaped HTML (use `h`). */
export function printHtml(title: string, bodyHtml: string): void {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument!
  doc.open()
  doc.write(`<!doctype html><html lang="${getLang()}"><head><meta charset="utf-8"><title>${h(title)}</title>${PRINT_FONTS}<style>${PRINT_STYLES}</style></head><body>${bodyHtml}</body></html>`)
  doc.close()
  frame.contentWindow!.focus()
  // The print frame is its own document: wait for its Bangla font, or the page prints in a fallback font.
  const fontsReady = Promise.race([doc.fonts.ready, new Promise((resolve) => window.setTimeout(resolve, 2500))])
  void fontsReady.then(() => {
    frame.contentWindow!.print()
    window.setTimeout(() => frame.remove(), 1000)
  })
}

/** Shrinks an uploaded photo to a small JPEG data URL so it fits in local storage. */
export function compressImage(file: File, maxSize = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read this image'))
    }
    img.src = url
  })
}
