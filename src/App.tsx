import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
import NotFound from './pages/NotFound'
import { ErrorBoundary } from './components/ErrorBoundary'
import { tr } from './lib/locale'
import { CloudOnly, FullPageSpinner, PublicOnly, RequireCenter, RequirePage, SignedIn } from './pages/auth/guards'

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
// Sign-in screens: only loaded when EduPilot is connected to the cloud.
const Login = lazy(() => import('./pages/auth/Login'))
const Signup = lazy(() => import('./pages/auth/Signup'))
const ForgotPassword = lazy(() => import('./pages/auth/PasswordReset').then((m) => ({ default: m.ForgotPassword })))
const ResetPassword = lazy(() => import('./pages/auth/PasswordReset').then((m) => ({ default: m.ResetPassword })))
const CreateCenter = lazy(() => import('./pages/auth/CenterSetup').then((m) => ({ default: m.CreateCenter })))
const AcceptInvite = lazy(() => import('./pages/auth/CenterSetup').then((m) => ({ default: m.AcceptInvite })))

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
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label={tr("Loading page")}>
      <div className="h-3 w-32 rounded bg-gray-200" />
      <div className="h-7 w-64 rounded bg-gray-200" />
      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-32 rounded-2xl bg-white" />)}
      </div>
      <div className="h-80 rounded-2xl bg-white" />
    </div>
  )
}

/** Dev and e2e test builds only: a page that always throws, to check the crash screen. */
function CrashTest(): ReactNode {
  throw new Error('Crash test page')
}

/** Keyed by path, so moving to another page clears a crash on the previous one. */
function PageBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <ErrorBoundary key={pathname} scope="page">{children}</ErrorBoundary>
}

const screen = (node: ReactNode) => <Suspense fallback={<FullPageSpinner />}>{node}</Suspense>

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<PublicOnly>{screen(<Login />)}</PublicOnly>} />
      <Route path="/signup" element={<PublicOnly>{screen(<Signup />)}</PublicOnly>} />
      <Route path="/forgot-password" element={<PublicOnly>{screen(<ForgotPassword />)}</PublicOnly>} />
      <Route path="/reset-password" element={<CloudOnly>{screen(<ResetPassword />)}</CloudOnly>} />
      <Route path="/create-center" element={<SignedIn>{screen(<CreateCenter />)}</SignedIn>} />
      <Route path="/invite/:token" element={<SignedIn>{screen(<AcceptInvite />)}</SignedIn>} />
      <Route element={<RequireCenter><AppLayout /></RequireCenter>}>
        {ROUTES.map(({ path, Component }) => (
          <Route key={path} path={path} element={<PageBoundary><RequirePage path={path}><Suspense fallback={<PageSkeleton />}><Component /></Suspense></RequirePage></PageBoundary>} />
        ))}
        {(import.meta.env.DEV || import.meta.env.MODE.startsWith('e2e')) && <Route path="/__crash" element={<PageBoundary><CrashTest /></PageBoundary>} />}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
