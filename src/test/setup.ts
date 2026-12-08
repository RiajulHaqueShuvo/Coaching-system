/**
 * The store reads localStorage and listens on window. Tests run in plain Node, so give it a
 * minimal in-memory version of both instead of pulling in a whole browser emulator.
 */
const memory = new Map<string, string>()

const localStorageStub: Storage = {
  get length() { return memory.size },
  clear: () => memory.clear(),
  getItem: (key) => memory.get(key) ?? null,
  key: (index) => [...memory.keys()][index] ?? null,
  removeItem: (key) => { memory.delete(key) },
  setItem: (key, value) => { memory.set(key, String(value)) },
}

Object.assign(globalThis, {
  localStorage: localStorageStub,
  window: Object.assign(globalThis, {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  }),
})
