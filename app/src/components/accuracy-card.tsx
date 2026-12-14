import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { IconTargetArrow } from '@tabler/icons-react'
import { Tip } from '@/components/ui/tooltip'
import { useAccuracy } from '@/lib/accuracy'
import type { Rules } from '@/components/rules-drawer'

const money = (x: number) => `${x < 0 ? '-' : ''}$${Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
const pct = (x: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`)

export function AccuracyCard({ rules }: { rules: Rules }) {
  const a = useAccuracy()
  if (a === undefined) return <article className="rounded-hero bg-ink-2/60 p-6"><div className="h-24 animate-pulse rounded-2xl bg-ink-3/60" /></article>
  if (!a) return <article className="rounded-hero bg-ink-2/60 p-6"><h2 className="text-base font-semibold">دقة الطيار الآلي</h2><p className="mt-3 text-sm text-mute">لم يُحسب بعد. يُحسب بعد إغلاق كل يوم في تشغيل 4:10.</p></article>
  const g = a.with_gate, u = a.without_gate
  const pnl = g.sum_R * rules.maxLoss
  const dd = a.max_drawdown_R * rules.maxLoss
  const data = a.equity.map((e) => ({ ...e, usd: e.cumR * rules.maxLoss }))
  return (
    <article className="rounded-hero bg-ink-2/60 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><IconTargetArrow size={18} className="text-saffron" /><h2 className="text-base font-semibold">دقة الطيار الآلي، آخر {a.days.length} جلسة</h2></div>
        <span className="num text-xs text-mute">{a.symbols.length} سهماً من الرادار والأكثر تداولاً · حُسب {a.built_at.slice(0, 16).replace('T', ' ')} عالمي</span>
      </div>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-ivory-2">نفس قاعدة الطيار مطبّقة على شموع الخمس دقائق الحقيقية يوماً بيوم: اختراق النطاق الافتتاحي، وقف المنتصف، هدف 2R، بوابة آلة الزمن عند شمعة الدخول، وثلاث صفقات في اليوم. الأرقام بالدولار محسوبة على أقصى خسارتك الحالية، {money(rules.maxLoss)} للصفقة.</p>

      <dl className="num mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <div><dt className="text-xs text-mute">صفقات</dt><dd className="text-2xl font-light">{g.trades}</dd></div>
        <div><dt className="text-xs text-mute">نسبة الربح</dt><dd className="text-2xl font-light">{pct(g.win_rate)}</dd></div>
        <div><dt className="text-xs text-mute">متوسط R</dt><dd className={`text-2xl font-light ${(g.avg_R ?? 0) < 0 ? 'text-coral' : 'text-mint'}`}>{g.avg_R == null ? '—' : `${g.avg_R > 0 ? '+' : ''}${g.avg_R.toFixed(2)}`}</dd></div>
        <div><dt className="text-xs text-mute">الناتج بحدك</dt><dd className={`text-2xl font-light ${pnl < 0 ? 'text-coral' : 'text-mint'}`}>{money(pnl)}</dd></div>
        <div><dt className="text-xs text-mute">أعمق تراجع</dt><dd className="text-2xl font-light text-coral">{money(dd)}</dd></div>
        <div><dt className="text-xs text-mute">هدف · وقف · إغلاق</dt><dd className="text-2xl font-light">{g.target} · {g.stop} · {g.close}</dd></div>
      </dl>

      <div className="mt-5 h-[180px]" dir="ltr" role="img" aria-label="منحنى الأرباح التراكمية للطيار الآلي">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 56, bottom: 0, left: 8 }}>
            <XAxis dataKey="day" tickFormatter={(v: string) => v.slice(5)} tickLine={false} axisLine={{ stroke: 'var(--color-ink-4)' }} interval="preserveStartEnd" minTickGap={40} />
            <YAxis orientation="right" tickLine={false} axisLine={false} width={52} tickFormatter={(v) => `$${v}`} />
            <Tooltip content={({ active, payload }) => { if (!active || !payload?.length) return null; const d = payload[0].payload as (typeof data)[number]; return <div dir="rtl" className="num rounded-xl bg-ivory px-3 py-2 text-xs text-ink shadow-lg">{d.day} · تراكمي {d.cumR > 0 ? '+' : ''}{d.cumR}R · {money(d.usd)}</div> }} />
            <ReferenceLine y={0} stroke="var(--color-ink-4)" />
            <Line type="monotone" dataKey="usd" stroke={pnl < 0 ? 'var(--chart-stop)' : 'var(--chart-target)'} strokeWidth={1.75} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 grid gap-3 text-xs leading-relaxed text-mute sm:grid-cols-2">
        <Tip label="كل إشارة اختراق دون بوابة آلة الزمن ودون حد يومي"><div><span className="text-ivory-2">بلا بوابة آلة الزمن:</span> {u.trades} إشارة، ربح {pct(u.win_rate)}، متوسط R {u.avg_R == null ? '—' : u.avg_R.toFixed(2)}، مجموع {u.sum_R > 0 ? '+' : ''}{u.sum_R}R.</div></Tip>
        <div><span className="text-ivory-2">بالبوابة والحد اليومي:</span> {g.trades} صفقة، مجموع {g.sum_R > 0 ? '+' : ''}{g.sum_R}R. الفرق بين السطرين هو ما تضيفه آلة الزمن.</div>
      </div>

      {a.days.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-ivory-2">آخر عشرة أيام</summary>
          <ul className="num mt-2 divide-y divide-ink-3 text-sm">
            {a.days.slice(-10).reverse().map((d) => <li key={d.day} className="flex items-center gap-4 py-2"><span className="text-mute">{d.day}</span><span>{d.taken} من {d.signals} إشارة</span><span className={`ms-auto ${d.sumR < 0 ? 'text-coral' : d.sumR > 0 ? 'text-mint' : ''}`}>{d.sumR > 0 ? '+' : ''}{d.sumR}R · {money(d.sumR * rules.maxLoss)}</span></li>)}
          </ul>
        </details>
      )}
      <p className="mt-4 text-xs leading-relaxed text-mute">إعادة على الماضي بإغلاق شمعة 5 دقائق وبيانات Yahoo، بينما الطيار الحي يدخل بسعر أبيان بالدقيقة، فتوقّع نتائج أدنى قليلاً في الحي. لا عمولات ولا انزلاق في هذه الأرقام. تعليمي، لا توصية.</p>
    </article>
  )
}
