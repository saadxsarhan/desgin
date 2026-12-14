import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { IconCopy, IconNotebook } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { pnlOf, rOf, r2, usePaper, type PaperTrade } from '@/lib/paper'
import type { PriceMap } from '@/lib/live-price'

const fmtD = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', day: '2-digit', month: '2-digit' })
const fmtT = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false })
const money = (x: number) => `${x < 0 ? '-' : ''}$${Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const reasonName: Record<string, string> = { stop: 'وقف', target: 'هدف', flat: 'تسوية 3:55', manual: 'يدوي', late: 'متأخر' }
const mins = (t: PaperTrade) => (t.closedAt ? Math.round((t.closedAt - t.openedAt) / 60000) : null)

function stats(ts: PaperTrade[]) {
  const closed = ts.filter((t) => t.status === 'closed')
  const pnls = closed.map((t) => pnlOf(t))
  const wins = pnls.filter((x) => x > 0), losses = pnls.filter((x) => x < 0)
  const gross = wins.reduce((a, b) => a + b, 0), lossSum = -losses.reduce((a, b) => a + b, 0)
  let cum = 0, peak = 0, dd = 0
  for (const t of [...closed].sort((a, b) => (a.closedAt ?? 0) - (b.closedAt ?? 0))) { cum += pnlOf(t); peak = Math.max(peak, cum); dd = Math.min(dd, cum - peak) }
  const Rs = closed.map((t) => rOf(t))
  const holds = closed.map(mins).filter((x): x is number => x != null)
  return {
    n: closed.length, wins: wins.length, losses: losses.length, winRate: closed.length ? wins.length / closed.length : null,
    pnl: r2(pnls.reduce((a, b) => a + b, 0)), avgWin: wins.length ? r2(gross / wins.length) : 0, avgLoss: losses.length ? r2(lossSum / losses.length) : 0,
    pf: lossSum > 0 ? r2(gross / lossSum) : wins.length ? Infinity : 0, avgR: Rs.length ? r2(Rs.reduce((a, b) => a + b, 0) / Rs.length) : 0, sumR: r2(Rs.reduce((a, b) => a + b, 0)),
    dd: r2(dd), best: pnls.length ? Math.max(...pnls) : 0, worst: pnls.length ? Math.min(...pnls) : 0, hold: holds.length ? Math.round(holds.reduce((a, b) => a + b, 0) / holds.length) : null,
    byReason: ['target', 'stop', 'flat', 'manual', 'late'].map((k) => [k, closed.filter((t) => t.reason === k).length] as const).filter(([, n]) => n),
  }
}

export function JournalView({ prices }: { prices: PriceMap }) {
  const paper = usePaper()
  const [filter, setFilter] = useState<'all' | 'auto' | 'manual'>('all')
  const all = paper?.state.trades ?? []
  const trades = useMemo(() => all.filter((t) => filter === 'all' || (t.source ?? 'manual') === filter), [all, filter])
  const st = useMemo(() => stats(trades), [trades])
  const equity = useMemo(() => { let cum = 0; return [...trades].filter((t) => t.status === 'closed').sort((a, b) => (a.closedAt ?? 0) - (b.closedAt ?? 0)).map((t) => { cum = r2(cum + pnlOf(t)); return { k: `${t.day} ${t.symbol}`, day: t.day, cum } }) }, [trades])
  const byDay = useMemo(() => { const m = new Map<string, { n: number; pnl: number; w: number }>(); for (const t of trades) { if (t.status !== 'closed') continue; const d = m.get(t.day) ?? { n: 0, pnl: 0, w: 0 }; d.n++; d.pnl = r2(d.pnl + pnlOf(t)); if (pnlOf(t) > 0) d.w++; m.set(t.day, d) } return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)) }, [trades])
  const bySymbol = useMemo(() => { const m = new Map<string, { n: number; pnl: number; w: number }>(); for (const t of trades) { if (t.status !== 'closed') continue; const d = m.get(t.symbol) ?? { n: 0, pnl: 0, w: 0 }; d.n++; d.pnl = r2(d.pnl + pnlOf(t)); if (pnlOf(t) > 0) d.w++; m.set(t.symbol, d) } return [...m.entries()].sort((a, b) => b[1].pnl - a[1].pnl) }, [trades])

  const copyCsv = () => {
    const head = ['day', 'symbol', 'source', 'qty', 'entry', 'stop', 'target', 'exit', 'reason', 'R', 'pnl', 'opened_ny', 'closed_ny', 'hold_min', 'p_target', 'p_stop', 'flag', 'note']
    const rows = trades.map((t) => [t.day, t.symbol, t.source ?? 'manual', t.qty, t.entry, t.stop, t.target, t.exit ?? '', t.reason ?? 'open', t.status === 'closed' ? rOf(t) : '', t.status === 'closed' ? pnlOf(t) : '', fmtT.format(new Date(t.openedAt)), t.closedAt ? fmtT.format(new Date(t.closedAt)) : '', mins(t) ?? '', t.pt ?? '', t.ps ?? '', t.flagged ?? '', (t.note ?? '').replace(/,/g, ' ')])
    const csv = [head, ...rows].map((r) => r.join(',')).join('\n')
    navigator.clipboard?.writeText(csv).then(() => toast('نُسخ السجل', { description: `${rows.length} صفاً بصيغة CSV، ألصقه في Excel أو Google Sheets.` })).catch(() => toast.error('تعذّر النسخ'))
  }

  if (!paper) return null
  return (
    <section className="mt-8 space-y-6">
      <article className="rounded-hero bg-ink-2 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-mute"><IconNotebook size={16} className="text-saffron" /> سجل الصفقات الورقية</div>
            <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">{st.n ? `${st.n} صفقة مغلقة، ربح ${st.winRate == null ? '—' : Math.round(st.winRate * 100)}%.` : 'لا صفقات مغلقة بعد.'}</h1>
            <p className="mt-3 max-w-prose text-base leading-relaxed text-ivory-2">كل صفقة ورقية فتحها الطيار الآلي أو فتحتها أنت، بسعر دخولها وخروجها وسببه وقيمة R وما قالته آلة الزمن لحظة الدخول. الأرباح بسعر أبيان الإرشادي بلا عمولات.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-grid grid-cols-3 gap-1 rounded-full bg-ink-3 p-1 text-xs">
              {(['all', 'auto', 'manual'] as const).map((f) => <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1.5 ${filter === f ? 'bg-ink-2 text-ivory shadow' : 'text-mute'}`}>{f === 'all' ? 'الكل' : f === 'auto' ? 'آلي' : 'يدوي'}</button>)}
            </div>
            <Button variant="quiet" size="sm" onClick={copyCsv} disabled={!trades.length}><IconCopy /> انسخ CSV</Button>
          </div>
        </div>

        <dl className="num mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4 lg:grid-cols-8">
          <div><dt className="text-xs text-mute">صافي الربح</dt><dd className={`text-2xl font-light ${st.pnl < 0 ? 'text-coral' : st.pnl > 0 ? 'text-mint' : ''}`}>{money(st.pnl)}</dd></div>
          <div><dt className="text-xs text-mute">نسبة الربح</dt><dd className="text-2xl font-light">{st.winRate == null ? '—' : `${Math.round(st.winRate * 100)}%`}<span className="text-xs text-mute"> {st.wins}/{st.n}</span></dd></div>
          <div><dt className="text-xs text-mute">متوسط R</dt><dd className={`text-2xl font-light ${st.avgR < 0 ? 'text-coral' : st.avgR > 0 ? 'text-mint' : ''}`}>{st.avgR > 0 ? '+' : ''}{st.avgR}</dd></div>
          <div><dt className="text-xs text-mute">عامل الربح</dt><dd className="text-2xl font-light">{st.pf === Infinity ? '∞' : st.pf}</dd></div>
          <div><dt className="text-xs text-mute">متوسط الرابحة</dt><dd className="text-2xl font-light text-mint">{money(st.avgWin)}</dd></div>
          <div><dt className="text-xs text-mute">متوسط الخاسرة</dt><dd className="text-2xl font-light text-coral">{money(-st.avgLoss)}</dd></div>
          <div><dt className="text-xs text-mute">أعمق تراجع</dt><dd className="text-2xl font-light text-coral">{money(st.dd)}</dd></div>
          <div><dt className="text-xs text-mute">متوسط مدة الصفقة</dt><dd className="text-2xl font-light">{st.hold == null ? '—' : `${st.hold} د`}</dd></div>
        </dl>
        {st.byReason.length > 0 && <p className="num mt-3 text-xs text-mute">سبب الإغلاق: {st.byReason.map(([k, n]) => `${reasonName[k]} ${n}`).join(' · ')} · أفضل صفقة {money(st.best)} · أسوأ صفقة {money(st.worst)}</p>}

        {equity.length > 1 && (
          <div className="mt-5 h-[180px]" dir="ltr" role="img" aria-label="منحنى الأرباح التراكمية">
            <ResponsiveContainer>
              <LineChart data={equity} margin={{ top: 8, right: 56, bottom: 0, left: 8 }}>
                <XAxis dataKey="day" tickFormatter={(v: string) => v.slice(5)} tickLine={false} axisLine={{ stroke: 'var(--color-ink-4)' }} interval="preserveStartEnd" minTickGap={40} />
                <YAxis orientation="right" tickLine={false} axisLine={false} width={56} tickFormatter={(v) => `$${v}`} />
                <Tooltip content={({ active, payload }) => { if (!active || !payload?.length) return null; const d = payload[0].payload as (typeof equity)[number]; return <div dir="rtl" className="num rounded-xl bg-ivory px-3 py-2 text-xs text-ink shadow-lg">{d.k} · تراكمي {money(d.cum)}</div> }} />
                <ReferenceLine y={0} stroke="var(--color-ink-4)" />
                <Line type="monotone" dataKey="cum" stroke={st.pnl < 0 ? 'var(--chart-stop)' : 'var(--chart-target)'} strokeWidth={1.75} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </article>

      <article className="rounded-hero bg-ink-2/60 p-6">
        <h2 className="text-base font-semibold">كل الصفقات</h2>
        {!trades.length ? <p className="mt-3 text-sm text-mute">لا شيء بعد. تُسجَّل هنا كل صفقة يفتحها الطيار الآلي أو تفتحها من التذكرة.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="num w-full min-w-[56rem] text-sm">
              <thead className="text-xs text-mute">
                <tr className="text-start [&>th]:py-2 [&>th]:pe-4 [&>th]:text-start [&>th]:font-normal">
                  <th>اليوم</th><th>السهم</th><th>المصدر</th><th>الكمية</th><th>الدخول</th><th>الوقف</th><th>الهدف</th><th>الخروج</th><th>السبب</th><th>R</th><th>الربح</th><th>المدة</th><th>آلة الزمن</th><th>ملاحظة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-3">
                {trades.map((t) => { const mark = prices[t.symbol]?.price; const pnl = pnlOf(t, mark); const R = rOf(t, mark); return (
                  <tr key={t.id} className="[&>td]:py-2.5 [&>td]:pe-4 [&>td]:align-top">
                    <td className="text-mute">{fmtD.format(new Date(t.openedAt))} <span className="text-xs">{fmtT.format(new Date(t.openedAt))}</span></td>
                    <td><a href={`#sym-${t.symbol}`} dir="ltr" className="font-semibold text-saffron-2">{t.symbol}</a></td>
                    <td>{t.source === 'auto' ? 'آلي' : 'يدوي'}{t.flagged && t.flagged !== 'آلي' ? <span className="ms-1 rounded-full bg-coral/15 px-1.5 text-xs text-coral">{t.flagged}</span> : null}</td>
                    <td>{t.qty}</td><td>{t.entry}</td><td className="text-coral">{t.stop}</td><td className="text-saffron-2">{t.target}</td>
                    <td>{t.status === 'closed' ? t.exit : mark ? <span className="text-mute">{mark.toFixed(2)} الآن</span> : <span className="text-mute">مفتوحة</span>}</td>
                    <td>{t.status === 'closed' ? reasonName[t.reason ?? ''] ?? t.reason : <span className="text-mint">مفتوحة</span>}</td>
                    <td className={R < 0 ? 'text-coral' : R > 0 ? 'text-mint' : ''}>{R > 0 ? '+' : ''}{R}</td>
                    <td className={pnl < 0 ? 'text-coral' : pnl > 0 ? 'text-mint' : ''}>{money(pnl)}</td>
                    <td className="text-mute">{mins(t) != null ? `${mins(t)} د` : '—'}</td>
                    <td className="text-mute">{t.pt != null ? `${Math.round(t.pt * 100)}% / ${Math.round((t.ps ?? 0) * 100)}%` : '—'}</td>
                    <td className="text-xs text-mute">{t.note ?? ''}</td>
                  </tr>) })}
              </tbody>
            </table>
          </div>
        )}
      </article>

      {(byDay.length > 0 || bySymbol.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          <article className="rounded-hero bg-ink-2/60 p-6">
            <h2 className="text-base font-semibold">حسب اليوم</h2>
            <ul className="num mt-3 divide-y divide-ink-3 text-sm">{byDay.map(([d, v]) => <li key={d} className="flex items-center gap-4 py-2"><span className="text-mute">{d}</span><span>{v.n} صفقة · ربح {Math.round((v.w / v.n) * 100)}%</span><span className={`ms-auto ${v.pnl < 0 ? 'text-coral' : v.pnl > 0 ? 'text-mint' : ''}`}>{money(v.pnl)}</span></li>)}</ul>
          </article>
          <article className="rounded-hero bg-ink-2/60 p-6">
            <h2 className="text-base font-semibold">حسب السهم</h2>
            <ul className="num mt-3 divide-y divide-ink-3 text-sm">{bySymbol.map(([s, v]) => <li key={s} className="flex items-center gap-4 py-2"><a href={`#sym-${s}`} dir="ltr" className="font-semibold text-saffron-2">{s}</a><span className="text-mute">{v.n} صفقة · ربح {Math.round((v.w / v.n) * 100)}%</span><span className={`ms-auto ${v.pnl < 0 ? 'text-coral' : v.pnl > 0 ? 'text-mint' : ''}`}>{money(v.pnl)}</span></li>)}</ul>
          </article>
        </div>
      )}
    </section>
  )
}
