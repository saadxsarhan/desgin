import { toast } from 'sonner'
import { IconCopy, IconShieldCheck, IconShieldX, IconShieldQuestion, IconExternalLink } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tooltip'
import { DailyChart } from '@/components/daily-chart'
import { LiveBadge, LivePrice } from '@/components/live'
import { DecisionHero, Ladder, ladder } from '@/components/decision'
import { useLivePrice, useShariah, type Shariah } from '@/lib/live-price'
import { setupName, useBars, type Stock } from '@/lib/universe'
import { useAnalysis, useSessions } from '@/lib/timemachine'
import type { Rules } from '@/components/rules-drawer'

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

export function StockView({ symbol, stock, builtAt, rules, news, newsNote }: { symbol: string; stock?: Stock; builtAt: string; rules: Rules; news?: NewsItem[]; newsNote?: string }) {
  const live = useLivePrice(symbol)
  const shariah = useShariah(symbol)
  const bars = useBars(symbol)
  const sessions = useSessions(symbol)
  const a = useAnalysis(sessions, rules)
  const ask = `حلّل ${symbol} بسلسلة المهارات: المسح ثم الأخبار ثم الدخول ثم الخروج ثم آلة الزمن، وأعطني قراراً واحداً.`
  const copy = () => navigator.clipboard?.writeText(ask).then(() => toast('نُسخ الطلب', { description: 'ألصقه في محادثة Claude لتشغيل التحليل الكامل مع الأخبار.' })).catch(() => toast(ask))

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
            <DecisionHero symbol={symbol} a={a} rules={rules} header={header} price={price} />
            <Ladder steps={ladder(a, rules, newsNote)} />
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
        <article className="rounded-hero bg-ink-2/60 p-6">
          <h2 className="text-base font-semibold">ما يحرّك السهم</h2>
          {news?.length ? (
            <ul className="mt-4 divide-y divide-ink-3">
              {news.map((n) => (
                <li key={n.title} className="py-3">
                  <a href={n.href} target="_blank" rel="noreferrer" className="group block">
                    <div className="flex items-center gap-2 text-xs text-mute"><span className="num">{n.t}</span><span>{n.src}</span><span className={`ms-auto rounded-full px-2 py-0.5 ${n.tag === 'إفصاح مهم' ? 'bg-coral/15 text-coral' : 'bg-ink-3 text-ivory-2'}`}>{n.tag}</span></div>
                    <div className="mt-1 flex items-start gap-2 text-sm leading-relaxed text-ivory group-hover:text-saffron-2">{n.title}<IconExternalLink size={14} className="mt-1 shrink-0 text-mute opacity-0 group-hover:opacity-100" /></div>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-ivory-2">
              <p>العناوين وإفصاحات 8-K لا تصل إلى الصفحة. مهارة الأخبار تقرؤها في المحادثة وتقول إن كان في الطريق تقرير أرباح أو إيقاف أو طرح.</p>
              <Button variant="quiet" onClick={copy}><IconCopy /> انسخ طلب التحليل مع الأخبار</Button>
            </div>
          )}
        </article>
      </section>
    </>
  )
}
