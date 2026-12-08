import { TrendingDown } from 'lucide-react'
import { Ledger } from '../components/Ledger'
import { EXPENSE_CATEGORIES } from '../data/constants'

export default function Expense() {
  return (
    <Ledger
      kind="expense"
      title="Expense"
      description="Track salaries, rent, utilities and day-to-day running costs."
      categories={EXPENSE_CATEGORIES}
      icon={TrendingDown}
    />
  )
}
