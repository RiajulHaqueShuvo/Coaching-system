/** Domain model for the whole app. Dates are ISO strings: "YYYY-MM-DD", or full ISO for timestamps. */

export type FeeStatus = 'paid' | 'due' | 'partial' | 'overdue'
export type Gender = 'male' | 'female' | 'other'
export type PaymentMethod = 'bKash' | 'Nagad' | 'Cash' | 'Bank'
export type AttendanceMark = 'present' | 'absent' | 'late'

export interface Student {
  id: string
  name: string
  photo?: string
  className: string
  subjects: string[]
  classTime: string
  school: string
  dateOfBirth: string
  gender: Gender
  religion: string
  bloodGroup: string
  phone: string
  whatsapp: string
  presentAddress: string
  permanentAddress: string
  guardianName: string
  guardianPhone1: string
  guardianPhone2: string
  admissionFee: number
  monthlyFee: number
  admissionDate: string
  referredBy: string
  course: string
  courseClass: string
  active: boolean
  /** Attendance % carried over from before this system was used; absent for students admitted here. */
  attendanceBase?: number
}

export interface Transaction {
  id: string
  kind: 'income' | 'expense'
  title: string
  category: string
  method: PaymentMethod
  amount: number
  date: string
  by: string
  studentId?: string
  /** For tuition payments: the month being paid for, "YYYY-MM". */
  forMonth?: string
  txnId?: string
}

export interface Exam {
  id: string
  name: string
  className: string
  subject: string
  date: string
  time: string
  totalMarks: number
  passMarks: number
  type: string
}

export interface Notice {
  id: string
  title: string
  body: string
  audience: string
  priority: 'high' | 'normal' | 'low'
  createdAt: string
  pinned: boolean
  read: boolean
}

export interface SmsCampaign {
  id: string
  title: string
  audience: string
  message: string
  recipients: number
  credits: number
  sentAt: string
}

export interface SmsPurchase {
  id: string
  pack: string
  credits: number
  amount: number
  via: string
  date: string
}

export interface LiveSession {
  id: string
  title: string
  teacher: string
  className: string
  startsAt: string
  durationMin: number
  status: 'live' | 'scheduled' | 'ended'
  attendees: number
  capacity: number
  record: boolean
  startedAt?: string
}

export interface Recording {
  id: string
  title: string
  teacher: string
  className: string
  durationSec: number
  views: number
  date: string
  sizeMb: number
  published: boolean
  hue: string
}

export interface Invoice {
  id: string
  date: string
  plan: string
  cycle: 'monthly' | 'annual'
  amount: number
}

export interface Settings {
  centerName: string
  branch: string
  adminName: string
  adminRole: string
  phone: string
  address: string
  plan: 'basic' | 'pro' | 'premium'
  billingCycle: 'monthly' | 'annual'
  /** Day of month after which unpaid tuition counts as overdue. */
  feeDueDay: number
}

export interface Database {
  version: number
  students: Student[]
  transactions: Transaction[]
  exams: Exam[]
  /** examId → studentId → marks obtained */
  results: Record<string, Record<string, number>>
  notices: Notice[]
  /** "YYYY-MM-DD|Class" → studentId → mark */
  attendance: Record<string, Record<string, AttendanceMark>>
  smsBalance: number
  smsCampaigns: SmsCampaign[]
  smsPurchases: SmsPurchase[]
  liveSessions: LiveSession[]
  recordings: Recording[]
  invoices: Invoice[]
  settings: Settings
  regCounter: number
  /** Timestamps the admin dismissed notifications at. */
  notificationsSeenAt: string
}
