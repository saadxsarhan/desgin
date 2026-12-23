import { useEffect, useMemo, useState } from 'react'
import { Area, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { IconDatabase, IconActivity } from '@tabler/icons-react'
import { lineLabel } from '@/components/fan-chart'
import { Tip } from '@/components/ui/tooltip'
import { useTicks, nyDay } from '@/lib/ticks'
import { nyNow, sessionName } from '@/lib/market'
import { loadToday, type Today } from '@/lib/timemachine'
import { applyFetch, buildSessionChart, initialFetchState, type FetchState } from '@/lib/session-chart'

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false })
const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`

// The raw today.json: fetched past the browser cache on mount, every minute while the tab is visible, and the moment the
// tab comes back from the background. Overlapping answers are reconciled by applyFetch: data never regresses and the
// check status follows the latest request. A failed re-fetch keeps the last file that arrived and says so.
function useTodayFile(): FetchState<Today> {
  const [st, setSt] = useState<FetchState<Today>>(initialFetchState<Today>())
  useEffect(() => {
    let on = true, seq = 0
    const pull = () => { const mine = ++seq; loadToday(true).then((v) => { if (on) setSt((s) => applyFetch(s, { seq: mine, at: Date.now(), file: v })) }) }
    pull()
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') pull() }, 60_000)
    const onVis = () => { if (document.visibilityState === 'visible') pull() }
    document.addEventListener('visibilitychange', onVis)
    return () => { on = false; window.clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [])
  return st
}

export function LiveLine({ symbol, lastClose }: { symbol: string; lastClose?: number; orHigh?: number; orLow?: number }) {
  const ticks = useTicks(symbol)
  const { file, checkedAt, failedSince } = useTodayFile()
  const clock = nyNow()
  const today = nyDay()
  const chart = useMemo(() => (file === undefined ? null : buildSessionChart({ file, symbol, ticks, now: { day: today, minutes: clock.minutes, session: clock.session } })), [file, symbol, ticks, today, clock.minutes, clock.session])

  if (!chart) return <article className="rounded-hero bg-ink-2/60 p-6"><h2 className="text-base font-semibold">جلسة اليوم</h2><div className="mt-4 h-24 animate-pulse rounded-2xl bg-ink-3/60" /></article>
  const { record, live } = chart
  const recData = record.points.map((p) => ({ m: p.m + 5, c: p.c, hl: p.c === null ? null : [p.l, p.h] as [number, number] }))
  const liveData = live.points.map((p) => ({ m: p.m, p: p.p, pf: p.flat ? p.p : null, t: p.t }))
  const recSeries = recData.map((d) => ({ ...d, kind: 'rec' as const }))
  const liveSeries = liveData.map((d) => ({ m: d.m, p: d.p, pf: d.pf, t: d.t, kind: 'live' as const }))
  // the chart-level rows only drive the tooltip's x position; every series draws from its own array above
  const xRows = [...recSeries.map((d) => ({ m: d.m })), ...liveSeries.map((d) => ({ m: d.m }))].sort((a, b) => a.m - b.m)
  const ys = [...recData.flatMap((d) => (d.hl ? d.hl : [])), ...liveData.map((d) => d.p ?? NaN), lastClose ?? NaN].filter((x) => Number.isFinite(x)) as number[]
  const lo = ys.length ? Math.min(...ys) : 0, hi = ys.length ? Math.max(...ys) : 1
  const pad = Math.max((hi - lo) * 0.12, (hi || 1) * 0.002)
  const nothing = record.points.length === 0 && live.count === 0
  const recordLabel = record.status === 'ok' ? `شموع Yahoo كل 5 دقائق · ${record.bars} شمعة · آخر شمعة تنتهي ${hhmm(record.lastBarEnd ?? 570)} · حُدّث الملف ${record.asof}${record.staleMinutes ? ` · متأخرة ${record.staleMinutes} د` : record.complete ? ' · الجلسة مكتملة' : ''}` : record.status === 'older-day' ? `ملف الشموع من ${record.day}` : record.status === 'no-symbol' ? 'لا شموع لهذا الرمز اليوم' : record.status === 'empty' ? 'ملف اليوم بلا شموع بعد' : 'سجل الشموع غير متاح'
  const liveLabel = live.count ? `أبيان بالدقيقة · ${live.count} عيّنة · ${hhmm(live.firstMin!)} إلى ${hhmm(live.lastMin!)}${live.breaks ? ` · ${live.breaks} انقطاع` : ''}` : 'لا عيّنات أبيان بعد'

  return (
    <article className="rounded-hero bg-ink-2/60 p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">جلسة {record.status === 'older-day' ? record.day : today} <span className="text-xs font-normal text-mute">{sessionName[clock.session]} · نيويورك {clock.label}</span></h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Tip label="السجل: شموع الخمس دقائق المكتملة من Yahoo، تصل مع التجديد المجدول كل ساعة. وقت تحديث الملف هو وقت تشغيل التجديد، لا وقت آخر تداول. الخط الرمادي المتقطع هو إغلاق كل شمعة والظل مداها."><span className="num inline-flex items-center gap-1 rounded-full bg-ink-3 px-2 py-0.5 text-ivory-2"><IconDatabase size={12} /> {recordLabel}</span></Tip>
          <Tip label="آخر مرة طلبت فيها الصفحة ملف الشموع من الخادم متجاوزةً ذاكرة المتصفح. يُعاد الطلب كل دقيقة والصفحة ظاهرة، وفور العودة إليها من الخلفية."><span className={`num inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${failedSince ? 'bg-coral/15 text-coral' : 'bg-ink-3 text-mute'}`}>{failedSince ? `تعذّر التجديد منذ ${fmt.format(new Date(failedSince))}` : checkedAt ? `فُحص الملف ${fmt.format(new Date(checkedAt))}` : 'لم يُفحص بعد'}</span></Tip>
          <Tip label="العيّنات الحية: قيمة أبيان الإرشادية التي سجّلتها هذه الصفحة كل دقيقة وهي مفتوحة على السهم. تنقطع حين تُغلق الصفحة أو تنتقل إلى سهم آخر."><span className="num inline-flex items-center gap-1 rounded-full bg-ink-3 px-2 py-0.5 text-ivory"><IconActivity size={12} /> {liveLabel}</span></Tip>
        </div>
      </div>

      {nothing ? (
        <p className="mt-4 text-sm leading-relaxed text-mute">{chart.notes.join(' ')}</p>
      ) : (
        <div className="mt-4 h-[240px]" dir="ltr" role="img" aria-label={`جلسة ${symbol}: ${record.bars} شمعة من Yahoo و${live.count} عيّنة من أبيان`}>
          <ResponsiveContainer>
            <ComposedChart data={xRows} margin={{ top: 10, right: 52, bottom: 0, left: 12 }}>
              <XAxis dataKey="m" type="number" domain={chart.xDomain} ticks={[240, 360, 480, 570, 660, 780, 900, 960, 1080, 1200].filter((v) => v >= chart.xDomain[0] && v <= chart.xDomain[1])} tickFormatter={(v) => hhmm(v)} tickLine={false} axisLine={{ stroke: 'var(--color-ink-4)' }} allowDuplicatedCategory={false} />
              <YAxis orientation="right" domain={[lo - pad, hi + pad]} tickLine={false} axisLine={false} width={50} tickFormatter={(v) => (hi - lo > 5 ? v.toFixed(0) : v.toFixed(2))} />
              <Tooltip cursor={{ stroke: 'var(--color-ivory-2)', strokeDasharray: '3 3' }} content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null
                // Each series is matched on its own time: a row appears only when that series really has a point
                // within 2.5 minutes of the cursor, so a gap shows nothing and two sources are never implied simultaneous.
                const cursor = typeof label === 'number' ? label : Number(label)
                const near = (m: number) => Number.isFinite(cursor) && Math.abs(m - cursor) <= 2.5
                const rows = payload.map((x) => x.payload as { m: number; c?: number | null; hl?: [number, number] | null; p?: number | null; kind: 'rec' | 'live'; t?: number })
                const rec = rows.find((r) => r.kind === 'rec' && r.c != null && near(r.m)), lv = rows.find((r) => r.kind === 'live' && r.p != null && near(r.m))
                if (!rec && !lv) return null
                return (
                  <div dir="rtl" className="num space-y-0.5 rounded-xl bg-ivory px-3 py-2 text-xs text-ink shadow-lg">
                    {rec && <div>شمعة Yahoo {hhmm(rec.m - 5)} إلى {hhmm(rec.m)} · إغلاق {rec.c?.toFixed(2)} · المدى {rec.hl?.[0].toFixed(2)} إلى {rec.hl?.[1].toFixed(2)}</div>}
                    {lv && <div>عيّنة أبيان سُجّلت في الصفحة {lv.t ? fmt.format(new Date(lv.t)) : hhmm(lv.m)} · {lv.p?.toFixed(2)}</div>}
                  </div>
                )
              }} />
              {record.unknownFrom !== undefined && <ReferenceArea x1={record.unknownFrom} x2={Math.min(chart.xDomain[1], Math.max(record.unknownFrom + 1, clock.session === 'regular' ? clock.minutes : 960))} fill="var(--color-ink-4)" fillOpacity={0.25} label={lineLabel('بلا سجل بعد', 'var(--color-mute)')} />}
              {lastClose && <ReferenceLine y={lastClose} stroke="var(--color-mute)" strokeDasharray="2 4" label={lineLabel(`آخر إغلاق محفوظ ${lastClose}`, 'var(--color-mute)')} />}
              {record.orHigh && <ReferenceLine y={record.orHigh} stroke="var(--chart-target)" strokeDasharray="6 4" label={lineLabel(`قمة النطاق الافتتاحي ${record.orHigh}`, 'var(--chart-target)')} />}
              {record.orLow && <ReferenceLine y={record.orLow} stroke="var(--chart-stop)" strokeDasharray="6 4" label={lineLabel(`قاع النطاق الافتتاحي ${record.orLow}`, 'var(--chart-stop)', false)} />}
              <ReferenceLine x={570} stroke="var(--color-ink-4)" />
              <ReferenceLine x={960} stroke="var(--color-ink-4)" />
              <Area data={recSeries} type="stepAfter" dataKey="hl" stroke="none" fill="var(--color-ivory)" fillOpacity={0.08} connectNulls={false} isAnimationActive={false} />
              <Line data={recSeries} type="stepAfter" dataKey="c" stroke="var(--color-ivory-2)" strokeWidth={1.25} strokeDasharray="4 3" dot={false} connectNulls={false} isAnimationActive={false} />
              <Line data={liveSeries} type="monotone" dataKey="p" stroke="var(--color-ivory)" strokeWidth={1.75} dot={false} connectNulls={false} isAnimationActive={false} />
              <Line data={liveSeries} type="monotone" dataKey="pf" stroke="var(--color-ink)" strokeWidth={3} strokeDasharray="2 5" dot={false} connectNulls={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {!nothing && (chart.notes.length > 0 || failedSince) && (
        <ul className="mt-3 space-y-1 text-xs leading-relaxed text-mute">
          {failedSince && <li className="text-coral">• تعذّر تجديد ملف الشموع منذ {fmt.format(new Date(failedSince))}{record.asof ? `؛ المعروض آخر نسخة وصلت (حُدّثت ${record.asof})` : ''}. يُعاد الطلب كل دقيقة.</li>}
          {chart.notes.map((n) => <li key={n}>• {n}</li>)}
        </ul>
      )}
      <p className="mt-3 text-xs leading-relaxed text-mute">خطان لمصدرين: الرمادي المتقطع سجل الشموع من Yahoo، والفاتح المتصل عيّنات أبيان التي شهدتها الصفحة، ويُنقَّط حيث تكررت القيمة نفسها. زمن العيّنة هو زمن تسجيلها في الصفحة لا زمن السعر عند أبيان، وتأخر أبيان غير مقاس. الفجوات تبقى فجوات ولا تُوصل، والمنطقة المظللة هي ما لم يصل بعد.</p>
    </article>
  )
}
