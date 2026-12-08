import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { cn } from '../lib/utils'
import { tr } from '../lib/locale'

interface MultiSelectProps {
  id?: string
  options: string[]
  value: string[]
  onChange: (next: string[]) => void
  onBlur?: () => void
  placeholder?: string
  invalid?: boolean
}

/** Chip-style multi-select (Figma "Subject" field) with full keyboard support. */
export function MultiSelect({ id, options, value, onChange, onBlur, placeholder = 'Select…', invalid }: MultiSelectProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
        onBlur?.()
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open, onBlur])

  const toggle = (option: string) =>
    onChange(value.includes(option) ? value.filter((v) => v !== option) : [...value, option])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) setOpen(true)
      else setActiveIndex((i) => (i + 1) % options.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => (i - 1 + options.length) % options.length)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (open) toggle(options[activeIndex])
      else setOpen(true)
    } else if (e.key === 'Escape') {
      setOpen(false)
    } else if (e.key === 'Backspace' && value.length) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <div
        id={id}
        role="combobox"
        aria-labelledby={`${id}-label`}
        tabIndex={0}
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        aria-invalid={invalid || undefined}
        aria-activedescendant={open ? `${listId}-${activeIndex}` : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKeyDown}
        className={cn(
          'input flex h-auto min-h-11 cursor-pointer flex-wrap items-center gap-1.5 py-1.5 pr-10',
          open && 'border-brand-500 ring-4 ring-brand-500/12',
        )}
      >
        {value.length === 0 && <span className="text-subtle">{placeholder}</span>}
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md bg-brand-50 py-1 pr-1 pl-2 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">
            {tr(v)}
            <button
              type="button"
              aria-label={tr('Remove {name}', { name: tr(v) })}
              onClick={(e) => {
                e.stopPropagation()
                toggle(v)
              }}
              className="rounded p-0.5 hover:bg-brand-100"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <ChevronDown className={cn('pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </div>

      {open && (
        <ul id={listId} role="listbox" aria-multiselectable="true" className="absolute z-20 mt-1.5 max-h-64 w-full animate-slide-up overflow-auto rounded-xl border border-line bg-white p-1.5 shadow-pop scrollbar-thin">
          {options.map((option, index) => {
            const selected = value.includes(option)
            return (
              <li
                key={option}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => toggle(option)}
                className={cn(
                  'flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm',
                  index === activeIndex && 'bg-gray-50',
                  selected ? 'font-semibold text-brand-700' : 'text-ink-soft',
                )}
              >
                {tr(option)}
                {selected && <Check className="size-4 text-brand-600" aria-hidden />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
