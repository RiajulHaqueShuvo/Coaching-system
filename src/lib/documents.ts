import type { Exam, Invoice, Settings, Student, Transaction } from '../store/types'
import { formatDate, formatMonth } from './dates'
import { h, printHtml } from './export'
import { formatTaka } from './utils'

const header = (s: Settings, title: string, meta: string) => `
  <div class="head">
    <div><div class="brand">${h(s.centerName)}</div><div class="muted">${h(s.branch)} · ${h(s.address)} · ${h(s.phone)}</div></div>
    <div style="text-align:right"><h1>${h(title)}</h1><div class="muted">${meta}</div></div>
  </div>`

export function printReceipt(t: Transaction, settings: Settings, student?: Student): void {
  printHtml(`Receipt ${t.id}`, `
    ${header(settings, 'Money Receipt', `${h(t.id)} · ${h(formatDate(t.date))}`)}
    <div class="grid">
      ${student ? `<div><span class="muted">Student</span><b>${h(student.name)}</b></div><div><span class="muted">Registration ID</span><b>${h(student.id)}</b></div>
      <div><span class="muted">Class</span><b>${h(student.className)}</b></div><div><span class="muted">Guardian</span><b>${h(student.guardianName)}</b></div>` : ''}
      <div><span class="muted">Purpose</span><b>${h(t.category)}${t.forMonth ? ` — ${h(formatMonth(t.forMonth))}` : ''}</b></div>
      <div><span class="muted">Payment method</span><b>${h(t.method)}${t.txnId ? ` (${h(t.txnId)})` : ''}</b></div>
    </div>
    <table><thead><tr><th>Description</th><th class="right">Amount</th></tr></thead>
      <tbody><tr><td>${h(t.title)}</td><td class="right">${h(formatTaka(t.amount))}</td></tr>
      <tr><td><b>Total received</b></td><td class="right total">${h(formatTaka(t.amount))}</td></tr></tbody></table>
    <div class="foot"><span>Received by ${h(t.by)}</span><span>Signature ____________________</span></div>`)
}

export function printDueList(rows: { student: Student; due: number; status: string }[], month: string, settings: Settings): void {
  const total = rows.reduce((s, r) => s + r.due, 0)
  printHtml('Due list', `
    ${header(settings, 'Tuition Due List', h(formatMonth(month)))}
    <table><thead><tr><th>#</th><th>Student</th><th>Class</th><th>Guardian phone</th><th>Status</th><th class="right">Due</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${h(r.student.name)}<div class="muted">${h(r.student.id)}</div></td><td>${h(r.student.className)}</td><td>${h(r.student.guardianPhone1)}</td><td>${h(r.status)}</td><td class="right">${h(formatTaka(r.due))}</td></tr>`).join('')}
      <tr><td colspan="5"><b>Total outstanding (${rows.length} students)</b></td><td class="right total">${h(formatTaka(total))}</td></tr>
    </tbody></table>`)
}

export function printInvoice(inv: Invoice, settings: Settings): void {
  printHtml(`Invoice ${inv.id}`, `
    ${header({ ...settings, centerName: 'EduPilot', branch: 'Coaching Management Software', address: 'Dhaka, Bangladesh', phone: 'support@edupilot.app' }, 'Invoice', `${h(inv.id)} · ${h(formatDate(inv.date))}`)}
    <p><span class="muted">Billed to</span><br><b>${h(settings.centerName)}</b><br>${h(settings.address)}</p>
    <table><thead><tr><th>Item</th><th>Billing</th><th class="right">Amount</th></tr></thead><tbody>
      <tr><td>EduPilot ${h(inv.plan)} plan</td><td>${inv.cycle === 'annual' ? 'Annual' : 'Monthly'}</td><td class="right">${h(formatTaka(inv.amount))}</td></tr>
      <tr><td colspan="2"><b>Total paid</b></td><td class="right total">${h(formatTaka(inv.amount))}</td></tr></tbody></table>`)
}

export function printResults(exam: Exam, rows: { student: Student; marks?: number }[], settings: Settings): void {
  const ranked = [...rows].sort((a, b) => (b.marks ?? -1) - (a.marks ?? -1))
  printHtml(`Results — ${exam.name}`, `
    ${header(settings, 'Result Sheet', `${h(exam.name)} · ${h(exam.className)} · ${h(exam.subject)} · ${h(formatDate(exam.date))}`)}
    <table><thead><tr><th>Rank</th><th>Student</th><th>ID</th><th class="right">Marks (${exam.totalMarks})</th><th>Result</th></tr></thead><tbody>
      ${ranked.map((r, i) => `<tr><td>${r.marks == null ? '—' : i + 1}</td><td>${h(r.student.name)}</td><td>${h(r.student.id)}</td><td class="right">${r.marks ?? 'Absent'}</td><td>${r.marks == null ? '—' : r.marks >= exam.passMarks ? 'Pass' : 'Fail'}</td></tr>`).join('')}
    </tbody></table>`)
}
