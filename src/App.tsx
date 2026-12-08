import { lazy, Suspense, type ComponentType } from 'react'
import { Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
import NotFound from './pages/NotFound'

// Each screen is its own chunk so the first load only ships what the admin opens.
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Admission = lazy(() => import('./pages/admission/AdmissionPage'))
const Students = lazy(() => import('./pages/Students'))
const Fee = lazy(() => import('./pages/Fee'))
const Exams = lazy(() => import('./pages/Exams'))
const Attendance = lazy(() => import('./pages/Attendance'))
const Income = lazy(() => import('./pages/Income'))
const Expense = lazy(() => import('./pages/Expense'))
const Sms = lazy(() => import('./pages/Sms'))
const SmsBuy = lazy(() => import('./pages/SmsBuy'))
const Notice = lazy(() => import('./pages/Notice'))
const LiveClass = lazy(() => import('./pages/LiveClass'))
const LiveRecord = lazy(() => import('./pages/LiveRecord'))
const Subscription = lazy(() => import('./pages/Subscription'))
const SettingsPage = lazy(() => import('./pages/Settings'))

const ROUTES: { path: string; Component: ComponentType }[] = [
  { path: '/', Component: Dashboard },
  { path: '/admission', Component: Admission },
  { path: '/students', Component: Students },
  { path: '/fee', Component: Fee },
  { path: '/exams', Component: Exams },
  { path: '/attendance', Component: Attendance },
  { path: '/income', Component: Income },
  { path: '/expense', Component: Expense },
  { path: '/sms', Component: Sms },
  { path: '/sms-buy', Component: SmsBuy },
  { path: '/notice', Component: Notice },
  { path: '/live-class', Component: LiveClass },
  { path: '/live-record', Component: LiveRecord },
  { path: '/subscription', Component: Subscription },
  { path: '/settings', Component: SettingsPage },
]

function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading page">
      <div className="h-3 w-32 rounded bg-gray-200" />
      <div className="h-7 w-64 rounded bg-gray-200" />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-32 rounded-2xl bg-white" />)}
      </div>
      <div className="h-80 rounded-2xl bg-white" />
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        {ROUTES.map(({ path, Component }) => (
          <Route key={path} path={path} element={<Suspense fallback={<PageSkeleton />}><Component /></Suspense>} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
