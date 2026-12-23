import { useEffect, useState } from 'react'
import { nyNow } from './market'

// The page itself asks the viewer's Abyan connector for the price, through the artifact's mcp capability, in pre-market, regular and after-hours sessions.
// No Claude session is involved: it costs the viewer nothing but the connector call.
type Use = (name: string) => Promise<McpNs | null>
type McpNs = {
  watchTool: (server: string, tool: string, input: unknown, handler: (ev: WatchEvent) => void, opts?: { refetchInterval?: number; cache?: { staleTime?: number; gcTime?: number } }) => () => void
}
type WatchEvent = { type: 'data'; result: { payload?: unknown; cache?: { storedAt: number } } } | { type: 'error'; error: { code: string; message: string } }
declare global { interface Window { claude?: { use?: Use } } }

export const SERVER = 'abyancapital'
export const TOOL = 'get_current_price'
export const EVERY_MS = 60_000

export type Live =
  | { state: 'static' }
  | { state: 'waiting' }
  | { state: 'paused'; at?: number; price?: number }
  | { state: 'live'; price: number; at: number }
  | { state: 'error'; code: string; price?: number; at?: number }

export function useLivePrice(symbol: string): Live {
  const [live, setLive] = useState<Live>({ state: 'static' })
  useEffect(() => {
    let ns: McpNs | null = null
    let unsub: (() => void) | null = null
    let last: { price: number; at: number } | undefined
    let stopped = false

    const start = () => {
      if (!ns || unsub) return
      setLive((l) => (l.state === 'static' || l.state === 'paused' ? { state: 'waiting' } : l))
      unsub = ns.watchTool(SERVER, TOOL, { symbol }, (ev) => {
        if (ev.type === 'data') {
          const p = ev.result.payload as { fmv?: string | number } | undefined
          const price = Number(p?.fmv)
          if (!Number.isFinite(price)) return
          last = { price, at: ev.result.cache?.storedAt ?? Date.now() }
          setLive({ state: 'live', ...last })
        } else {
          const denial = ['needs_reauth', 'server_not_connected', 'blocked_by_policy', 'approval_required', 'not_in_manifest', 'consent_required'].includes(ev.error.code)
          setLive(denial ? { state: 'error', code: ev.error.code } : { state: 'error', code: ev.error.code, ...last })
        }
      }, { refetchInterval: EVERY_MS, cache: { staleTime: EVERY_MS - 5_000, gcTime: 6 * 60 * 60_000 } })
    }
    const stop = () => { unsub?.(); unsub = null; setLive({ state: 'paused', ...last }) }
    const tick = () => { if (stopped) return; if (nyNow().open) start(); else stop() }

    const use = window.claude?.use
    if (!symbol || typeof use !== 'function') return
    use('mcp').then((got) => {
      if (stopped || !got) return
      ns = got
      tick()
    }).catch(() => {})
    const timer = window.setInterval(tick, 30_000)
    return () => { stopped = true; window.clearInterval(timer); unsub?.() }
  }, [symbol])
  return live
}

export type Shariah =
  | { state: 'static' }
  | { state: 'waiting' }
  | { state: 'none' }
  | { state: 'error'; code: string }
  | { state: 'ok'; status: string; compliant: boolean; rank?: string; name?: string; date?: string; business?: number; debt?: number; invest?: number }

// Shariah screening from the viewer's Abyan connector, cached for a day: it changes rarely.
export function useShariah(symbol: string): Shariah {
  const [s, setS] = useState<Shariah>({ state: 'static' })
  useEffect(() => {
    let unsub: (() => void) | null = null
    let stopped = false
    const use = window.claude?.use
    if (!symbol || typeof use !== 'function') return
    setS({ state: 'waiting' })
    use('mcp').then((ns) => {
      if (stopped || !ns) { setS({ state: 'static' }); return }
      unsub = ns.watchTool(SERVER, 'get_shariah_status', { symbol }, (ev) => {
        if (ev.type === 'data') {
          const p = ev.result.payload as Record<string, unknown> | null | undefined
          if (!p || !p.shariah_status) { setS({ state: 'none' }); return }
          const t = (p.tests ?? {}) as Record<string, Record<string, number>>
          setS({
            state: 'ok', status: String(p.shariah_status), compliant: Boolean(p.is_shariah_compliant), rank: p.compliance_ranking ? String(p.compliance_ranking) : undefined,
            name: p.company_name ? String(p.company_name) : undefined, date: p.report_date ? String(p.report_date) : undefined,
            business: t.business_activity?.non_halal_business_activity_percentage, debt: t.interest_bearing_debt?.ratio, invest: t.interest_bearing_investments?.ratio,
          })
        } else if (ev.error.code === 'tool_error') setS({ state: 'none' })
        else setS({ state: 'error', code: ev.error.code })
      }, { cache: { staleTime: 24 * 60 * 60_000, gcTime: 7 * 24 * 60 * 60_000 } })
    }).catch(() => setS({ state: 'static' }))
    return () => { stopped = true; unsub?.() }
  }, [symbol])
  return s
}

// Prices for several symbols at once (open paper positions). One watch per symbol, polled every minute in any session.
export type PriceMap = Record<string, { price: number; at: number }>
export function usePrices(symbols: string[]): PriceMap {
  const [map, setMap] = useState<PriceMap>({})
  const key = symbols.slice().sort().join(',')
  useEffect(() => {
    const list = key ? key.split(',') : []
    if (!list.length) return
    let ns: McpNs | null = null
    const unsubs: (() => void)[] = []
    let stopped = false
    const use = window.claude?.use
    if (typeof use !== 'function') return
    use('mcp').then((got) => {
      if (stopped || !got) return
      ns = got
      for (const sym of list) {
        unsubs.push(ns.watchTool(SERVER, TOOL, { symbol: sym }, (ev) => {
          if (ev.type !== 'data') return
          const p = Number((ev.result.payload as { fmv?: string | number } | undefined)?.fmv)
          if (!Number.isFinite(p)) return
          setMap((m) => ({ ...m, [sym]: { price: p, at: ev.result.cache?.storedAt ?? Date.now() } }))
        }, { refetchInterval: EVERY_MS, cache: { staleTime: EVERY_MS - 5_000, gcTime: 6 * 60 * 60_000 } }))
      }
    }).catch(() => {})
    return () => { stopped = true; unsubs.forEach((u) => u()) }
  }, [key])
  return map
}
