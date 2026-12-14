import { useEffect, useState } from 'react'

export type Stock = {
  s: string; n: string; px: number; pc: number; chg: number; ma20: number; ma50: number; rsi: number | null; atr: number | null
  hi52: number | null; lo52: number | null; hi3m: number; lo3m: number; from3m: number; avgv: number; dv: number; lo20: number; hi20: number
  setups: string[]; cur: string
}
export type Bar = { d: string; o: number; h: number; l: number; c: number; v: number }
export type Universe = { meta: { built_at: string; count: number; source: string }; stocks: Stock[] }

export const setupName: Record<string, string> = {
  breakout20: 'اختراق قمة 20 يوماً',
  reclaim20: 'استعاد متوسط 20 يوماً',
  oversold: 'تشبع بيعي',
  oversold_bounce: 'ارتداد من التشبع',
  bull_flag: 'علم صاعد',
}

let universeP: Promise<Universe> | null = null
let barsP: Promise<Record<string, Bar[]>> | null = null
export const loadUniverse = () => (universeP ??= fetch('./data/universe.json').then((r) => r.json()))
export const loadBars = () => (barsP ??= fetch('./data/bars.json').then((r) => r.json()))

export function useUniverse() {
  const [u, setU] = useState<Universe | null>(null)
  useEffect(() => { loadUniverse().then(setU).catch(() => setU({ meta: { built_at: '', count: 0, source: '' }, stocks: [] })) }, [])
  return u
}
export function useBars(symbol: string) {
  const [b, setB] = useState<Bar[] | null | undefined>(undefined)
  useEffect(() => { let on = true; setB(undefined); loadBars().then((all) => on && setB(all[symbol] ?? null)).catch(() => on && setB(null)); return () => { on = false } }, [symbol])
  return b
}

// Routing on the hash: #sym-AAPL. Plain names only, as the artifact viewer allows.
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 6)
export function useSymbolRoute(fallback = 'NVDA') {
  const read = () => { if (location.hash === '#radar') return 'radar'; if (location.hash === '#journal') return 'journal'; const m = location.hash.match(/^#sym-([A-Za-z0-9-]{1,6})$/); return m ? clean(m[1]) : fallback }
  const [sym, setSym] = useState(read)
  useEffect(() => { const on = () => setSym(read()); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on) }, [])
  const go = (s: string) => { if (s === 'radar' || s === 'journal') { location.hash = s; setSym(s); window.scrollTo(0, 0); return } const c = clean(s); if (!c) return; location.hash = c === fallback ? '' : `sym-${c}`; setSym(c); window.scrollTo(0, 0) }
  return [sym, go] as const
}

export function searchStocks(stocks: Stock[], q: string, limit = 8): Stock[] {
  const t = q.trim().toLowerCase()
  if (!t) return stocks.slice(0, limit)
  const starts = stocks.filter((s) => s.s.toLowerCase().startsWith(t))
  const names = stocks.filter((s) => !starts.includes(s) && (s.n.toLowerCase().includes(t) || s.s.toLowerCase().includes(t)))
  return [...starts, ...names].slice(0, limit)
}
