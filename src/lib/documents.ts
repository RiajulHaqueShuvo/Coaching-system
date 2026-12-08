import type { Exam, Invoice, Settings, Student, Transaction } from '../store/types'
import { formatDate, formatMonth } from './dates'
import { h, printHtml } from './export'
import { formatCount, localDigits, tr, trData } from './locale'
import { formatTaka } from './utils'

// Printed documents follow the language the admin is using, so a Bangla-mode receipt is fully Bangla.
// Names, IDs and other data are printed as they were entered.

const header = (s: Settings, title: string, meta: string) => `
  <div class="head">
    <div><div class="brand">${h(s.centerName)}</div><div class="muted">${h(trData(s.branch))} · ${h(s.address)} · ${h(localDigits(s.phone))}</div></div>
    <div style="text-align:right"><h1>${h(title)}</h1><div class="muted">${meta}</div></div>
  </div>`

const row = (label: string, value: string) => `<div><span class="muted">${h(label)}</span><b>${value}</b></div>`

export function printReceipt(t: Transaction, settings: Settings, student?: Student): void {
  const purpose = `${h(tr(t.category))}${t.forMonth ? ` — ${h(formatMonth(t.forMonth))}` : ''}`
  printHtml(`${tr('Receipt')} ${t.id}`, `
    ${header(settings, tr('Money Receipt'), `${h(t.id)} · ${h(formatDate(t.date))}`)}
    <div class="grid">
      ${student ? row(tr('Student'), h(student.name)) + row(tr('Registration ID'), h(student.id))
        + row(tr('Class'), h(tr(student.className))) + row(tr('Guardian'), h(student.guardianName)) : ''}
      ${row(tr('Purpose'), purpose)}
      ${row(tr('Payment method'), `${h(tr(t.method))}${t.txnId ? ` (${h(t.txnId)})` : ''}`)}
    </div>
    <table><thead><tr><th>${h(tr('Description'))}</th><th class="right">${h(tr('Amount'))}</th></tr></thead>
      <tbody><tr><td>${h(t.title)}</td><td class="right">${h(formatTaka(t.amount))}</td></tr>
      <tr><td><b>${h(tr('Total received'))}</b></td><td class="right total">${h(formatTaka(t.amount))}</td></tr></tbody></table>
    <div class="foot"><span>${h(tr('Received by {name}', { name: t.by }))}</span><span>${h(tr('Signature'))} ____________________</span></div>`)
}

export function printDueList(rows: { student: Student; due: number; status: string }[], month: string, settings: Settings): void {
  const total = rows.reduce((s, r) => s + r.due, 0)
  printHtml(tr('Tuition Due List'), `
    ${header(settings, tr('Tuition Due List'), h(formatMonth(month)))}
    <table><thead><tr><th>#</th><th>${h(tr('Student'))}</th><th>${h(tr('Class'))}</th><th>${h(tr('Guardian phone'))}</th><th>${h(tr('Status'))}</th><th class="right">${h(tr('Due'))}</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td>${formatCount(i + 1)}</td><td>${h(r.student.name)}<div class="muted">${h(r.student.id)}</div></td><td>${h(tr(r.student.className))}</td><td>${h(localDigits(r.student.guardianPhone1))}</td><td>${h(tr(r.status))}</td><td class="right">${h(formatTaka(r.due))}</td></tr>`).join('')}
      <tr><td colspan="5"><b>${h(tr('Total outstanding ({n} students)', { n: rows.length }))}</b></td><td class="right total">${h(formatTaka(total))}</td></tr>
    </tbody></table>`)
}

export function printInvoice(inv: Invoice, settings: Settings): void {
  const vendor = { ...settings, centerName: 'EduPilot', branch: 'Coaching Management Software', address: tr('Dhaka, Bangladesh'), phone: 'support@edupilot.app' }
  printHtml(`${tr('Invoice')} ${inv.id}`, `
    ${header(vendor, tr('Invoice'), `${h(inv.id)} · ${h(formatDate(inv.date))}`)}
    <p><span class="muted">${h(tr('Billed to'))}</span><br><b>${h(settings.centerName)}</b><br>${h(settings.address)}</p>
    <table><thead><tr><th>${h(tr('Item'))}</th><th>${h(tr('Billing'))}</th><th class="right">${h(tr('Amount'))}</th></tr></thead><tbody>
      <tr><td>${h(tr('EduPilot {plan} plan', { plan: inv.plan }))}</td><td>${h(inv.cycle === 'annual' ? tr('Annual') : tr('Monthly'))}</td><td class="right">${h(formatTaka(inv.amount))}</td></tr>
      <tr><td colspan="2"><b>${h(tr('Total paid'))}</b></td><td class="right total">${h(formatTaka(inv.amount))}</td></tr></tbody></table>`)
}

export function printResults(exam: Exam, rows: { student: Student; marks?: number }[], settings: Settings): void {
  const ranked = [...rows].sort((a, b) => (b.marks ?? -1) - (a.marks ?? -1))
  const meta = `${h(exam.name)} · ${h(tr(exam.className))} · ${h(tr(exam.subject))} · ${h(formatDate(exam.date))}`
  printHtml(`${tr('Result Sheet')} — ${exam.name}`, `
    ${header(settings, tr('Result Sheet'), meta)}
    <table><thead><tr><th>${h(tr('Rank'))}</th><th>${h(tr('Student'))}</th><th>${h(tr('ID'))}</th><th class="right">${h(tr('Marks ({n})', { n: exam.totalMarks }))}</th><th>${h(tr('Result'))}</th></tr></thead><tbody>
      ${ranked.map((r, i) => `<tr><td>${r.marks == null ? '—' : formatCount(i + 1)}</td><td>${h(r.student.name)}</td><td>${h(r.student.id)}</td><td class="right">${r.marks == null ? h(tr('Absent')) : formatCount(r.marks)}</td><td>${r.marks == null ? '—' : h(r.marks >= exam.passMarks ? tr('Pass') : tr('Fail'))}</td></tr>`).join('')}
    </tbody></table>`)
}
