import type { FeeStatus } from '../store/types'

export const CLASSES = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'HSC 1st Year', 'HSC 2nd Year']
export const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Higher Mathematics', 'Biology', 'English', 'Bangla', 'ICT']
export const CLASS_TIMES = ['08:00 AM – 10:00 AM', '10:00 AM – 12:00 PM', '02:00 PM – 04:00 PM', '04:00 PM – 06:00 PM', '06:00 PM – 08:00 PM']
export const RELIGIONS = ['Islam', 'Hinduism', 'Buddhism', 'Christianity', 'Other']
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
export const COURSES = ['SSC 2026 Science Full Course', 'SSC 2026 Commerce Full Course', 'HSC 2027 Science Full Course', 'Class 8 Foundation', 'Admission Test Crash Course']
export const COURSE_CLASSES = ['Class 6 – General', 'Class 7 – General', 'Class 8 – General', 'Class 9 – Science', 'Class 10 – Science', 'Class 10 – Commerce', 'HSC – Science']
export const REFERRAL_SOURCES = ['Existing student', 'Facebook Page', 'Friend / Family', 'Leaflet', 'Walk-in', 'Other']
export const PAYMENT_METHODS = ['bKash', 'Nagad', 'Cash', 'Bank'] as const

export const INCOME_CATEGORIES = ['Tuition fee', 'Admission fee', 'Exam fee', 'Materials', 'Other']
export const EXPENSE_CATEGORIES = ['Salary', 'Rent', 'Utilities', 'Printing', 'Marketing', 'Supplies', 'Other']

export const FEE_STATUS_META: Record<FeeStatus, { label: string; tone: 'green' | 'amber' | 'red' | 'violet' }> = {
  paid: { label: 'Paid', tone: 'green' },
  due: { label: 'Due', tone: 'amber' },
  partial: { label: 'Partial', tone: 'violet' },
  overdue: { label: 'Overdue', tone: 'red' },
}

export const CLASS_COLORS: Record<string, string> = {
  'Class 6': '#c7d2fe', 'Class 7': '#a5b4fc', 'Class 8': '#818cf8', 'Class 9': '#6366f1',
  'Class 10': '#4f46e5', 'HSC 1st Year': '#4338ca', 'HSC 2nd Year': '#312e81',
}

export const RECORDING_HUES = [
  'from-sky-500 to-indigo-600', 'from-indigo-500 to-violet-600', 'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600', 'from-rose-500 to-pink-600', 'from-fuchsia-500 to-purple-600',
]

export const PLANS = [
  { id: 'basic', name: 'Basic', monthly: 990, studentLimit: 200, liveHours: 0, staff: 3, features: ['Up to 200 students', 'Admission & fee management', 'Attendance', 'Email support'] },
  { id: 'pro', name: 'Pro', monthly: 2490, studentLimit: 1500, liveHours: 50, staff: 10, features: ['Up to 1,500 students', 'Everything in Basic', 'Exams & results', 'Live classes (50 hrs/mo)', 'Priority support'] },
  { id: 'premium', name: 'Premium', monthly: 4990, studentLimit: Infinity, liveHours: Infinity, staff: Infinity, features: ['Unlimited students', 'Everything in Pro', 'Unlimited live classes', 'Multi-branch', 'Dedicated manager'] },
] as const

/** Two months free on annual billing. */
export const ANNUAL_MONTHS_CHARGED = 10

export const SMS_PACKAGES = [
  { id: 'starter', name: 'Starter', credits: 1000, price: 350, perks: ['Masking: EduPilot', 'Valid 6 months'] },
  { id: 'growth', name: 'Growth', credits: 5000, price: 1600, popular: true, perks: ['Masking: your brand name', 'Valid 12 months', 'Delivery reports'] },
  { id: 'scale', name: 'Scale', credits: 15000, price: 4350, perks: ['Masking: your brand name', 'Never expires', 'Priority route'] },
  { id: 'enterprise', name: 'Enterprise', credits: 50000, price: 13500, perks: ['Dedicated route', 'Never expires', 'API access'] },
]
