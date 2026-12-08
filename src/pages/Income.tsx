import { TrendingUp } from 'lucide-react'
import { Ledger } from '../components/Ledger'
import { INCOME_CATEGORIES } from '../data/constants'
import { tr } from '../lib/locale'

export default function Income() {
  return (
    <Ledger
      kind="income"
      title={tr("Income")}
      description={tr("Every taka that comes in. Tuition and admission fees appear here automatically.")}
      categories={INCOME_CATEGORIES}
      icon={TrendingUp}
    />
  )
}
