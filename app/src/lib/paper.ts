// Internal paper book: no broker. Trades are kept per person in the artifact's db (private path data/users/<id>),
// or in this browser's localStorage when the page runs without the capability. Prices come from the Abyan watch.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { nyNow } from './market'

export type PaperTrade = {
  id: string; symbol: string; qty: number; entry: number; stop: number; target: number
  openedAt: number; day: string; status: 'open' | 'closed'; flagged?: string
  closedAt?: number; exit?: number; reason?: 'stop' | 'target' | 'flat' | 'manual' | 'late'
  source?: 'auto' | 'manual'; pt?: number; ps?: number; note?: string
}
export type PaperSettings = { startCash: number; since: number }
export type PaperState = { ready: boolean; backend: 'db' | 'local' | 'none'; settings: PaperSettings | null; trades: PaperTrade[] }

type DocSnap = { exists: boolean; id: string; data(): Record<string, unknown> | undefined; metadata?: { fromCache?: boolean } }
type ColSnap = { docs: DocSnap[]; metadata?: { fromCache?: boolean } }
type DocRef = { set(v: unknown): Promise<void>; delete(): Promise<void>; get(): Promise<DocSnap> }
type ColRef = { doc(id: string): DocRef; onSnapshot(cb: (s: ColSnap) => void, err?: (e: unknown) => void): () => void }
type Db = { collection(path: string): ColRef }
type User = { id(): Promise<string> }

const LS = 'trading-room.paper'
const nyDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
export const r2 = (x: number) => Math.round(x * 100) / 100

function readLocal(): { settings: PaperSettings | null; trades: PaperTrade[] } {
  try { const s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s && Array.isArray(s.trades)) return s } catch { /* ignore */ }
  return { settings: null, trades: [] }
}
function writeLocal(v: { settings: PaperSettings | null; trades: PaperTrade[] }) { try { localStorage.setItem(LS, JSON.stringify(v)) } catch { /* private mode */ } }

export function usePaperStore() {
  const [state, setState] = useState<PaperState>({ ready: false, backend: 'none', settings: null, trades: [] })
  const col = useRef<ColRef | null>(null)
  useEffect(() => {
    let on = true
    let unsub: (() => void) | null = null
    const use = window.claude?.use
    const fallback = () => { if (!on) return; const l = readLocal(); setState({ ready: true, backend: 'local', ...l }) }
    const timer = window.setTimeout(fallback, 10_000)
    if (typeof use !== 'function') { window.clearTimeout(timer); fallback(); return }
    Promise.all([use('db') as Promise<Db | null>, use('user') as Promise<User | null>]).then(async ([db, user]) => {
      if (!on) return
      if (!db || !user) { window.clearTimeout(timer); fallback(); return }
      const id = await user.id()
      const c = db.collection(`data/users/${id}`)
      col.current = c
      unsub = c.onSnapshot((snap) => {
        if (!on) return
        window.clearTimeout(timer)
        let settings: PaperSettings | null = null
        const trades: PaperTrade[] = []
        for (const d of snap.docs) {
          const v = d.data() ?? {}
          if (d.id === 'settings') settings = { startCash: Number(v.startCash) || 0, since: Number(v.since) || 0 }
          else if (d.id.startsWith('t_')) trades.push({ ...(v as PaperTrade), id: d.id })
        }
        trades.sort((a, b) => b.openedAt - a.openedAt)
        setState({ ready: true, backend: 'db', settings, trades })
      }, () => { window.clearTimeout(timer); fallback() })
    }).catch(() => { window.clearTimeout(timer); fallback() })
    return () => { on = false; window.clearTimeout(timer); unsub?.() }
  }, [])

  const save = async (settings: PaperSettings | null, trades: PaperTrade[], changed: PaperTrade[], removed: string[] = []) => {
    if (state.backend === 'db' && col.current) {
      if (settings) await col.current.doc('settings').set(settings)
      for (const t of changed) await col.current.doc(t.id).set(t)
      for (const id of removed) await col.current.doc(id).delete()
    } else {
      writeLocal({ settings, trades })
      setState((s) => ({ ...s, settings, trades }))
    }
  }

  const api = useMemo(() => ({
    reset: async (startCash: number) => {
      const settings = { startCash, since: Date.now() }
      await save(settings, [], [], state.trades.map((t) => t.id))
    },
    open: async (t: Omit<PaperTrade, 'id' | 'openedAt' | 'day' | 'status'>, defaultCash: number) => {
      const trade: PaperTrade = { ...t, id: `t_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, openedAt: Date.now(), day: nyDay(), status: 'open' }
      const settings = state.settings ?? { startCash: defaultCash, since: Date.now() }
      await save(settings, [trade, ...state.trades], [trade])
      return trade
    },
    close: async (id: string, exit: number, reason: PaperTrade['reason']) => {
      const t = state.trades.find((x) => x.id === id)
      if (!t || t.status === 'closed') return
      const closed: PaperTrade = { ...t, status: 'closed', closedAt: Date.now(), exit: r2(exit), reason }
      await save(state.settings, state.trades.map((x) => (x.id === id ? closed : x)), [closed])
    },
  }), [state]) // eslint-disable-line react-hooks/exhaustive-deps
  return { state, ...api }
}

export type Paper = ReturnType<typeof usePaperStore>
export const PaperContext = createContext<Paper | null>(null)
export const usePaper = () => useContext(PaperContext)

export const pnlOf = (t: PaperTrade, mark?: number) => { const px = t.status === 'closed' ? t.exit ?? t.entry : mark ?? t.entry; return r2((px - t.entry) * t.qty) }
export const rOf = (t: PaperTrade, mark?: number) => { const risk = t.entry - t.stop; if (risk <= 0) return 0; const px = t.status === 'closed' ? t.exit ?? t.entry : mark ?? t.entry; return Math.round(((px - t.entry) / risk) * 100) / 100 }

// Runs the exits for open trades on every price tick: stop first, then target, flat at 15:55, late close for stale days.
export function usePaperEngine(paper: Paper, prices: Record<string, { price: number; at: number }>) {
  const busy = useRef(false)
  useEffect(() => {
    if (busy.current) return
    const open = paper.state.trades.filter((t) => t.status === 'open')
    if (!open.length) return
    const clock = nyNow(); const today = nyDay()
    const run = async () => {
      busy.current = true
      try {
        for (const t of open) {
          const p = prices[t.symbol]?.price
          if (t.day < today && p) { await paper.close(t.id, p, 'late'); continue }
          if (!p) continue
          if (p <= t.stop) await paper.close(t.id, t.stop, 'stop')
          else if (p >= t.target) await paper.close(t.id, t.target, 'target')
          else if (clock.session !== 'pre' && clock.minutes >= 15 * 60 + 55 && t.day === today) await paper.close(t.id, p, 'flat')
        }
      } finally { busy.current = false }
    }
    run()
  }, [prices, paper])
}
