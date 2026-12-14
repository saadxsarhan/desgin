import { useEffect, useState } from 'react'

export type AccSummary = { trades: number; wins: number; win_rate: number | null; avg_R: number | null; sum_R: number; target: number; stop: number; close: number }
export type Accuracy = {
  built_at: string; symbols: string[]; rule: Record<string, unknown>
  with_gate: AccSummary; without_gate: AccSummary; max_drawdown_R: number
  days: { day: string; taken: number; sumR: number; signals: number }[]
  equity: { day: string; cumR: number }[]
  trades: { s: string; day: string; time: string; entry: number; stop: number; target: number; outcome: 'target' | 'stop' | 'close'; R: number; p_target: number; p_stop: number }[]
}
let p: Promise<Accuracy | null> | null = null
const load = (fresh = false) => { if (fresh || !p) p = fetch('./data/accuracy.json', fresh ? { cache: 'no-store' } : undefined).then((r) => (r.ok ? r.json() : null)).catch(() => null); return p }
export function useAccuracy() {
  const [a, setA] = useState<Accuracy | null | undefined>(undefined)
  useEffect(() => { let on = true; load().then((v) => on && setA(v)); const id = window.setInterval(() => load(true).then((v) => on && v && setA(v)), 5 * 60_000); return () => { on = false; window.clearInterval(id) } }, [])
  return a
}
