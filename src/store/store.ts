import { useSyncExternalStore } from 'react'
import { DB_VERSION, createSeed } from './seed'
import type { Database } from './types'

/**
 * Tiny persistent store. Everything lives in one object, saved to localStorage after each change.
 * When a real backend arrives, keep the `actions.ts` API and change these functions to call it.
 */

const STORAGE_KEY = 'edupilot.db'
type Listener = () => void

function load(): Database {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Database
      if (parsed.version === DB_VERSION) return parsed
    }
  } catch (error) {
    console.warn('EduPilot: saved data could not be read, starting with demo data', error)
  }
  return createSeed()
}

let state: Database = load()
const listeners = new Set<Listener>()
let saveTimer: number | undefined

function persist() {
  // Batch rapid updates (typing, toggles) into one write.
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch (error) {
      console.error('EduPilot: could not save data (storage full?)', error)
      window.dispatchEvent(new CustomEvent('edupilot:storage-error'))
    }
  }, 150)
}

export function getState(): Database {
  return state
}

// Dev and end-to-end tests read the live store to check money totals exactly, not just what the screen shows.
if (import.meta.env.DEV || import.meta.env.MODE.startsWith('e2e')) (window as unknown as { __edupilotDB: () => Database }).__edupilotDB = getState

export function setState(updater: (db: Database) => Database): void {
  state = updater(state)
  persist()
  listeners.forEach((l) => l())
}

export function replaceState(next: Database): void {
  setState(() => next)
}

export function resetToDemoData(): void {
  setState(() => createSeed())
}

function subscribe(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Keep several open tabs in sync.
window.addEventListener('storage', (e) => {
  if (e.key !== STORAGE_KEY || !e.newValue) return
  try {
    state = JSON.parse(e.newValue)
    listeners.forEach((l) => l())
  } catch {
    /* ignore a half-written value from another tab; the next write will fix it */
  }
})

/** Subscribe to a slice of the database. Select whole slices (not new objects) so renders stay cheap. */
export function useDB<T>(selector: (db: Database) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state))
}

export function exportBackup(): string {
  return JSON.stringify(state, null, 2)
}

export function importBackup(json: string): void {
  const parsed = JSON.parse(json) as Database
  if (!parsed || parsed.version !== DB_VERSION || !Array.isArray(parsed.students)) {
    throw new Error('This file is not an EduPilot backup')
  }
  replaceState(parsed)
}
