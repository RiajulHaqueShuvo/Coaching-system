import {
  ChartColumn, ClipboardCheck, CreditCard, LayoutGrid, Megaphone, MessageSquare, MonitorPlay,
  Receipt, Send, TrendingUp, UserPlus, Users, Video, Wallet, type LucideIcon,
} from 'lucide-react'
import type { TranslationKey } from '../lib/i18n'

export interface NavItem {
  to: string
  labelKey: TranslationKey
  icon: LucideIcon
}

/** Order matches the Figma sidebar exactly. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'dashboard', icon: LayoutGrid },
  { to: '/admission', labelKey: 'admission', icon: UserPlus },
  { to: '/students', labelKey: 'students', icon: Users },
  { to: '/fee', labelKey: 'fee', icon: Wallet },
  { to: '/exams', labelKey: 'exam', icon: ChartColumn },
  { to: '/attendance', labelKey: 'attendance', icon: ClipboardCheck },
  { to: '/income', labelKey: 'income', icon: TrendingUp },
  { to: '/expense', labelKey: 'expense', icon: Receipt },
  { to: '/sms', labelKey: 'sms', icon: MessageSquare },
  { to: '/sms-buy', labelKey: 'smsBuy', icon: Send },
  { to: '/notice', labelKey: 'notice', icon: Megaphone },
  { to: '/live-class', labelKey: 'liveClass', icon: MonitorPlay },
  { to: '/live-record', labelKey: 'liveRecord', icon: Video },
  { to: '/subscription', labelKey: 'subscription', icon: CreditCard },
]
