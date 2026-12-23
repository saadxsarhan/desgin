// A port of the trader-timemachine, trader-entry, trader-exit, trader-budget and trader-risk rules to the browser,
// run on the 5-minute sessions packed by scripts/build_intraday.py. Same rules, same thresholds; the random draws
// use a seeded generator of their own, so the numbers are repeatable here but not identical to the Python run.
import { useEffect, useMemo, useState } from 'react'
import { nyNow } from './market'
import type { Rules } from '@/components/rules-drawer'

export type Bar5 = { o: number; h: number; l: number; c: number }
export type Session = { date: string; bars: Bar5[] }
const SESSION_BARS = 78
export const OR_BARS = 3 // 15 minutes
export const LAST_ENTRY_BAR = 71 // the bar that closes at 15:30
export const LAST_BAR = 77 // closes at 16:00
const BAND_Q = [0.05, 0.25, 0.5, 0.75, 0.95]
const COIN_FLIP = 0.05
const STRONG = 0.15

type Index = { shards: number; symbols: Record<string, number>; built_at: string }
type ShardEntry = { dates: string[]; open: number[]; bars: string }
let indexP: Promise<Index> | null = null
const shardP = new Map<number, Promise<Record<string, ShardEntry>>>()
const loadIndex = () => (indexP ??= fetch('./data/intraday/index.json').then((r) => r.json()))
const loadShard = (k: number) => { let p = shardP.get(k); if (!p) { p = fetch(`./data/intraday/shard-${k}.json`).then((r) => r.json()); shardP.set(k, p) } return p }

function decode(e: ShardEntry): Session[] {
  const bin = atob(e.bars)
  const buf = new ArrayBuffer(bin.length)
  const u8 = new Uint8Array(buf)
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
  const bp = new Int16Array(buf)
  const out: Session[] = []
  let p = 0
  for (let s = 0; s < e.dates.length; s++) {
    let prev = e.open[s]
    const bars: Bar5[] = []
    for (let i = 0; i < SESSION_BARS; i++) {
      const o = prev * Math.exp(bp[p++] / 1e4), h = prev * Math.exp(bp[p++] / 1e4), l = prev * Math.exp(bp[p++] / 1e4), c = prev * Math.exp(bp[p++] / 1e4)
      bars.push({ o, h, l, c })
      prev = c
    }
    out.push({ date: e.dates[s], bars })
  }
  return out
}

// Today's session in progress: completed 5-minute bars published by the hourly refresh, re-read every minute.
export type Today = { day: string; asof: string; built_at: string; bars: Record<string, ([number, number, number, number] | null)[]> }
let todayP: Promise<Today | null> | null = null
export const loadToday = (fresh = false) => {
  if (fresh || !todayP) todayP = fetch('./data/intraday/today.json', fresh ? { cache: 'no-store' } : undefined).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  return todayP
}
export function useToday(symbol: string): { day: string; asof: string; bars: Bar5[]; filled: number } | null | undefined {
  const [t, setT] = useState<Today | null | undefined>(undefined)
  useEffect(() => {
    let on = true
    loadToday().then((v) => on && setT(v))
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') loadToday(true).then((v) => on && v && setT(v)) }, 60_000)
    return () => { on = false; window.clearInterval(id) }
  }, [])
  return useMemo(() => {
    if (t === undefined) return undefined
    const raw = t?.bars?.[symbol]
    if (!t || !raw || !raw.length) return null
    // a missing slot is carried as a flat bar at the previous close so bar indices keep their clock; the count is reported
    const bars: Bar5[] = []
    let prev: Bar5 | null = null, filled = 0
    for (const b of raw) { if (b) { prev = { o: b[0], h: b[1], l: b[2], c: b[3] }; bars.push(prev) } else if (prev) { bars.push({ ...prev, o: prev.c, h: prev.c, l: prev.c }); filled++ } }
    return { day: t.day, asof: t.asof, bars, filled }
  }, [t, symbol])
}

export async function loadSessions(symbol: string): Promise<Session[] | null> {
  const idx = await loadIndex()
  const k = idx.symbols[symbol]
  if (k === undefined) return null
  const shard = await loadShard(k)
  return shard[symbol] ? decode(shard[symbol]) : null
}

export function useSessions(symbol: string) {
  const [s, setS] = useState<Session[] | null | undefined>(undefined)
  useEffect(() => { let on = true; setS(undefined); loadSessions(symbol).then((v) => on && setS(v)).catch(() => on && setS(null)); return () => { on = false } }, [symbol])
  return s
}

// --- rules
export const barClock = (i: number) => { const m = 9 * 60 + 35 + 5 * i; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` }
export const r2 = (x: number) => Math.round(x * 100 + 1e-9) / 100
export const floorCents = (x: number) => Math.floor(x * 100 + 1e-9) / 100

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const pct = (a: number[], q: number) => a[Math.min(a.length - 1, Math.floor(q * a.length))]

export type Sim = { replays: number; p_target: number; p_stop: number; p_neither: number; p_green: number; median_close: number; p5_close: number; p95_close: number; avg_R: number; r_at_target: number; bands: number[][]; bars_left: number }

export function simulate(pool: number[][][], entry: number, stop: number, target: number, k: number, last = LAST_BAR, replays = 10000, seed = 19, window = 2): Sim {
  const risk = entry - stop
  const rT = Math.round(((target - entry) / risk) * 1e4) / 1e4
  const rnd = mulberry32(seed)
  const slot = (i: number) => (window === 0 ? i : Math.min(SESSION_BARS - 1, Math.max(1, i + Math.floor(rnd() * (2 * window + 1)) - window)))
  const outcomes: number[] = []; const closes: number[] = []
  let cT = 0, cS = 0, cC = 0, green = 0, sumR = 0
  for (let n = 0; n < replays; n++) {
    let p = entry; let outcome = 0
    for (let i = k + 1; i <= last; i++) {
      const arr = pool[slot(i)]; const b = arr[Math.floor(rnd() * arr.length)]
      const hi = p * b[1], lo = p * b[2]
      if (!outcome) { if (lo <= stop) outcome = 2; else if (hi >= target) outcome = 1 }
      p = p * b[3]
    }
    outcomes.push(outcome); closes.push(p)
    if (outcome === 1) { cT++; green++; sumR += rT } else if (outcome === 2) { cS++; sumR += -1 } else { cC++; if (p > entry) green++; sumR += (p - entry) / risk }
  }
  const srt = [...closes].sort((a, b) => a - b)
  const rnd2 = mulberry32(seed)
  const slot2 = (i: number) => (window === 0 ? i : Math.min(SESSION_BARS - 1, Math.max(1, i + Math.floor(rnd2() * (2 * window + 1)) - window)))
  const paths: number[][] = []
  for (let n = 0; n < 2000; n++) {
    let p = entry; const path = [entry]
    for (let i = k + 1; i <= last; i++) { const arr = pool[slot2(i)]; p = p * arr[Math.floor(rnd2() * arr.length)][3]; path.push(p) }
    paths.push(path)
  }
  const bands: number[][] = []
  for (let j = 0; j <= last - k; j++) { const col = paths.map((pp) => pp[j]).sort((a, b) => a - b); bands.push(BAND_Q.map((q) => r2(pct(col, q)))) }
  return { replays, p_target: cT / replays, p_stop: cS / replays, p_neither: cC / replays, p_green: green / replays, median_close: r2(pct(srt, 0.5)), p5_close: r2(pct(srt, 0.05)), p95_close: r2(pct(srt, 0.95)), avg_R: Math.round((sumR / replays) * 1000) / 1000, r_at_target: rT, bands, bars_left: last - k }
}

export function buildPool(sessions: Session[]) {
  const pool: number[][][] = Array.from({ length: SESSION_BARS }, () => [])
  for (const s of sessions) for (let i = 1; i < SESSION_BARS; i++) { const pc = s.bars[i - 1].c; const b = s.bars[i]; pool[i].push([b.o / pc, b.h / pc, b.l / pc, b.c / pc]) }
  return pool
}

export type Trade = { date: string; time: string; entry: number; stop: number; target: number; outcome: 'target' | 'stop' | 'close'; R: number }
export function historyReplay(sessions: Session[], targetR = 2, last = LAST_BAR) {
  const trades: Trade[] = []
  for (const s of sessions) {
    const D = s.bars
    const oh = Math.max(...D.slice(0, OR_BARS).map((b) => b.h)), ol = Math.min(...D.slice(0, OR_BARS).map((b) => b.l))
    let kk = -1
    for (let i = OR_BARS; i <= last; i++) if (D[i].c > oh) { kk = i; break }
    if (kk < 0) continue
    const e = r2(D[kk].c), st = floorCents((oh + ol) / 2), risk = e - st
    if (risk <= 0) continue
    const t = r2(e + targetR * risk)
    let oc: Trade['outcome'] = 'close'
    for (const b of D.slice(kk + 1, last + 1)) { if (b.l <= st) { oc = 'stop'; break } if (b.h >= t) { oc = 'target'; break } }
    const cl = D[last].c
    const R = oc === 'target' ? (t - e) / risk : oc === 'stop' ? -1 : (cl - e) / risk
    trades.push({ date: s.date, time: barClock(kk), entry: e, stop: st, target: t, outcome: oc, R: Math.round(R * 100) / 100 })
  }
  const n = (o: Trade['outcome']) => trades.filter((x) => x.outcome === o).length
  return { sessions: sessions.length, triggered: trades.length, target: n('target'), stop: n('stop'), close: n('close'), green: trades.filter((x) => x.R > 0).length, avg_R: trades.length ? Math.round((trades.reduce((a, x) => a + x.R, 0) / trades.length) * 1000) / 1000 : null, trades }
}

export function lean(sim: Sim) {
  const pt = sim.p_target, ps = sim.p_stop
  if (pt + ps <= 0) return null
  const share = pt / (pt + ps), even = 1 / (1 + (sim.r_at_target || 1))
  return { d: share - even, share, even }
}
export function verdictAr(sim: Sim) {
  const lv = lean(sim)
  if (!lv) return 'لم تصل أي إعادة إلى الهدف أو الوقف قبل الإغلاق، فسعر الإغلاق يحسمها كلها.'
  const head = Math.abs(lv.d) < COIN_FLIP ? 'قريبة من رمية عملة' : Math.abs(lv.d) < STRONG ? (lv.d > 0 ? 'تميل إلى الهدف' : 'تميل إلى الوقف') : lv.d > 0 ? 'بقوة نحو الهدف' : 'بقوة نحو الوقف'
  return `${head}: عند ${sim.r_at_target}R يجب أن يأتي الهدف أولاً في ${Math.round(lv.even * 100)}% من الإعادات التي ضربت أحد الطرفين، وجاء في ${Math.round(lv.share * 100)}%.`
}

// --- the whole chain for the latest session
export type Analysis = {
  day: string; pool_from: string; pool_to: string; pool_n: number; live: boolean; asof?: string; bars_seen: number; filled?: number
  or_high: number; or_low: number
  entry: { status: 'triggered' | 'expired' | 'waiting' | 'forming'; bar: number; time: string; price: number }
  plan: { entry: number; stop: number; target: number; risk: number; ok: boolean; why?: string }
  sim: Sim | null; history: ReturnType<typeof historyReplay>
  budget: { shares: number; cost: number; loss: number; decided: string; ok: boolean; why?: string }
  risk: { pass: boolean; reasons: string[] }
  decision: 'go' | 'no'; headline: string; read: string
}

export function analyse(sessions: Session[], rules: Rules, todaySession?: { day: string; asof: string; bars: Bar5[]; filled?: number } | null): Analysis | null {
  if (sessions.length < 21) return null
  const lastDone = sessions[sessions.length - 1]
  // A session in progress, newer than the last complete one, becomes the day under analysis; the complete ones form the pool.
  const live = !!todaySession && todaySession.day > lastDone.date && todaySession.bars.length >= 1
  const today: Session = live ? { date: todaySession!.day, bars: todaySession!.bars } : lastDone
  const past = (live ? sessions : sessions.slice(0, -1)).slice(-58)
  const D = today.bars
  const n = D.length
  if (live && n < OR_BARS) {
    // the opening range is still forming: nothing to simulate yet
    const partialHigh = r2(Math.max(...D.map((b) => b.h))), partialLow = r2(Math.min(...D.map((b) => b.l)))
    const history = historyReplay(past, rules.minRR)
    return { day: today.date, pool_from: past[0].date, pool_to: past[past.length - 1].date, pool_n: past.length, live, asof: todaySession!.asof, bars_seen: n, filled: todaySession!.filled, or_high: partialHigh, or_low: partialLow, entry: { status: 'forming', bar: n - 1, time: barClock(n - 1), price: D[n - 1].c }, plan: { entry: partialHigh, stop: partialLow, target: partialHigh, risk: 0, ok: false, why: 'النطاق الافتتاحي لم يكتمل بعد' }, sim: null, history, budget: { shares: 0, cost: 0, loss: 0, decided: '', ok: false }, risk: { pass: false, reasons: ['النطاق الافتتاحي يتكوّن حتى 9:45'] }, decision: 'no', headline: 'النطاق يتكوّن.', read: `مرت ${n} من 3 شموع للنطاق الافتتاحي. أعلى ${partialHigh} وأدنى ${partialLow} حتى الآن. لا قرار قبل 9:45.` }
  }
  const or_high = r2(Math.max(...D.slice(0, OR_BARS).map((b) => b.h))), or_low = r2(Math.min(...D.slice(0, OR_BARS).map((b) => b.l)))
  let kk = -1
  const lastSeen = Math.min(n - 1, LAST_ENTRY_BAR)
  for (let i = OR_BARS; i <= lastSeen; i++) if (D[i].c > or_high) { kk = i; break }
  const triggered = kk >= 0
  const waiting = live && !triggered && n - 1 < LAST_ENTRY_BAR
  const k = triggered ? kk : waiting ? Math.max(OR_BARS, n - 1) : OR_BARS
  const e = triggered ? r2(D[kk].c) : or_high
  const stop = floorCents((or_high + or_low) / 2)
  const risk = r2(e - stop)
  const tooTight = risk < e * 0.0005
  const planOk = risk > 0 && !tooTight
  const target = r2(e + rules.minRR * risk)
  const sim = planOk && k < LAST_BAR ? simulate(buildPool(past), e, stop, target, k) : null
  const history = historyReplay(past, rules.minRR)
  // budget: whole shares inside the four limits
  const buffer = rules.budget * 0.1, available = rules.budget - buffer
  const limits = planOk ? [
    { n: 'أقصى خسارة في الصفقة', s: Math.floor(rules.maxLoss / risk) },
    { n: 'سقف المركز 75%', s: Math.floor((rules.budget * 0.75) / e) },
    { n: 'أقصى أمر 4,000 دولار', s: Math.floor(4000 / e) },
    { n: 'النقد بعد احتياطي 10%', s: Math.floor(available / e) },
  ] : []
  const tight = limits.length ? limits.reduce((a, b) => (b.s < a.s ? b : a)) : { n: '', s: 0 }
  const shares = Math.max(0, tight.s)
  const budget = { shares, cost: r2(shares * e), loss: r2(shares * risk), decided: tight.n, ok: shares >= 1, why: shares < 1 ? (planOk ? `الوقف على بعد ${risk} للسهم، وأقصى خسارة ${rules.maxLoss} لا تشتري سهماً واحداً. رفض، لا أمر أصغر.` : 'لا خطة صالحة') : undefined }
  // risk check
  const reasons: string[] = []
  if (!triggered) reasons.push(waiting ? `لا إشارة بعد: لم تُغلق شمعة فوق ${or_high} حتى ${barClock(n - 1)}` : 'لا إشارة دخول: لم تُغلق شمعة فوق النطاق الافتتاحي قبل 3:30')
  if (!planOk) reasons.push(tooTight ? 'الوقف أضيق من 0.05% من السعر، داخل ضجيج الفارق السعري' : 'الوقف فوق الدخول')
  if (planOk && budget.loss > rules.maxLoss + 1e-9) reasons.push(`الخسارة عند الوقف ${budget.loss} تتجاوز حدك ${rules.maxLoss}`)
  if (planOk && !budget.ok) reasons.push('لا كمية تناسب أقصى خسارة')
  if (planOk && budget.loss > rules.dailyLoss) reasons.push('تتجاوز حد الخسارة اليومي')
  const clock = nyNow()
  if (clock.session !== 'regular') reasons.push('السوق مغلق الآن: لا دخولات جديدة خارج الجلسة')
  else if (clock.minutes < 9 * 60 + 45 || clock.minutes > 15 * 60 + 30) reasons.push('خارج نافذة الدخول 9:45 إلى 3:30')
  const lv = sim ? lean(sim) : null
  if (lv && lv.d < -COIN_FLIP) reasons.push('آلة الزمن تميل إلى الوقف')
  const pass = reasons.length === 0
  const headline = pass ? 'صفقة ضمن القواعد.' : waiting ? 'انتظر الاختراق.' : 'لا صفقة اليوم.'
  const read = waiting
    ? `حتى ${barClock(n - 1)} لم تُغلق شمعة خمس دقائق فوق قمة النطاق الافتتاحي ${or_high}، وآخر إغلاق ${r2(D[n - 1].c)}.${sim ? ` لو اخترقه الآن، فآلة الزمن لبقية الجلسة ${verdictAr(sim).split(':')[0]}.` : ''}`
    : !triggered
      ? `النطاق الافتتاحي ${or_low} إلى ${or_high} لم يُخترق بإغلاق شمعة طوال نافذة الدخول.${sim ? ` ولو اخترقه عند 9:50، فآلة الزمن ${verdictAr(sim).split(':')[0]}.` : ''}`
      : `أغلقت شمعة ${barClock(kk)} فوق النطاق الافتتاحي عند ${e}. ${sim ? verdictAr(sim) : ''}`
  return { day: today.date, pool_from: past[0].date, pool_to: past[past.length - 1].date, pool_n: past.length, live, asof: todaySession?.asof, bars_seen: n, filled: todaySession?.filled, or_high, or_low, entry: { status: triggered ? 'triggered' : waiting ? 'waiting' : 'expired', bar: k, time: barClock(k), price: e }, plan: { entry: e, stop, target, risk, ok: planOk, why: tooTight ? 'الوقف أضيق من 0.05% من السعر' : risk <= 0 ? 'الوقف فوق الدخول' : undefined }, sim, history, budget, risk: { pass, reasons }, decision: pass ? 'go' : 'no', headline, read }
}

export function useAnalysis(sessions: Session[] | null | undefined, rules: Rules, todaySession?: { day: string; asof: string; bars: Bar5[]; filled?: number } | null) {
  return useMemo(() => (sessions ? analyse(sessions, rules, todaySession) : null), [sessions, rules, todaySession])
}
