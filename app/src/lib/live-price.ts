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
    const tick = () => { if (stopped) return; nyNow().open ? start() : stop() }

    const use = window.claude?.use
    if (typeof use !== 'function') return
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
