import { IconShieldCheck, IconShieldX, IconShieldQuestion } from '@tabler/icons-react'
import { Tip } from '@/components/ui/tooltip'
import { DailyChart } from '@/components/daily-chart'
import { LiveBadge, LivePrice } from '@/components/live'
import { DecisionHero, Ladder, ladder } from '@/components/decision'
import { useLivePrice, useShariah, type Shariah } from '@/lib/live-price'
import { setupName, useBars, type Stock } from '@/lib/universe'
import { useAnalysis, useSessions, useToday } from '@/lib/timemachine'
import { useNews } from '@/lib/news'
import { NewsCard } from '@/components/news-card'
import { SummaryCard } from '@/components/summary'
import { LiveLine } from '@/components/live-line'
import { useTickRecorder } from '@/lib/ticks'
import type { Rules } from '@/components/rules-drawer'
import { useEffect } from 'react'
import { toast } from 'sonner'

export type Focus = { id: string; n: number }
const stepOf: Record<string, number> = { news: 2, entry: 3, exit: 4, timemachine: 5, budget: 6, risk: 7 }

export type NewsItem = { t: string; src: string; title: string; tag: string; href: string }

function ShariahBadge({ s }: { s: Shariah }) {
  if (s.state === 'static') return <Tip label="التصنيف الشرعي يُقرأ من أبيان عند فتح الصفحة في claude.ai"><span className="rounded-full bg-ink-3 px-2 py-0.5 text-xs text-mute">الشرعية: من أبيان</span></Tip>
  if (s.state === 'waiting') return <span className="rounded-full bg-ink-3 px-2 py-0.5 text-xs text-mute">يقرأ التصنيف الشرعي</span>
  if (s.state === 'none') return <span className="inline-flex items-center gap-1 rounded-full bg-ink-3 px-2 py-0.5 text-xs text-mute"><IconShieldQuestion size={12} /> بلا تصنيف شرعي منشور</span>
  if (s.state === 'error') return <span className="rounded-full bg-ink-3 px-2 py-0.5 text-xs text-mute">التصنيف الشرعي غير متاح الآن</span>
  const halal = s.compliant
  const label = s.status === 'HALAL' ? 'حلال' : s.status.replace('_', ' ') === 'NOT HALAL' ? 'غير حلال' : s.status === 'DOUBTFUL' ? 'مشتبه' : s.status
  return (
    <Tip label={<span className="num">نشاط غير متوافق {s.business ?? '؟'}% · دين ربوي {s.debt ?? '؟'}% · استثمار ربوي {s.invest ?? '؟'}% · تقرير {s.date ?? ''}. فحص وفق معايير أيوفي من مزوّد أبيان، وليس فتوى.</span>}>
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${halal ? 'bg-mint/10 text-mint' : 'bg-coral/15 text-coral'}`}>
        {halal ? <IconShieldCheck size={12} /> : <IconShieldX size={12} />} {label}{s.rank ? ` · ${s.rank}` : ''}
      </span>
    </Tip>
  )
}

function Kpi({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: string; tone?: 'up' | 'down' }) {
  return (
    <div className="flex flex-col gap-1 border-ink-4 py-4 pe-5 ps-5 first:ps-0 sm:border-e sm:last:border-e-0">
      <div className="text-xs text-mute">{label}</div>
      <div className={`num text-2xl font-light ${tone === 'down' ? 'text-coral' : tone === 'up' ? 'text-mint' : 'text-ivory'}`}>{value}</div>
      {sub && <div className="text-xs text-ivory-2">{sub}</div>}
    </div>
  )
}
const pctOf = (a: number, b: number) => `${Math.abs((a / b - 1) * 100).toFixed(0)}%`

export function StockView({ symbol, stock, builtAt, rules, focus }: { symbol: string; stock?: Stock; builtAt: string; rules: Rules; focus?: Focus }) {
  const live = useLivePrice(symbol)
  const shariah = useShariah(symbol)
  const bars = useBars(symbol)
  const sessions = useSessions(symbol)
  const today = useToday(symbol)
  const a = useAnalysis(sessions, rules, today)
  const nw = useNews(symbol)
  useTickRecorder({ symbol, price: 'price' in live ? live.price : undefined, at: 'at' in live ? live.at : undefined }, {})
  const newsNote = nw?.data?.sentiment ? `${nw.data.items.length} عنواناً، ميول ${nw.data.sentiment.index > 0 ? '+' : ''}${nw.data.sentiment.index.toFixed(0)} من 100` : undefined
  const steps = a ? ladder(a, rules, newsNote) : null

  // A palette command scrolls to the card that already answers it and repeats that step's current reading. Nothing runs
  // outside this page: the reading comes from the analysis above, computed from the loaded files and the live price.
  useEffect(() => {
    if (!focus) return
    const target = focus.id === 'news' ? 'card-news' : focus.id === 'alerts' || focus.id === 'timemachine' ? 'card-decision' : 'card-ladder'
    document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    const n = stepOf[focus.id]
    if (n && steps) {
      const st = steps.find((x) => x.n === n)
      const li = document.querySelector(`#card-ladder li[data-step="${n}"]`) as HTMLElement | null
      if (li) { li.dataset.hot = 'true'; window.setTimeout(() => { delete li.dataset.hot }, 2400) }
      if (st) toast(`${st.n}. ${st.name} · ${symbol}`, { description: `${st.status === 'done' ? 'تمّت' : st.status === 'blocked' ? 'موقوفة' : 'لم تُحسب بعد'}: ${st.note}`, duration: 9000 })
    } else if (focus.id === 'alerts') toast('التنبيه من زر «نبّهني عند الاختراق» في بطاقة القرار', { description: 'يراقب سعر أبيان الإرشادي والصفحة مفتوحة على السهم.' })
    else if (!a) toast(`لا تحليل لـ ${symbol}`, { description: stock ? 'شموع الجلسات لم تُحمَّل بعد.' : 'الرمز خارج قاعدة التحليل المحفوظة: السعر والتصنيف الشرعي من أبيان فقط.' })
  }, [focus]) // eslint-disable-line react-hooks/exhaustive-deps

  const trend = stock ? (stock.px > stock.ma20 && stock.ma20 > stock.ma50 ? 'صاعد' : stock.px < stock.ma20 && stock.ma20 < stock.ma50 ? 'هابط' : 'متذبذب') : null
  const header = (
    <div className="flex flex-wrap items-center gap-3 text-sm text-mute">
      <span dir="ltr" className="num text-base font-semibold text-ivory">{symbol}</span>
      {stock && <span className="truncate">{stock.n}</span>}
      <ShariahBadge s={shariah} />
      <LiveBadge live={live} />
    </div>
  )
  const price = <LivePrice live={live} staticPrice={stock?.px ?? 0} prevClose={stock?.pc ?? stock?.px ?? 0} staticLabel={stock ? `إغلاق ${bars?.[bars.length - 1]?.d ?? ''}` : 'لا سعر محفوظ'} />

  return (
    <>
      <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_20rem]">
        {a ? (
          <>
            <DecisionHero symbol={symbol} a={a} rules={rules} header={header} price={price} livePrice={'price' in live && live.price ? live.price : undefined} />
            <Ladder steps={ladder(a, rules, newsNote ?? (nw?.data?.sentiment ? `${nw.data.items.length} عنواناً، ميول ${nw.data.sentiment.index > 0 ? '+' : ''}${nw.data.sentiment.index.toFixed(0)}. الإفصاحات تُقرأ في المحادثة` : undefined))} />
          </>
        ) : (
          <>
            <article className="relative overflow-hidden rounded-hero bg-ink-2 p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  {header}
                  <h1 className="mt-3 text-4xl font-semibold leading-tight sm:text-5xl">{sessions === undefined && stock ? 'يحسب آلة الزمن.' : stock ? (trend === 'هابط' ? 'اتجاه هابط.' : trend === 'صاعد' ? 'اتجاه صاعد.' : 'بلا اتجاه.') : 'سهم خارج قاعدة التحليل.'}</h1>
                  <p className="mt-3 max-w-prose text-base leading-relaxed text-ivory-2">
                    {sessions === undefined && stock ? 'تُحمَّل شموع الخمس دقائق لآخر 60 جلسة وتُعاد الصفقة 10,000 مرة في متصفحك.' : stock ? 'لا شموع خمس دقائق كافية لهذا الرمز، فآلة الزمن لا تعمل عليه. المؤشرات اليومية أدناه.' : 'السعر والتصنيف الشرعي يُقرآن مباشرة من أبيان. التحليل الفني متاح لأكبر 500 شركة أمريكية سيولةً، وهذا الرمز ليس بينها.'}
                  </p>
                </div>
                {price}
              </div>
            </article>
            <aside className="rounded-hero bg-ink-2/60 p-6">
              <h2 className="text-base font-semibold">ما تقرؤه هنا</h2>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-ivory-2">
                <li><span className="text-ivory">السعر</span> من أبيان كل دقيقة أثناء الجلسات، وإلا آخر إغلاق محفوظ.</li>
                <li><span className="text-ivory">التصنيف الشرعي</span> من فحص أبيان وفق معايير أيوفي.</li>
                <li><span className="text-ivory">آلة الزمن</span> تعمل في متصفحك على شموع السهم نفسه، لأكبر 500 شركة.</li>
              </ul>
            </aside>
          </>
        )}
      </section>

      {stock && (
        <section className="mt-6 grid border-y border-ink-4 sm:grid-cols-3 lg:grid-cols-6">
          <Kpi label="متوسط 20 يوماً" value={stock.ma20.toFixed(2)} sub={`السعر ${stock.px >= stock.ma20 ? 'فوقه' : 'تحته'} بـ ${pctOf(stock.px, stock.ma20)}`} tone={stock.px >= stock.ma20 ? 'up' : 'down'} />
          <Kpi label="متوسط 50 يوماً" value={stock.ma50.toFixed(2)} sub={`السعر ${stock.px >= stock.ma50 ? 'فوقه' : 'تحته'} بـ ${pctOf(stock.px, stock.ma50)}`} tone={stock.px >= stock.ma50 ? 'up' : 'down'} />
          <Kpi label="RSI لأربعة عشر يوماً" value={stock.rsi ?? '—'} sub={stock.rsi == null ? '' : stock.rsi < 30 ? 'تشبع بيعي' : stock.rsi > 70 ? 'تشبع شرائي' : 'منطقة محايدة'} />
          <Kpi label="المدى اليومي ATR" value={stock.atr ?? '—'} sub={stock.atr && a ? `وقف ${a.plan.risk} يساوي ${((a.plan.risk / stock.atr) * 100).toFixed(0)}% منه` : stock.atr ? `${((stock.atr / stock.px) * 100).toFixed(1)}% من السعر` : ''} />
          <Kpi label="من قمة ثلاثة أشهر" value={`${stock.from3m}%`} sub={`القمة ${stock.hi3m} · القاع ${stock.lo3m}`} tone={stock.from3m < -10 ? 'down' : undefined} />
          <Kpi label="متوسط الحجم" value={`${stock.avgv} مليون`} sub={`نحو ${stock.dv.toLocaleString('en-US')} مليون دولار يومياً`} />
        </section>
      )}

      <section className="mt-6"><LiveLine symbol={symbol} lastClose={stock?.px} orHigh={a?.or_high} orLow={a?.or_low} /></section>

      <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <article className="rounded-hero bg-ink-2/60 p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">ثلاثة أشهر، شمعة لكل يوم{trend ? ` · اتجاه ${trend}` : ''}</h2>
            <span className="text-xs text-mute">الخط الذهبي متوسط 20 يوماً</span>
          </div>
          {bars && bars.length > 0 ? <div className="mt-4"><DailyChart bars={bars} low52={stock?.lo52} label={`شموع ${symbol} اليومية لثلاثة أشهر`} /></div> : <div className="mt-4 rounded-2xl bg-ink-3/60 p-5 text-sm text-mute">لا شموع يومية محفوظة لهذا الرمز.</div>}
          {stock && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {stock.setups.length ? stock.setups.map((k) => <span key={k} className="rounded-full bg-saffron/15 px-3 py-1 text-xs text-saffron-2">{setupName[k] ?? k}</span>) : <span className="rounded-full bg-ink-3 px-3 py-1 text-xs text-mute">لا إعداد من إعدادات الماسح اليومي</span>}
              <span className="text-xs text-mute">حُسبت {builtAt.slice(0, 10)}</span>
            </div>
          )}
        </article>
        <div id="card-news"><NewsCard symbol={symbol} news={nw?.data ?? null} builtAt={nw?.builtAt ?? ''} loading={nw === undefined} freshSince={nw?.freshSince} /></div>
      </section>

      <section className="mt-6">
        <SummaryCard symbol={symbol} a={a} live={live} news={nw?.data ?? null} stock={stock} />
      </section>
    </>
  )
}
