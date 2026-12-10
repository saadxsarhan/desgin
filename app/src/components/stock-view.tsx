import { toast } from 'sonner'
import { IconCopy, IconShieldCheck, IconShieldX, IconShieldQuestion } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tooltip'
import { DailyChart } from '@/components/daily-chart'
import { LiveBadge, LivePrice } from '@/components/live'
import { useLivePrice, useShariah, type Shariah } from '@/lib/live-price'
import { setupName, useBars, type Stock } from '@/lib/universe'

function ShariahBadge({ s }: { s: Shariah }) {
  if (s.state === 'static') return <Tip label="التصنيف الشرعي يُقرأ من أبيان عند فتح الصفحة في claude.ai"><span className="rounded-full bg-ink-3 px-2 py-0.5 text-xs text-mute">الشرعية: من أبيان</span></Tip>
  if (s.state === 'waiting') return <span className="rounded-full bg-ink-3 px-2 py-0.5 text-xs text-mute">يقرأ التصنيف الشرعي</span>
  if (s.state === 'none') return <span className="inline-flex items-center gap-1 rounded-full bg-ink-3 px-2 py-0.5 text-xs text-mute"><IconShieldQuestion size={12} /> بلا تصنيف شرعي منشور</span>
  if (s.state === 'error') return <span className="rounded-full bg-ink-3 px-2 py-0.5 text-xs text-mute">التصنيف الشرعي غير متاح الآن</span>
  const halal = s.compliant
  const label = s.status === 'HALAL' ? 'حلال' : s.status === 'NOT_HALAL' || s.status === 'NOT HALAL' ? 'غير حلال' : s.status === 'DOUBTFUL' ? 'مشتبه' : s.status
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

const pctOf = (a: number, b: number) => `${((a / b - 1) * 100).toFixed(0)}%`

export function StockView({ symbol, stock, builtAt }: { symbol: string; stock?: Stock; builtAt: string }) {
  const live = useLivePrice(symbol)
  const shariah = useShariah(symbol)
  const bars = useBars(symbol)
  const ask = `حلّل ${symbol} بسلسلة المهارات: المسح ثم الأخبار ثم الدخول ثم الخروج ثم آلة الزمن، وأعطني قراراً واحداً.`
  const copy = () => navigator.clipboard?.writeText(ask).then(() => toast('نُسخ الطلب', { description: 'ألصقه في محادثة Claude لتشغيل التحليل الكامل.' })).catch(() => toast(ask))

  const trend = stock ? (stock.px > stock.ma20 && stock.ma20 > stock.ma50 ? 'صاعد' : stock.px < stock.ma20 && stock.ma20 < stock.ma50 ? 'هابط' : 'متذبذب') : null
  const read = stock
    ? trend === 'هابط'
      ? `السهم تحت متوسطَي 20 و50 يوماً، والاتجاه هابط. مهارات الحزمة تتداول الجانب الطويل فقط، فالإعداد الوحيد المقبول هنا ارتداد من التشبع البيعي بوقف ضيق.`
      : trend === 'صاعد'
        ? `السهم فوق متوسطَيه والاتجاه صاعد. اختراق قمة 20 يوماً عند ${stock.hi20} أو اختراق النطاق الافتتاحي هما إعدادا الحزمة لهذا الوضع.`
        : `السهم بين متوسطَيه بلا اتجاه واضح. انتظر إغلاقاً فوق ${stock.ma20} مع حجم، وإلا فلا إعداد.`
    : null

  return (
    <>
      <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <article className="relative overflow-hidden rounded-hero bg-ink-2 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3 text-sm text-mute">
                <span dir="ltr" className="num text-base font-semibold text-ivory">{symbol}</span>
                {stock && <span className="truncate">{stock.n}</span>}
                <ShariahBadge s={shariah} />
                <LiveBadge live={live} />
              </div>
              <h1 className="mt-3 text-4xl font-semibold leading-tight sm:text-5xl">{stock ? (trend === 'هابط' ? 'اتجاه هابط.' : trend === 'صاعد' ? 'اتجاه صاعد.' : 'بلا اتجاه.') : 'سهم خارج قاعدة التحليل.'}</h1>
              <p className="mt-3 max-w-prose text-base leading-relaxed text-ivory-2">
                {read ?? 'السعر والتصنيف الشرعي يُقرآن مباشرة من أبيان. التحليل الفني متاح لأكبر 500 شركة أمريكية سيولةً، وهذا الرمز ليس بينها.'}
              </p>
            </div>
            <LivePrice live={live} staticPrice={stock?.px ?? 0} prevClose={stock?.pc ?? stock?.px ?? 0} staticLabel={stock ? `إغلاق ${bars?.[bars.length - 1]?.d ?? ''}` : 'لا سعر محفوظ'} />
          </div>

          {bars && bars.length > 0 && (
            <div className="mt-6">
              <div className="flex items-baseline justify-between"><h2 className="text-sm font-medium text-ivory-2">ثلاثة أشهر، شمعة لكل يوم</h2><span className="text-xs text-mute">الخط الذهبي متوسط 20 يوماً</span></div>
              <div className="mt-3"><DailyChart bars={bars} low52={stock?.lo52} label={`شموع ${symbol} اليومية لثلاثة أشهر`} /></div>
            </div>
          )}
          {bars === null && <div className="mt-6 rounded-2xl bg-ink-3/60 p-5 text-sm text-mute">لا شموع محفوظة لهذا الرمز. اطلب تحليله في المحادثة وسأضيفه.</div>}

          {stock && (
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {stock.setups.length ? stock.setups.map((k) => <span key={k} className="rounded-full bg-saffron/15 px-3 py-1 text-xs text-saffron-2">{setupName[k] ?? k}</span>) : <span className="rounded-full bg-ink-3 px-3 py-1 text-xs text-mute">لا إعداد من إعدادات الماسح اليوم</span>}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button onClick={copy}><IconCopy /> انسخ طلب التحليل الكامل</Button>
            <span className="text-xs text-mute">آلة الزمن والأخبار والقرار تحتاج تشغيل المهارات في المحادثة.</span>
          </div>
        </article>

        <aside className="rounded-hero bg-ink-2/60 p-6">
          <h2 className="text-base font-semibold">ما تقرؤه هنا</h2>
          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-ivory-2">
            <li><span className="text-ivory">السعر</span> من أبيان كل دقيقة أثناء الجلسات، وإلا آخر إغلاق محفوظ.</li>
            <li><span className="text-ivory">التصنيف الشرعي</span> من فحص أبيان وفق معايير أيوفي، ويُحدَّث يومياً.</li>
            <li><span className="text-ivory">الشموع والمؤشرات</span> من بيانات Yahoo المجانية، حُسبت {builtAt ? `في ${builtAt.slice(0, 10)}` : ''}.</li>
            <li><span className="text-ivory">الإعدادات</span> هي نفس قواعد مهارة الماسح: اختراق 20 يوماً، علم صاعد، استعادة المتوسط، تشبع بيعي وارتداده.</li>
          </ul>
          <p className="mt-5 text-xs leading-relaxed text-mute">تحليل تعليمي لا توصية. لا يُوضع أمر إلا عبر مدير المخاطر ونعم صريحة منك.</p>
        </aside>
      </section>

      {stock && (
        <section className="mt-6 grid border-y border-ink-4 sm:grid-cols-3 lg:grid-cols-6">
          <Kpi label="متوسط 20 يوماً" value={stock.ma20.toFixed(2)} sub={`السعر ${stock.px >= stock.ma20 ? 'فوقه' : 'تحته'} بـ ${pctOf(stock.px, stock.ma20).replace('-', '')}`} tone={stock.px >= stock.ma20 ? 'up' : 'down'} />
          <Kpi label="متوسط 50 يوماً" value={stock.ma50.toFixed(2)} sub={`السعر ${stock.px >= stock.ma50 ? 'فوقه' : 'تحته'} بـ ${pctOf(stock.px, stock.ma50).replace('-', '')}`} tone={stock.px >= stock.ma50 ? 'up' : 'down'} />
          <Kpi label="RSI لأربعة عشر يوماً" value={stock.rsi ?? '—'} sub={stock.rsi == null ? '' : stock.rsi < 30 ? 'تشبع بيعي' : stock.rsi > 70 ? 'تشبع شرائي' : 'منطقة محايدة'} />
          <Kpi label="المدى اليومي ATR" value={stock.atr ?? '—'} sub={stock.atr ? `${((stock.atr / stock.px) * 100).toFixed(1)}% من السعر` : ''} />
          <Kpi label="من قمة ثلاثة أشهر" value={`${stock.from3m}%`} sub={`القمة ${stock.hi3m} · القاع ${stock.lo3m}`} tone={stock.from3m < -10 ? 'down' : undefined} />
          <Kpi label="متوسط الحجم" value={`${stock.avgv} مليون`} sub={`نحو ${stock.dv.toLocaleString('en-US')} مليون دولار يومياً`} />
        </section>
      )}
    </>
  )
}
