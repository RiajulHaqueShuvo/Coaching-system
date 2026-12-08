import { addDays, addMonths, monthKey, toISODate } from '../lib/dates'
import { RECORDING_HUES } from '../data/constants'
import type { Database, Student, Transaction } from './types'

export const DB_VERSION = 1

/** Small deterministic PRNG so the demo data looks the same on every reset. */
function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const NAMES: [string, string, string][] = [
  ['Nusrat Jahan', 'Abdul Halim', 'female'], ['Rafiul Islam', 'Shahidul Islam', 'male'], ['Tasnim Akter', 'Mizanur Rahman', 'female'],
  ['Mahin Islam', 'Jahangir Alam', 'male'], ['Sadia Rahman', 'Habibur Rahman', 'female'], ['Arian Chowdhury', 'Faruk Chowdhury', 'male'],
  ['Farhana Yasmin', 'Nazrul Islam', 'female'], ['Siam Hossain', 'Delwar Hossain', 'male'], ['Lamia Sultana', 'Abu Sayeed', 'female'],
  ['Imran Kabir', 'Humayun Kabir', 'male'], ['Ayesha Siddika', 'Abul Kashem', 'female'], ['Tahmid Hasan', 'Kamrul Hasan', 'male'],
  ['Raisa Tabassum', 'Golam Mostafa', 'female'], ['Nafis Iqbal', 'Iqbal Hossain', 'male'], ['Mehjabin Noor', 'Nurul Amin', 'female'],
  ['Sakib Al Hasan', 'Mashrafi Hasan', 'male'], ['Anika Tahsin', 'Tofazzal Hossain', 'female'], ['Rakibul Hasan', 'Mokbul Hasan', 'male'],
  ['Jannatul Ferdous', 'Firoz Alam', 'female'], ['Fahim Shahriar', 'Shahriar Kabir', 'male'], ['Priyanka Das', 'Subrata Das', 'female'],
  ['Tanvir Ahmed', 'Kamal Ahmed', 'male'], ['Sumaiya Akter', 'Rafiqul Islam', 'female'], ['Ishtiaq Mahmud', 'Mahmudul Haque', 'male'],
]

const CLASS_PLAN: { className: string; fee: number; course: string; courseClass: string; subjects: string[] }[] = [
  { className: 'Class 10', fee: 3500, course: 'SSC 2026 Science Full Course', courseClass: 'Class 10 – Science', subjects: ['Physics', 'Chemistry', 'Mathematics'] },
  { className: 'HSC 1st Year', fee: 4500, course: 'HSC 2027 Science Full Course', courseClass: 'HSC – Science', subjects: ['Physics', 'Chemistry', 'Higher Mathematics'] },
  { className: 'Class 9', fee: 3000, course: 'SSC 2026 Science Full Course', courseClass: 'Class 9 – Science', subjects: ['Physics', 'Mathematics', 'English'] },
  { className: 'Class 8', fee: 2500, course: 'Class 8 Foundation', courseClass: 'Class 8 – General', subjects: ['Mathematics', 'English', 'Bangla'] },
  { className: 'HSC 2nd Year', fee: 5000, course: 'HSC 2027 Science Full Course', courseClass: 'HSC – Science', subjects: ['Physics', 'Biology', 'ICT'] },
  { className: 'Class 7', fee: 2200, course: 'Class 8 Foundation', courseClass: 'Class 7 – General', subjects: ['Mathematics', 'English'] },
  { className: 'Class 6', fee: 2000, course: 'Class 8 Foundation', courseClass: 'Class 6 – General', subjects: ['Mathematics', 'English'] },
]
const TIMES = ['04:00 PM – 06:00 PM', '06:00 PM – 08:00 PM', '02:00 PM – 04:00 PM', '10:00 AM – 12:00 PM']
const SCHOOLS = ['Dhaka Residential Model College', 'Viqarunnisa Noon School', 'Ideal School & College', 'Dhanmondi Govt. Boys’ High School', 'Holy Cross School', 'Motijheel Model School']
const PHONE_PREFIX = ['017', '018', '019', '015', '016', '013']

export function createSeed(now = new Date()): Database {
  const rand = rng(42)
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]
  const phone = () => `${pick(PHONE_PREFIX)}${String(Math.floor(rand() * 1e8)).padStart(8, '0')}`.replace(/^(\d{5})(\d{3})(\d{3})$/, '$1 $2 $3')
  const year = now.getFullYear()
  const thisMonth = monthKey(now)

  /* ── Students ── */
  const students: Student[] = NAMES.map(([name, guardian, gender], i) => {
    const plan = CLASS_PLAN[i % CLASS_PLAN.length]
    const admitted = addDays(now, -(1 + i * 9))
    const ph = phone()
    return {
      id: `REG-${year}-${String(160 + i).padStart(4, '0')}`,
      name,
      className: plan.className,
      subjects: plan.subjects,
      classTime: TIMES[i % TIMES.length],
      school: pick(SCHOOLS),
      dateOfBirth: toISODate(new Date(year - 15 - (i % 4), i % 12, 5 + (i % 20))),
      gender: gender as Student['gender'],
      religion: i % 9 === 8 ? 'Hinduism' : 'Islam',
      bloodGroup: ['A+', 'B+', 'O+', 'AB+', 'B-'][i % 5],
      phone: ph,
      whatsapp: ph,
      presentAddress: `House ${10 + i}, Road ${1 + (i % 12)}, Dhanmondi, Dhaka 1209`,
      permanentAddress: `Village: ${pick(['Chandpur', 'Cumilla', 'Noakhali', 'Barishal', 'Sylhet'])}`,
      guardianName: guardian,
      guardianPhone1: phone(),
      guardianPhone2: '',
      admissionFee: 5000,
      monthlyFee: plan.fee,
      admissionDate: toISODate(admitted),
      referredBy: pick(['Facebook Page', 'Friend / Family', 'Walk-in', 'Existing student']),
      course: plan.course,
      courseClass: plan.courseClass,
      active: i !== 9,
      attendanceBase: 70 + Math.floor(rand() * 29),
    }
  })

  /* ── Transactions ── */
  const transactions: Transaction[] = []
  let seq = 1000
  const tx = (t: Omit<Transaction, 'id' | 'by'>, by = 'Arif Rahman') =>
    transactions.push({ ...t, id: `${t.kind === 'income' ? 'INV' : 'EXP'}-${seq++}`, by })

  // Previous 7 months as monthly lump sums so the charts have history.
  for (let back = 7; back >= 1; back--) {
    const m = addMonths(now, -back)
    const growth = 1 + (7 - back) * 0.035
    const label = m.toLocaleDateString('en-GB', { month: 'long' })
    const d = (day: number) => toISODate(new Date(m.getFullYear(), m.getMonth(), day))
    tx({ kind: 'income', title: `Tuition collection — ${label}`, category: 'Tuition fee', method: 'Bank', amount: Math.round(68000 * growth + rand() * 6000), date: d(12) })
    tx({ kind: 'income', title: `Admissions — ${label}`, category: 'Admission fee', method: 'Cash', amount: Math.round(10000 + rand() * 10000), date: d(18) })
    tx({ kind: 'income', title: `Exam & material sales — ${label}`, category: 'Exam fee', method: 'Cash', amount: Math.round(5000 + rand() * 5000), date: d(22) })
    tx({ kind: 'expense', title: `Teacher honorarium — ${label}`, category: 'Salary', method: 'Bank', amount: Math.round(38000 * growth), date: d(28) })
    tx({ kind: 'expense', title: `Office rent — ${label}`, category: 'Rent', method: 'Bank', amount: 18000, date: d(5) })
    tx({ kind: 'expense', title: `Utilities & printing — ${label}`, category: 'Utilities', method: 'bKash', amount: Math.round(6000 + rand() * 3000), date: d(15) })
  }

  // Current month: itemised tuition payments (about 2/3 of students have paid).
  const dayOfMonth = now.getDate()
  students.forEach((s, i) => {
    const r = i % 6
    if (r === 4 || r === 5 || !s.active) return
    const amount = r === 3 ? Math.round(s.monthlyFee / 2) : s.monthlyFee
    tx({
      kind: 'income', title: `Monthly tuition — ${s.name}`, category: 'Tuition fee', method: (['bKash', 'Nagad', 'Cash', 'Bank'] as const)[i % 4],
      amount, date: toISODate(new Date(now.getFullYear(), now.getMonth(), Math.max(1, Math.min(dayOfMonth, 1 + (i % 10))))),
      studentId: s.id, forMonth: thisMonth,
    }, i % 3 ? 'Arif Rahman' : 'Sharmin Akter')
  })
  // Students admitted this month paid their admission fee on the day they joined.
  students.filter((s) => monthKey(s.admissionDate) === thisMonth).forEach((s, i) => tx({
    kind: 'income', title: `Admission fee — ${s.name}`, category: 'Admission fee', method: i % 2 ? 'bKash' : 'Cash',
    amount: s.admissionFee, date: s.admissionDate, studentId: s.id,
  }))
  const monthDay = (day: number) => toISODate(new Date(now.getFullYear(), now.getMonth(), Math.min(day, dayOfMonth)))
  tx({ kind: 'income', title: 'Model test package — Class 10', category: 'Exam fee', method: 'Nagad', amount: 4600, date: monthDay(3) })
  tx({ kind: 'income', title: 'Lecture sheet sales', category: 'Materials', method: 'Cash', amount: 2650, date: monthDay(5) })
  tx({ kind: 'expense', title: 'Office rent — Dhanmondi branch', category: 'Rent', method: 'Bank', amount: 18000, date: monthDay(5) })
  tx({ kind: 'expense', title: 'Electricity & internet', category: 'Utilities', method: 'bKash', amount: 4400, date: monthDay(6) })
  tx({ kind: 'expense', title: 'Lecture sheet printing', category: 'Printing', method: 'Cash', amount: 3200, date: monthDay(4) })
  tx({ kind: 'expense', title: 'Facebook ad campaign', category: 'Marketing', method: 'Bank', amount: 5000, date: monthDay(2) })
  tx({ kind: 'expense', title: 'Whiteboard markers & stationery', category: 'Supplies', method: 'Cash', amount: 3850, date: monthDay(7) })

  /* ── Exams & results ── */
  const examDate = (offset: number) => toISODate(addDays(now, offset))
  const exams = [
    { id: 'EX-341', name: 'Weekly Model Test 08', className: 'Class 10', subject: 'Physics', date: examDate(3), time: '10:00', totalMarks: 50, passMarks: 17, type: 'Written + MCQ' },
    { id: 'EX-340', name: 'Chapter Test — Organic Chemistry', className: 'HSC 1st Year', subject: 'Chemistry', date: examDate(2), time: '16:00', totalMarks: 30, passMarks: 10, type: 'Written' },
    { id: 'EX-339', name: 'Monthly Assessment', className: 'Class 9', subject: 'Mathematics', date: examDate(0), time: '15:00', totalMarks: 100, passMarks: 33, type: 'Written' },
    { id: 'EX-338', name: 'Weekly Model Test 07', className: 'Class 10', subject: 'Higher Mathematics', date: examDate(-4), time: '10:00', totalMarks: 50, passMarks: 17, type: 'Written + MCQ' },
    { id: 'EX-337', name: 'Grammar Quiz', className: 'Class 8', subject: 'English', date: examDate(-6), time: '17:00', totalMarks: 25, passMarks: 9, type: 'MCQ' },
  ]
  const results: Database['results'] = {}
  for (const exam of exams.filter((e) => e.date < toISODate(now))) {
    results[exam.id] = Object.fromEntries(
      students.filter((s) => s.className === exam.className).map((s) => [s.id, Math.round(exam.totalMarks * (0.45 + rand() * 0.52))]),
    )
  }

  const iso = (offsetHours: number) => new Date(now.getTime() + offsetHours * 3600_000).toISOString()

  return {
    version: DB_VERSION,
    students,
    transactions,
    exams,
    results,
    notices: [
      { id: 'N-91', title: 'Coaching closed on 16 December (Victory Day)', body: 'All batches will remain closed. Classes resume the next day with the regular routine.', audience: 'All students & guardians', priority: 'high', createdAt: iso(-3), pinned: true, read: false },
      { id: 'N-90', title: 'SSC final model test schedule published', body: 'Six full model tests will run every Friday. Download the routine from the student portal.', audience: 'Class 10', priority: 'high', createdAt: iso(-20), pinned: false, read: false },
      { id: 'N-89', title: 'Tuition fee deadline extended', body: 'Guardians can pay via bKash or Nagad without any late charge until the 15th of this month.', audience: 'All guardians', priority: 'normal', createdAt: iso(-48), pinned: false, read: false },
      { id: 'N-88', title: 'Parent–teacher meeting for HSC batches', body: 'Meeting at the Dhanmondi branch on Saturday, 4 PM. Progress reports will be shared individually.', audience: 'HSC 1st & 2nd Year', priority: 'normal', createdAt: iso(-120), pinned: false, read: true },
      { id: 'N-87', title: 'New lecture sheets available at the front desk', body: 'Physics and Chemistry chapter 5–7 sheets are ready for collection.', audience: 'Class 9 & 10', priority: 'low', createdAt: iso(-200), pinned: false, read: true },
    ],
    attendance: {},
    smsBalance: 420,
    smsCampaigns: [
      { id: 'C-12', title: 'Fee reminder', audience: 'Fee due students', message: 'Dear Guardian, this month’s tuition fee is due.', recipients: 8, credits: 8, sentAt: iso(-5) },
      { id: 'C-11', title: 'Exam notice', audience: 'Class 10', message: 'Weekly Model Test 08 will be held this week.', recipients: 4, credits: 4, sentAt: iso(-52) },
    ],
    smsPurchases: [
      { id: 'SMSP-1042', pack: 'Growth', credits: 5000, amount: 1600, via: 'bKash', date: toISODate(addMonths(now, -2)) },
      { id: 'SMSP-0987', pack: 'Starter', credits: 1000, amount: 350, via: 'Nagad', date: toISODate(addMonths(now, -4)) },
    ],
    liveSessions: [
      { id: 'L-501', title: 'Physics — Wave & Sound', teacher: 'Dr. Mahmudul Hasan', className: 'Class 10', startsAt: iso(-0.7), durationMin: 90, status: 'live', attendees: 118, capacity: 150, record: true, startedAt: iso(-0.7) },
      { id: 'L-502', title: 'Higher Math — Vectors', teacher: 'Sabrina Karim', className: 'HSC 1st Year', startsAt: iso(5), durationMin: 120, status: 'scheduled', attendees: 0, capacity: 120, record: true },
      { id: 'L-503', title: 'Chemistry — Periodic Table', teacher: 'Ashraful Alam', className: 'Class 9', startsAt: iso(28), durationMin: 90, status: 'scheduled', attendees: 0, capacity: 100, record: true },
      { id: 'L-500', title: 'English — Narration', teacher: 'Farzana Haque', className: 'Class 8', startsAt: iso(-6), durationMin: 60, status: 'ended', attendees: 74, capacity: 80, record: true },
    ],
    recordings: [
      ['English — Narration (Direct & Indirect)', 'Farzana Haque', 'Class 8', 3492, 64, 412, true],
      ['Physics — Newton’s Laws of Motion', 'Dr. Mahmudul Hasan', 'Class 10', 5320, 231, 980, true],
      ['Chemistry — Mole Concept', 'Ashraful Alam', 'Class 9', 4325, 187, 756, true],
      ['Higher Math — Trigonometry Part 2', 'Sabrina Karim', 'HSC 1st Year', 6871, 98, 1210, false],
      ['Biology — Cell Division', 'Nadia Islam', 'Class 10', 3918, 146, 688, true],
      ['ICT — Number Systems', 'Tanvir Hossain', 'HSC 2nd Year', 2872, 203, 340, true],
    ].map(([title, teacher, className, durationSec, views, sizeMb, published], i) => ({
      id: `R-${221 - i}`, title: title as string, teacher: teacher as string, className: className as string,
      durationSec: durationSec as number, views: views as number, sizeMb: sizeMb as number, published: published as boolean,
      date: toISODate(addDays(now, -i)), hue: RECORDING_HUES[i % RECORDING_HUES.length],
    })),
    invoices: [1, 2, 3].map((back) => {
      const d = addMonths(now, -back + 1)
      return { id: `INV-${monthKey(d)}`, date: toISODate(d), plan: 'Pro', cycle: 'monthly' as const, amount: 2490 }
    }),
    settings: {
      centerName: 'EduPilot Coaching Center',
      branch: 'Dhanmondi branch',
      adminName: 'Arif Rahman',
      adminRole: 'Administrator',
      phone: '01712 000 111',
      address: 'House 18, Road 7, Dhanmondi, Dhaka 1209',
      plan: 'pro',
      billingCycle: 'monthly',
      feeDueDay: 10,
    },
    regCounter: 160 + NAMES.length,
    notificationsSeenAt: iso(-1),
  }
}
