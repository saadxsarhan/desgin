import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { lineLabel } from '@/components/fan-chart'
import { useTicks } from '@/lib/ticks'
import { nyNow, sessionName } from '@/lib/market'

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false })
const minutesNY = (ms: number) => { const [h, m] = fmt.format(new Date(ms)).split(':').map(Number); return h * 60 + m }

export function LiveLine({ symbol, lastClose, orHigh, orLow }: { symbol: string; lastClose?: number; orHigh?: number; orLow?: number }) {
  const ticks = useTicks(symbol)
  const clock = nyNow()
  const data = ticks.map(([t, p]) => ({ t, m: minutesNY(t), p }))
  const todayOr = data.filter((d) => d.m >= 570 && d.m < 585)
  const liveHigh = todayOr.length >= 2 ? Math.max(...todayOr.map((d) => d.p)) : undefined
  const liveLow = todayOr.length >= 2 ? Math.min(...todayOr.map((d) => d.p)) : undefined
  const first = data[0]?.p, last = data[data.length - 1]?.p
  const chg = first && last ? ((last / first - 1) * 100) : null
  const ys = [...data.map((d) => d.p), lastClose, liveHigh, liveLow].filter((x): x is number => typeof x === 'number' && isFinite(x))
  const lo = ys.length ? Math.min(...ys) : 0, hi = ys.length ? Math.max(...ys) : 1
  const pad = Math.max((hi - lo) * 0.15, (hi || 1) * 0.002)
  const domainX = clock.session === 'pre' || (data.length && data[0].m < 570) ? [240, 1200] : [570, clock.session === 'after' ? 1200 : 960]

  return (
    <article className="rounded-hero bg-ink-2/60 p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">جلسة اليوم مباشرة <span className="text-xs font-normal text-mute">خط من سعر أبيان كل دقيقة</span></h2>
        <span className="num text-xs text-mute">{data.length ? `${data.length} نقطة منذ ${fmt.format(new Date(data[0].t))} نيويورك${chg !== null ? ` · ${chg >= 0 ? '+' : ''}${chg.toFixed(2)}% منذ أول نقطة` : ''}` : sessionName[clock.session]}</span>
      </div>
      {data.length < 2 ? (
        <p className="mt-4 text-sm leading-relaxed text-mute">{clock.session === 'closed' ? 'السوق مغلق. يبدأ الخط مع أول سعر يصل من أبيان في جلسة ما قبل الافتتاح عند 4:00 صباحاً نيويورك، ما دامت الصفحة مفتوحة.' : 'يبدأ الرسم بعد دقيقتين من فتح الصفحة، مع أول سعرين من أبيان. ما فاتك قبل فتح الصفحة لا يُرسم.'}</p>
      ) : (
        <div className="mt-4 h-[220px]" dir="ltr" role="img" aria-label={`خط سعر ${symbol} اليوم من ${data.length} نقطة`}>
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 10, right: 52, bottom: 0, left: 12 }}>
              <XAxis dataKey="m" type="number" domain={domainX} ticks={[240, 360, 480, 570, 660, 780, 900, 960, 1080, 1200].filter((v) => v >= domainX[0] && v <= domainX[1])} tickFormatter={(v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`} tickLine={false} axisLine={{ stroke: 'var(--color-ink-4)' }} />
              <YAxis orientation="right" domain={[lo - pad, hi + pad]} tickLine={false} axisLine={false} width={50} tickFormatter={(v) => (hi - lo > 5 ? v.toFixed(0) : v.toFixed(2))} />
              <Tooltip cursor={{ stroke: 'var(--color-ivory-2)', strokeDasharray: '3 3' }} content={({ active, payload }) => { if (!active || !payload?.length) return null; const d = payload[0].payload as (typeof data)[number]; return <div dir="rtl" className="num rounded-xl bg-ivory px-3 py-2 text-xs text-ink shadow-lg">{fmt.format(new Date(d.t))} نيويورك · {d.p.toFixed(2)}</div> }} />
              {lastClose && <ReferenceLine y={lastClose} stroke="var(--color-mute)" strokeDasharray="2 4" label={lineLabel(`آخر إغلاق ${lastClose}`, 'var(--color-mute)')} />}
              {liveHigh && <ReferenceLine y={liveHigh} stroke="var(--chart-target)" strokeDasharray="6 4" label={lineLabel(`قمة نطاق اليوم ${liveHigh.toFixed(2)} تقريبي`, 'var(--chart-target)')} />}
              {liveLow && <ReferenceLine y={liveLow} stroke="var(--chart-stop)" strokeDasharray="6 4" label={lineLabel(`قاع نطاق اليوم ${liveLow.toFixed(2)} تقريبي`, 'var(--chart-stop)', false)} />}
              {!liveHigh && orHigh && orLow && <ReferenceLine y={orHigh} stroke="var(--color-ink-4)" label={lineLabel(`قمة نطاق الجلسة السابقة ${orHigh}`, 'var(--color-mute)')} />}
              <ReferenceLine x={570} stroke="var(--color-ink-4)" />
              <ReferenceLine x={960} stroke="var(--color-ink-4)" />
              <Line type="monotone" dataKey="p" stroke="var(--color-ivory)" strokeWidth={1.75} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-mute">نقطة كل دقيقة من قيمة أبيان الإرشادية، تُحفظ في حسابك فلا تضيع عند التحديث. الخط يبدأ من لحظة فتح الصفحة ولا يملأ ما قبلها. نطاق اليوم يُقدَّر من نقاط 9:30 إلى 9:45 وهو تقريبي.</p>
    </article>
  )
}
