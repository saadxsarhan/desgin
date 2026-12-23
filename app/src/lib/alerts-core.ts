// Pure part of the breakout alerts: storage and the firing rule. No React, no toast: testable with node --test.
export type Alert = { symbol: string; level: number; setAt: number; firedAt?: number; firedPrice?: number }
export type Clock = { session: 'pre' | 'regular' | 'after' | 'closed'; minutes: number }
const KEY = 'trading-room.alerts'
export const ARM_FROM_MIN = 585 // 9:45 New York
let cache: Alert[] | null = null
const subs = new Set<() => void>()
export function read(): Alert[] {
  if (cache) return cache
  try { cache = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Alert[] } catch { cache = [] }
  return cache
}
export function write(next: Alert[]) { cache = next; try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage blocked: the in-memory list still works */ } subs.forEach((f) => f()) }
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const setAlert = (symbol: string, level: number, now = Date.now()) => write([...read().filter((a) => a.symbol !== symbol), { symbol, level, setAt: now }])
export const clearAlert = (symbol: string) => write(read().filter((a) => a.symbol !== symbol))
export const armed = (symbol: string) => read().find((x) => x.symbol === symbol && !x.firedAt) ?? null
// Returns the firing record when the live price breaks the armed level inside the allowed window, after storing it; else null.
export function fireIfBroken(symbol: string, price: number | undefined, clock: Clock, now = Date.now()) {
  const a = armed(symbol)
  if (!a || !price) return null
  if (clock.session !== 'regular' || clock.minutes < ARM_FROM_MIN) return null
  if (price < a.level) return null
  write(read().map((x) => (x.symbol === symbol ? { ...x, firedAt: now, firedPrice: price } : x)))
  return { symbol, level: a.level, firedAt: now, firedPrice: price }
}
