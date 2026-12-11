import { useEffect, useState } from 'react'

export type RadarRow = {
  s: string; n: string; dv: number; atr: number | null; prev_close: number; score: number
  pre?: { last: number; gap: number; bars: number; activity: number | null; range: number; asof: string }
  open?: { open: number; gap: number; vol: number; rvol: number | null; bars: number; or_high: number; or_low: number; last: number; held: boolean; above_or: boolean; chg: number; asof: string; complete: boolean }
  news?: { n: number; tags: string[]; index: number | null; top: string | null; link: string | null }
}
export type RadarList = { asof: string; day: string; rows: RadarRow[]; scanned: number }
export type Radar = { built_at: string; ny: string; day: string; pre: RadarList | null; open: RadarList | null }

let p: Promise<Radar> | null = null
const load = (fresh = false) => { if (fresh || !p) p = fetch('./data/radar.json', fresh ? { cache: 'no-store' } : undefined).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))); return p }

export function useRadar() {
  const [r, setR] = useState<Radar | null | undefined>(undefined)
  useEffect(() => {
    let on = true
    load().then((v) => on && setR(v)).catch(() => on && setR(null))
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') load(true).then((v) => on && setR(v)).catch(() => {}) }, 60_000)
    return () => { on = false; window.clearInterval(id) }
  }, [])
  return r
}
