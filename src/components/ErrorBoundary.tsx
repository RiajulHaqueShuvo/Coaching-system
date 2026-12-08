import { Component, useState, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Check, Copy, Home, RefreshCw, RotateCcw } from 'lucide-react'
import { tr } from '../lib/locale'
import { Button } from './ui'

interface Props {
  children: ReactNode
  /** "page" keeps the sidebar usable and offers a retry; "app" is the last-resort full screen. */
  scope: 'page' | 'app'
}

interface State {
  error: Error | null
}

/** After a new deploy, an open tab can ask for a page chunk that no longer exists. A reload fixes it. */
const isStaleChunk = (error: Error) =>
  /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i.test(`${error.name} ${error.message}`)

/**
 * Catches render errors so one broken screen never blanks the whole app.
 * Data lives in localStorage, so a crash never loses anything the user saved; the screen says so.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Kept in the console for support; a backend error reporter (e.g. Sentry) plugs in here in phase 2.
    console.error('[EduPilot] Screen crashed', error, info.componentStack)
  }

  reset = () => this.setState({ error: null })

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return <CrashScreen error={error} scope={this.props.scope} onRetry={this.reset} />
  }
}

function CrashScreen({ error, scope, onRetry }: { error: Error; scope: Props['scope']; onRetry: () => void }) {
  const [copied, setCopied] = useState(false)
  const stale = isStaleChunk(error)
  const details = `${error.name}: ${error.message}\n${location.pathname}\n${new Date().toISOString()}\n${navigator.userAgent}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(details)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const reload = () => location.reload()
  const home = () => location.assign('/')

  return (
    <div role="alert" className={scope === 'app' ? 'grid min-h-dvh place-items-center bg-canvas p-6' : 'grid place-items-center py-16'}>
      <div className="card w-full max-w-md p-7 text-center sm:p-8">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <AlertTriangle className="size-7" aria-hidden />
        </span>
        <h1 className="mt-5 text-lg font-bold text-ink">
          {stale ? tr('A new version is available') : tr('Something went wrong')}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {stale
            ? tr('EduPilot was updated while this tab was open. Reload to get the latest version.')
            : tr('This page hit an unexpected error. Your data is safe — nothing you saved has been lost.')}
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {stale || scope === 'app' ? (
            <Button icon={RefreshCw} onClick={reload}>{tr('Reload app')}</Button>
          ) : (
            <Button icon={RotateCcw} onClick={onRetry}>{tr('Try again')}</Button>
          )}
          <Button variant="secondary" icon={Home} onClick={home}>{tr('Back to dashboard')}</Button>
        </div>

        {!stale && (
          <details className="mt-6 text-left">
            <summary className="cursor-pointer text-xs font-semibold text-muted hover:text-ink">{tr('Technical details')}</summary>
            <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-gray-50 p-3 text-[11px] whitespace-pre-wrap text-ink-soft">{details}</pre>
            <button type="button" onClick={copy} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700">
              {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
              {copied ? tr('Error details copied') : tr('Copy error details')}
            </button>
          </details>
        )}
      </div>
    </div>
  )
}
