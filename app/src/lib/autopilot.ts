// Paper autopilot: while the page is open, watches the radar's symbols with live Abyan prices and opens a paper trade
// by itself when the chain passes: two consecutive minute prices above today's opening-range high, inside the entry
// window, the time machine leaning to the target, and the budget and daily limits respected. Real orders never.
import { useEffect, useRef, useState } from 'react'
import type { Rules } from '@/components/rules-drawer'
import type { Paper } from './paper'
import type { PriceMap } from './live-price'
import { nyNow } from './market'
import { heartbeat } from './heartbeat'
import { OR_BARS, LAST_ENTRY_BAR, LAST_BAR, floorCents, r2, buildPool, simulate, lean, loadSessions, loadToday, type Session } from './timemachine'

export type AutoEvent = { at: number; symbol: string; kind: 'opened' | 'skipped' | 'blocked'; text: string }
const nyDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
const fmt = new Intl.DateTimeFormat('ar-SA', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' })

const sessionCache = new Map<string, Promise<Session[] | null>>()
const sessionsOf = (s: string) => { let p = sessionCache.get(s); if (!p) { p = loadSessions(s); sessionCache.set(s, p) } return p }

export function useAutopilot(enabled: boolean, rules: Rules, paper: Paper, symbols: string[], prices: PriceMap) {
  const [log, setLog] = useState<AutoEvent[]>([])
  const [lastCheck, setLastCheck] = useState<number | null>(null)
  const recent = useRef<Record<string, { t: number; p: number }[]>>({})
  const skippedToday = useRef<Record<string, string>>({})
  const busy = useRef(false)
  const push = (e: AutoEvent) => setLog((l) => [e, ...l].slice(0, 40))

  useEffect(() => {
    if (!enabled || busy.current || !paper.state.ready) return
    const clock = nyNow()
    const today = nyDay()
    const run = async () => {
      busy.current = true
      try {
        setLastCheck(Date.now())
        heartbeat({ enabled: true, symbols, open: paper.state.trades.filter((x) => x.status === 'open').map((x) => x.symbol), todayTrades: paper.state.trades.filter((x) => x.day === today).length, log: log.slice(0, 5) })
        const t = await loadToday()
        if (!t || t.day !== today) return
        const curMin = clock.minutes
        const barNow = Math.min(LAST_BAR, Math.max(OR_BARS, Math.floor((curMin - 570) / 5)))
        const trades = paper.state.trades
        const todays = trades.filter((x) => x.day === today)
        const openCount = todays.filter((x) => x.status === 'open').length
        const closedPnl = todays.filter((x) => x.status === 'closed').reduce((a, x) => a + ((x.exit ?? x.entry) - x.entry) * x.qty, 0)
        const openRisk = todays.filter((x) => x.status === 'open').reduce((a, x) => a + (x.entry - x.stop) * x.qty, 0)
        for (const sym of symbols) {
          const live = prices[sym]
          if (!live) continue
          const hist = (recent.current[sym] ??= [])
          if (!hist.length || hist[hist.length - 1].t !== live.at) { hist.push({ t: live.at, p: live.price }); if (hist.length > 3) hist.shift() }
          if (todays.some((x) => x.symbol === sym)) continue // one paper trade per symbol per day
          const bars = t.bars[sym]
          if (!bars || bars.length < OR_BARS || bars.slice(0, OR_BARS).some((b) => !b)) continue
          const orH = r2(Math.max(...bars.slice(0, OR_BARS).map((b) => b![1]))), orL = r2(Math.min(...bars.slice(0, OR_BARS).map((b) => b![2])))
          if (hist.length < 2 || !(hist[hist.length - 1].p > orH && hist[hist.length - 2].p > orH)) continue
          const reason = (why: string) => { if (skippedToday.current[sym] !== why) { skippedToday.current[sym] = why; push({ at: Date.now(), symbol: sym, kind: 'skipped', text: why }) } }
          if (clock.session !== 'regular' || curMin < 9 * 60 + 45 || curMin > 15 * 60 + 30) { reason('اختراق خارج نافذة الدخول 9:45 إلى 3:30'); continue }
          if (barNow > LAST_ENTRY_BAR) { reason('تجاوز آخر شمعة دخول'); continue }
          if (todays.length >= rules.tradesPerDay) { reason(`بلغت حد ${rules.tradesPerDay} صفقات في اليوم`); continue }
          const entry = r2(live.price), stop = floorCents((orH + orL) / 2), risk = r2(entry - stop)
          if (risk <= 0 || risk < entry * 0.0005) { reason('الوقف أضيق من 0.05% أو فوق الدخول'); continue }
          const target = r2(entry + rules.minRR * risk)
          const shares = Math.min(Math.floor(rules.maxLoss / risk), Math.floor((rules.budget * 0.75) / entry), Math.floor(4000 / entry), Math.floor((rules.budget * 0.9) / entry))
          if (shares < 1) { reason(`لا كمية تناسب أقصى خسارة ${rules.maxLoss} عند مخاطرة ${risk} للسهم`); continue }
          if (closedPnl - openRisk - shares * risk < -rules.dailyLoss) { reason('يتجاوز حد الخسارة اليومي مع المراكز المفتوحة'); continue }
          if (openCount >= 2) { reason('مركزان مفتوحان بالفعل'); continue }
          const sessions = await sessionsOf(sym)
          if (!sessions || sessions.length < 21) { reason('لا شموع كافية لآلة الزمن'); continue }
          const sim = simulate(buildPool(sessions.slice(-58)), entry, stop, target, barNow)
          const lv = lean(sim)
          if (!lv || lv.d <= 0) { reason(`آلة الزمن لا تميل إلى الهدف: الهدف أولاً ${Math.round(sim.p_target * 100)}% مقابل الوقف ${Math.round(sim.p_stop * 100)}%`); continue }
          await paper.open({ symbol: sym, qty: shares, entry, stop, target, flagged: 'آلي', source: 'auto', pt: Math.round(sim.p_target * 1000) / 1000, ps: Math.round(sim.p_stop * 1000) / 1000, note: `اختراق ${orH} بسعرين متتاليين` }, rules.budget)
          push({ at: Date.now(), symbol: sym, kind: 'opened', text: `فتح ${shares} سهم عند ${entry}، وقف ${stop}، هدف ${target}. الهدف أولاً ${Math.round(sim.p_target * 100)}% مقابل الوقف ${Math.round(sim.p_stop * 100)}%` })
          return // one entry per pass; the next pass re-reads the book
        }
      } finally { busy.current = false }
    }
    run()
  }, [enabled, prices, paper, rules, symbols])

  return { log, lastCheck, lastCheckLabel: lastCheck ? fmt.format(new Date(lastCheck)) : null }
}
