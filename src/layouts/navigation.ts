import {
  ChartColumn, ClipboardCheck, CreditCard, LayoutGrid, Megaphone, MessageSquare, MonitorPlay,
  Receipt, Send, TrendingUp, UserPlus, Users, Video, Wallet, type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  /** English label; translated at render. */
  label: string
  icon: LucideIcon
}

/** Order matches the Figma sidebar exactly. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid },
  { to: '/admission', label: 'Admission', icon: UserPlus },
  { to: '/students', label: 'Student Management', icon: Users },
  { to: '/fee', label: 'Fee', icon: Wallet },
  { to: '/exams', label: 'Create Exam', icon: ChartColumn },
  { to: '/attendance', label: 'Student Attendance', icon: ClipboardCheck },
  { to: '/income', label: 'Income', icon: TrendingUp },
  { to: '/expense', label: 'Expense', icon: Receipt },
  { to: '/sms', label: 'SMS', icon: MessageSquare },
  { to: '/sms-buy', label: 'SMS Buy', icon: Send },
  { to: '/notice', label: 'Notice', icon: Megaphone },
  { to: '/live-class', label: 'Live Class Controller', icon: MonitorPlay },
  { to: '/live-record', label: 'Live Record Controller', icon: Video },
  { to: '/subscription', label: 'Subscription', icon: CreditCard },
]
