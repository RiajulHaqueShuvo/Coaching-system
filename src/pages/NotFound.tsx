import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { tr } from '../lib/locale'

export default function NotFound() {
  return (
    <div className="card flex flex-col items-center px-6 py-20 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand-600"><Compass className="size-7" /></span>
      <h1 className="mt-5 text-xl font-bold">{tr("Page not found")}</h1>
      <p className="mt-1 text-sm text-muted">{tr("The page you’re looking for doesn’t exist or was moved.")}</p>
      <Link to="/" className="mt-6 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-brand hover:bg-brand-700">{tr("Back to dashboard")}</Link>
    </div>
  )
}
