// Minute-by-minute Abyan prices recorded by the page while it is open, one document per symbol and New York day,
// kept per person in the artifact db (data/users/<id>/lists/ticks) or in this browser when the capability is absent.
import { useEffect, useRef, useState } from 'react'

export type Tick = [number, number] // [epoch ms, price]
type DocSnap = { exists: boolean; data(): Record<string, unknown> | undefined }
type DocRef = { set(v: unknown): Promise<void>; get(): Promise<DocSnap>; onSnapshot(cb: (s: DocSnap) => void, err?: (e: unknown) => void): () => void }
type ColRef = { doc(id: string): DocRef }
type Db = { collection(path: string): ColRef }
type User = { id(): Promise<string> }

const LS = 'trading-room.ticks'
export const nyDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(d)
const key = (symbol: string, day: string) => `${symbol}_${day}`

let colP: Promise<ColRef | null> | null = null
function col(): Promise<ColRef | null> {
  if (colP) return colP
  const bridgeUse = window.claude?.use // the artifact bridge's capability loader, not React's use()
  if (typeof bridgeUse !== 'function') return (colP = Promise.resolve(null))
  colP = Promise.all([bridgeUse('db') as Promise<Db | null>, bridgeUse('user') as Promise<User | null>]).then(async ([db, user]) => {
    if (!db || !user) return null
    const id = await user.id()
    return db.collection(`data/users/${id}/lists/ticks`)
  }).catch(() => null)
  return colP
}

function readLocal(): Record<string, Tick[]> { try { return JSON.parse(localStorage.getItem(LS) || '{}') } catch { return {} } }
function writeLocal(all: Record<string, Tick[]>) {
  // keep only the last three days in the browser
  const days = new Set(Object.keys(all).map((k) => k.split('_')[1]))
  const keep = [...days].sort().slice(-3)
  const pruned: Record<string, Tick[]> = {}
  for (const [k, v] of Object.entries(all)) if (keep.includes(k.split('_')[1])) pruned[k] = v
  try { localStorage.setItem(LS, JSON.stringify(pruned)) } catch { /* full or private */ }
}

const memory = new Map<string, Tick[]>()
const listeners = new Map<string, Set<(t: Tick[]) => void>>()
const notify = (k: string) => listeners.get(k)?.forEach((fn) => fn(memory.get(k) ?? []))
const lastWrite = new Map<string, number>()

export async function recordTick(symbol: string, price: number, at: number) {
  const day = nyDay(new Date(at)); const k = key(symbol, day)
  const cur = memory.get(k) ?? (await loadTicks(symbol, day))
  const last = cur[cur.length - 1]
  if (last && at - last[0] < 55_000) return
  const next = [...cur, [at, price] as Tick]
  memory.set(k, next); notify(k)
  const c = await col()
  if (c) {
    if (Date.now() - (lastWrite.get(k) ?? 0) < 50_000) return
    lastWrite.set(k, Date.now())
    try { await c.doc(k).set({ symbol, day, points: next }) } catch { /* ignore */ }
  } else {
    const all = readLocal(); all[k] = next; writeLocal(all)
  }
}

export async function loadTicks(symbol: string, day: string): Promise<Tick[]> {
  const k = key(symbol, day)
  if (memory.has(k)) return memory.get(k)!
  const c = await col()
  let pts: Tick[] = []
  if (c) {
    try { const s = await c.doc(k).get(); const d = s.exists ? s.data() : undefined; if (d && Array.isArray(d.points)) pts = d.points as Tick[] } catch { /* ignore */ }
  } else pts = readLocal()[k] ?? []
  memory.set(k, pts)
  return pts
}

export function useTicks(symbol: string) {
  const [pts, setPts] = useState<Tick[]>([])
  const day = nyDay()
  useEffect(() => {
    let on = true
    const k = key(symbol, day)
    loadTicks(symbol, day).then((p) => on && setPts(p))
    const fn = (t: Tick[]) => on && setPts(t)
    if (!listeners.has(k)) listeners.set(k, new Set())
    listeners.get(k)!.add(fn)
    return () => { on = false; listeners.get(k)?.delete(fn) }
  }, [symbol, day])
  return pts
}

// Feeds every live price the page sees into the recorder.
export function useTickRecorder(current: { symbol: string; price?: number; at?: number }, others: Record<string, { price: number; at: number }>) {
  const seen = useRef<Record<string, number>>({})
  useEffect(() => {
    const feed = (s: string, p?: number, at?: number) => { if (!s || !p || !at) return; if (seen.current[s] === at) return; seen.current[s] = at; recordTick(s, p, at) }
    feed(current.symbol, current.price, current.at)
    for (const [s, v] of Object.entries(others)) feed(s, v.price, v.at)
  }, [current.symbol, current.price, current.at, others])
}
