import { TrendingUp } from 'lucide-react'
import { Ledger } from '../components/Ledger'
import { INCOME_CATEGORIES } from '../data/constants'

export default function Income() {
  return (
    <Ledger
      kind="income"
      title="Income"
      description="Every taka that comes in. Tuition and admission fees appear here automatically."
      categories={INCOME_CATEGORIES}
      icon={TrendingUp}
    />
  )
}
