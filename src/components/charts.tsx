import { tr } from '../lib/locale'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

/**
 * Small, dependency-free SVG charts. They replace a ~400 KB charting library for the three
 * charts this app draws. Specs follow the house chart rules: 2px lines, a 10% area wash,
 * bars <= 24px with a 4px rounded data-end, hairline solid gridlines, a crosshair tooltip on
 * lines and a per-bar tooltip on bars, keyboard access, and a screen-reader table.
 */

const AXIS_INK = '#5f6673' // --color-muted
const GRID = '#eef0f4'
const SURFACE = '#ffffff'
const PAD = { top: 12, right: 12, bottom: 28, left: 52 }

export interface ChartPoint {
  key: string
  label: string
  [series: string]: number | string
}

/** Round the top of the axis up to a clean number and return evenly spaced ticks. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1]
  const rough = max / count
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? rough
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  // Keep the box inside the chart: flip to the left of the pointer near the right edge.
  const flip = x > width - 180
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-10 min-w-36 rounded-xl border border-line bg-white px-3 py-2.5 text-[13px] shadow-pop"
      style={{ left: flip ? undefined : x + 12, right: flip ? width - x + 12 : undefined, top: Math.max(0, y - 8) }}
    >
      {children}
    </div>
  )
}

function SrTable({ caption, points, series, format }: { caption: string; points: ChartPoint[]; series: { key: string; name: string }[]; format: (v: number) => string }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead><tr><th scope="col">{tr("Month")}</th>{series.map((s) => <th key={s.key} scope="col">{s.name}</th>)}</tr></thead>
      <tbody>
        {points.map((p) => (
          <tr key={p.key}><th scope="row">{p.label}</th>{series.map((s) => <td key={s.key}>{format(Number(p[s.key]))}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

/** Arrow keys move through points; Home/End jump to the ends. Returns the new index. */
function stepIndex(e: KeyboardEvent, index: number | null, length: number): number | null {
  const current = index ?? length - 1
  if (e.key === 'ArrowLeft') return Math.max(0, current - 1)
  if (e.key === 'ArrowRight') return Math.min(length - 1, current + 1)
  if (e.key === 'Home') return 0
  if (e.key === 'End') return length - 1
  return null
}

/* ───────────────────────── Line chart ───────────────────────── */

export interface LineSeries {
  key: string
  name: string
  color: string
  /** Fill a 10% wash under this line (use for the one series the chart is about). */
  area?: boolean
  dashed?: boolean
}

interface LineChartProps {
  data: ChartPoint[]
  series: LineSeries[]
  height?: number
  label: string
  formatValue: (v: number) => string
  formatAxis: (v: number) => string
}

export function LineChart({ data, series, height = 280, label, formatValue, formatAxis }: LineChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const gradientId = useId()

  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const plotH = height - PAD.top - PAD.bottom
  const max = Math.max(0, ...data.flatMap((d) => series.map((s) => Number(d[s.key]))))
  const ticks = niceTicks(max)
  const top = ticks[ticks.length - 1]
  const x = (i: number) => PAD.left + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW)
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH

  const pathFor = (key: string) => data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(Number(d[key])).toFixed(1)}`).join('')

  const pickIndex = (clientX: number, rect: DOMRect) => {
    if (data.length === 0 || plotW === 0) return null
    const ratio = (clientX - rect.left - PAD.left) / plotW
    return Math.max(0, Math.min(data.length - 1, Math.round(ratio * (data.length - 1))))
  }

  const point = active === null ? null : data[active]
  const tipY = point ? Math.min(...series.map((s) => y(Number(point[s.key])))) : 0

  return (
    <div ref={ref} className="relative" style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={tr('{label}. Use the left and right arrow keys to read each month.', { label })}
          tabIndex={0}
          className="block rounded-lg focus-visible:outline-2 focus-visible:outline-brand-500"
          onPointerMove={(e) => setActive(pickIndex(e.clientX, e.currentTarget.getBoundingClientRect()))}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((a) => a ?? data.length - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            const next = stepIndex(e, active, data.length)
            if (next !== null) { e.preventDefault(); setActive(next) }
          }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={series.find((s) => s.area)?.color ?? '#000'} stopOpacity={0.1} />
              <stop offset="100%" stopColor={series.find((s) => s.area)?.color ?? '#000'} stopOpacity={0.02} />
            </linearGradient>
          </defs>

          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
              <text x={PAD.left - 10} y={y(t)} dy="0.32em" textAnchor="end" fontSize={12} fill={AXIS_INK} className="tabular-nums">{formatAxis(t)}</text>
            </g>
          ))}
          {data.map((d, i) => (
            <text key={d.key} x={x(i)} y={height - 8} textAnchor="middle" fontSize={12} fill={AXIS_INK}>{d.label}</text>
          ))}

          {series.filter((s) => s.area).map((s) => (
            <path key={`${s.key}-area`} d={`${pathFor(s.key)}L${x(data.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={`url(#${gradientId})`} />
          ))}
          {series.map((s) => (
            <path key={s.key} d={pathFor(s.key)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 4' : undefined} />
          ))}

          {point && active !== null && (
            <g aria-hidden>
              <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + plotH} stroke="#c9ccd6" strokeWidth={1} />
              {series.map((s) => (
                <circle key={s.key} cx={x(active)} cy={y(Number(point[s.key]))} r={4.5} fill={s.color} stroke={SURFACE} strokeWidth={2} />
              ))}
            </g>
          )}
        </svg>
      )}

      {point && active !== null && (
        <Tooltip x={x(active)} y={tipY} width={width}>
          <p className="mb-1.5 text-xs font-medium text-muted">{point.label}</p>
          {series.map((s) => (
            <p key={s.key} className="flex items-center gap-2">
              <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} aria-hidden />
              <span className="font-semibold text-ink tabular-nums">{formatValue(Number(point[s.key]))}</span>
              <span className="text-muted">{s.name}</span>
            </p>
          ))}
        </Tooltip>
      )}

      <SrTable caption={label} points={data} series={series} format={formatValue} />
    </div>
  )
}

/* ───────────────────────── Column chart ───────────────────────── */

interface ColumnChartProps {
  data: ChartPoint[]
  valueKey: string
  name: string
  color: string
  /** Highlighted column; the rest recede so the selected month stands out. */
  activeKey?: string
  onSelect?: (key: string) => void
  height?: number
  label: string
  formatValue: (v: number) => string
  formatAxis: (v: number) => string
}

const BAR_MAX = 24

export function ColumnChart({ data, valueKey, name, color, activeKey, onSelect, height = 256, label, formatValue, formatAxis }: ColumnChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const columnRefs = useRef<(SVGGElement | null)[]>([])

  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const plotH = height - PAD.top - PAD.bottom
  const values = data.map((d) => Number(d[valueKey]))
  const ticks = niceTicks(Math.max(0, ...values))
  const top = ticks[ticks.length - 1]
  const band = data.length ? plotW / data.length : 0
  const barW = Math.min(BAR_MAX, band * 0.6)
  const cx = (i: number) => PAD.left + band * i + band / 2
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH

  /** Column with a 4px rounded top and a square base on the baseline. */
  const columnPath = (i: number, v: number) => {
    const h = Math.max(0, y(0) - y(v))
    if (h === 0) return ''
    const r = Math.min(4, h, barW / 2)
    const left = cx(i) - barW / 2
    const right = left + barW
    const base = y(0)
    const topY = base - h
    return `M${left},${base}V${topY + r}Q${left},${topY} ${left + r},${topY}H${right - r}Q${right},${topY} ${right},${topY + r}V${base}Z`
  }

  const shown = hover ?? (activeKey ? data.findIndex((d) => d.key === activeKey) : null)

  return (
    <div ref={ref} className="relative" style={{ height }} onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label={label} className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
              <text x={PAD.left - 10} y={y(t)} dy="0.32em" textAnchor="end" fontSize={12} fill={AXIS_INK} className="tabular-nums">{formatAxis(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const v = values[i]
            const isActive = d.key === activeKey
            const isHover = hover === i
            return (
              <g
                key={d.key}
                ref={(el) => { columnRefs.current[i] = el }}
                role={onSelect ? 'button' : undefined}
                tabIndex={onSelect ? 0 : undefined}
                aria-pressed={onSelect ? isActive : undefined}
                aria-label={`${d.label}: ${formatValue(v)}`}
                className={onSelect ? 'cursor-pointer outline-none' : undefined}
                onPointerEnter={() => setHover(i)}
                onFocus={() => { setHover(i); setFocused(i) }}
                onBlur={() => { setHover(null); setFocused(null) }}
                onClick={() => onSelect?.(d.key)}
                onKeyDown={(e) => {
                  if (onSelect && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelect(d.key) }
                  const next = stepIndex(e, i, data.length)
                  if (next !== null) {
                    e.preventDefault()
                    columnRefs.current[next]?.focus()
                  }
                }}
              >
                {/* The whole column band is the hit target, not just the painted bar. */}
                <rect x={cx(i) - band / 2} y={PAD.top} width={band} height={plotH} fill={isHover ? '#f5f6fa' : 'transparent'} rx={6} />
                <path d={columnPath(i, v)} fill={color} opacity={activeKey && !isActive ? 0.35 : 1} />
                {focused === i && <rect x={cx(i) - band / 2 + 1} y={PAD.top + 1} width={band - 2} height={plotH - 2} rx={6} fill="none" stroke="#6366f1" strokeWidth={2} />}
                <text x={cx(i)} y={height - 8} textAnchor="middle" fontSize={12} fill={isActive ? '#111827' : AXIS_INK} fontWeight={isActive ? 600 : 400}>{d.label}</text>
              </g>
            )
          })}
        </svg>
      )}

      {shown !== null && shown >= 0 && width > 0 && (
        <Tooltip x={cx(shown)} y={y(values[shown]) - 44} width={width}>
          <p className="flex items-baseline gap-2">
            <span className="font-semibold text-ink tabular-nums">{formatValue(values[shown])}</span>
            <span className="text-xs text-muted">{data[shown].label}</span>
          </p>
          {onSelect && data[shown].key !== activeKey && <p className="mt-0.5 text-xs text-muted">{tr("Click to open this month")}</p>}
        </Tooltip>
      )}

      <SrTable caption={label} points={data} series={[{ key: valueKey, name }]} format={formatValue} />
    </div>
  )
}

/* ───────────────────────── Ranked bars ───────────────────────── */

/** Horizontal bars, largest first, each labelled with its value. Plain HTML; no hover needed. */
export function RankedBars({ items, color, label, unit }: { items: { name: string; value: number }[]; color: string; label: string; unit: string }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  const sorted = [...items].sort((a, b) => b.value - a.value)
  return (
    <ul aria-label={label} className="space-y-3">
      {sorted.map((item) => (
        <li key={item.name} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3 text-[13px]">
          <span className="truncate text-ink-soft">{item.name}</span>
          <span className="h-2.5 overflow-hidden rounded-r bg-gray-100" aria-hidden>
            <span className="block h-full rounded-r" style={{ width: `${(item.value / max) * 100}%`, background: color }} />
          </span>
          <span className="text-right font-semibold tabular-nums">
            {item.value}<span className="sr-only"> {unit}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
