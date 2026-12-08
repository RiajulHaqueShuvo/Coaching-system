import { TrendingDown } from 'lucide-react'
import { Ledger } from '../components/Ledger'
import { EXPENSE_CATEGORIES } from '../data/constants'
import { tr } from '../lib/locale'

export default function Expense() {
  return (
    <Ledger
      kind="expense"
      title={tr("Expense")}
      description={tr("Track salaries, rent, utilities and day-to-day running costs.")}
      categories={EXPENSE_CATEGORIES}
      icon={TrendingDown}
    />
  )
}
