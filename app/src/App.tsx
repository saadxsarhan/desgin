import { useState } from 'react'
import { toast } from 'sonner'
import {
  IconCheck, IconX, IconMinus, IconBellRinging, IconReceipt, IconExternalLink, IconMoonStars, IconShieldCheck,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog'
import { Tip } from '@/components/ui/tooltip'
import { BorderBeam } from '@/components/magic/border-beam'
import { ShimmerButton } from '@/components/magic/shimmer-button'
import { CommandPalette, type Cmd } from '@/components/command-palette'
import { RulesDrawer, defaultRules, type Rules } from '@/components/rules-drawer'
import { AppearanceMenu } from '@/components/appearance'
import { FanChart } from '@/components/fan-chart'
import { DailyChart } from '@/components/daily-chart'
import { daily, history, intraday, mc, plan } from '@/data/nvda'
import { useLivePrice } from '@/lib/live-price'
import { nyNow, sessionName } from '@/lib/market'
import { LiveBadge, LivePrice } from '@/components/live'
import { StockView } from '@/components/stock-view'
import { useSymbolRoute, useUniverse } from '@/lib/universe'

const last = daily[daily.length - 1]
const prev = daily[daily.length - 2]
const orHigh = Math.max(...intraday.slice(0, 3).map((b) => b.h))
const orLow = Math.min(...intraday.slice(0, 3).map((b) => b.l))
const ma20 = daily.slice(-20).reduce((s, d) => s + d.c, 0) / 20
const ma50 = daily.slice(-50).reduce((s, d) => s + d.c, 0) / Math.min(50, daily.length)
const high3m = Math.max(...daily.map((d) => d.h))

type Status = 'done' | 'blocked' | 'skipped'
const pipeline: { n: number; name: string; skill: string; status: Status; note: string }[] = [
  { n: 1, name: 'المسح', skill: 'scanner', status: 'done', note: 'النطاق الافتتاحي لأول 15 دقيقة: 130.64 إلى 132.93' },
  { n: 2, name: 'الأخبار', skill: 'news', status: 'done', note: 'تقرير فصلي متأخر وضعف جوهري في الرقابة. خطر فجوة ليلية' },
  { n: 3, name: 'الدخول', skill: 'entry', status: 'blocked', note: 'لم تُغلق أي شمعة فوق 132.93 حتى 3:30. انتهى الإعداد' },
  { n: 4, name: 'الخروج', skill: 'exit', status: 'done', note: 'خطة فرضية: وقف 131.78، هدف 135.23، مخاطرة 1.15 للسهم' },
  { n: 5, name: 'آلة الزمن', skill: 'timemachine', status: 'blocked', note: 'الوقف أولاً في 71% من الإعادات. متوسط R سالب 0.20' },
  { n: 6, name: 'الميزانية', skill: 'budget', status: 'skipped', note: 'لا إشارة دخول، فلا أمر يُحسب حجمه' },
  { n: 7, name: 'المخاطر', skill: 'risk', status: 'skipped', note: 'لم يصل أمر' },
  { n: 8, name: 'الوسيط', skill: 'broker', status: 'skipped', note: 'لم يُوضع أي أمر' },
]

const news = [
  { t: '18:17', src: 'TheStreet', title: 'Citi يخفّض السعر المستهدف لإنفيديا بسبب أزمة الحوكمة', tag: 'محلل', href: 'https://www.thestreet.com/investing/stocks/citi-cuts-nvidia-stock-price-target-over-governance-crisis' },
  { t: '18:45', src: 'Yahoo Finance', title: 'TSMC تهبط 4.9% بعد مراجعة شحنات إنفيديا من تايوان', tag: 'تنظيمي', href: 'https://finance.yahoo.com/markets/stocks/articles/tsmc-stocks-fall-4-91-184553424.html' },
  { t: '18:38', src: 'USA Today', title: 'خبراء: هوانغ ما زال لا غنى عنه رغم الجدل', tag: 'أشخاص', href: 'https://www.usatoday.com/story/money/2026/12/08/jensen-huang-nvidia-ai-chips-indispensable/93129127007/' },
  { t: 'الجمعة', src: 'إفصاح الشركة', title: 'تأخر تقديم التقرير الفصلي 10-Q واكتشاف ضعف جوهري في الرقابة الداخلية', tag: 'إفصاح مهم', href: 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001045810&type=8-K' },
]

const StatusIcon = ({ s }: { s: Status }) =>
  s === 'done' ? <IconCheck size={14} className="text-mint" /> : s === 'blocked' ? <IconX size={14} className="text-coral" /> : <IconMinus size={14} className="text-mute" />

function Kpi({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: string; tone?: 'up' | 'down' }) {
  return (
    <div className="flex flex-col gap-1 border-ink-4 py-4 pe-5 ps-5 first:ps-0 sm:border-e sm:last:border-e-0">
      <div className="text-xs text-mute">{label}</div>
      <div className={`num text-2xl font-light ${tone === 'down' ? 'text-coral' : tone === 'up' ? 'text-mint' : 'text-ivory'}`}>{value}</div>
      {sub && <div className="text-xs text-ivory-2">{sub}</div>}
    </div>
  )
}

export default function App() {
  const [rules, setRules] = useState<Rules>(defaultRules)
  const [symbol, go] = useSymbolRoute('NVDA')
  const universe = useUniverse()
  const stocks = universe?.stocks ?? []
  const live = useLivePrice(symbol === 'NVDA' ? 'NVDA' : '')
  const clock = nyNow()
  const shares = Math.floor(rules.maxLoss / plan.risk_per_share)
  const run = (c: Cmd) => toast(`/${'trader-' + c.hint.replace('trader-', '')}`, { description: `${c.title}: السوق مغلق الآن. يعمل من 9:45 صباحاً بتوقيت نيويورك.`, icon: <c.icon size={18} /> })

  return (
    <main className="mx-auto max-w-7xl px-5 pb-20 pt-6 sm:px-8">
      <header className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-saffron text-ink"><IconMoonStars size={20} /></span>
          <div>
            <div className="text-lg font-semibold leading-tight">غرفة التداول</div>
            <div className="flex items-center gap-2 text-xs text-mute"><span>{sessionName[clock.session]} · نيويورك {clock.label}</span><LiveBadge live={live} /></div>
          </div>
        </div>
        <div className="flex-1 min-w-[16rem]"><CommandPalette onRun={run} stocks={stocks} onPick={go} current={symbol} /></div>
        <div className="flex items-center gap-2">
          <AppearanceMenu />
          <RulesDrawer rules={rules} onChange={setRules} />
          <Tip label="كل الأوامر تجريبية حتى تغيّر ذلك في قواعدك"><span className="inline-flex items-center gap-1.5 rounded-full bg-mint/10 px-3 py-1.5 text-xs text-mint"><IconShieldCheck size={14} /> {rules.paper ? 'ورقي' : 'حقيقي'}</span></Tip>
        </div>
      </header>

      {symbol !== 'NVDA' ? (
        <StockView key={symbol} symbol={symbol} stock={stocks.find((x) => x.s === symbol)} builtAt={universe?.meta.built_at ?? ''} />
      ) : (<>
      <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <article className="relative overflow-hidden rounded-hero bg-ink-2 p-6 sm:p-8">
          <BorderBeam color="var(--chart-stop)" />
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 text-sm text-mute">
                <span dir="ltr" className="num text-base font-semibold text-ivory">NVDA</span>
                <span>إنفيديا</span>
                <span className="rounded-full bg-mint/10 px-2 py-0.5 text-xs text-mint">حلال · A</span>
              </div>
              <h1 className="mt-3 text-4xl font-semibold leading-tight sm:text-5xl">لا صفقة اليوم.</h1>
              <p className="mt-3 max-w-prose text-base leading-relaxed text-ivory-2">
                اختراق النطاق الافتتاحي لم يحدث، وحين أعادت آلة الزمن تشغيل الخطة عشرة آلاف مرة من شموع السهم نفسه، ضُرب الوقف قبل الهدف في سبع من كل عشر إعادات.
              </p>
            </div>
            <LivePrice live={live} staticPrice={last.c} prevClose={prev.c} />
          </div>

          <div className="mt-6">
            <FanChart />
          </div>

          <dl className="num mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
            <div><dt className="text-mute">الهدف أولاً</dt><dd className="text-xl text-saffron-2">{(mc.p_target * 100).toFixed(1)}%</dd></div>
            <div><dt className="text-mute">الوقف أولاً</dt><dd className="text-xl text-coral">{(mc.p_stop * 100).toFixed(1)}%</dd></div>
            <div><dt className="text-mute">مفتوحة حتى الإغلاق</dt><dd className="text-xl">{(mc.p_neither * 100).toFixed(1)}%</dd></div>
            <div><dt className="text-mute">نفس القاعدة في 58 جلسة</dt><dd className="text-xl">{history.triggered} إشارة · {history.target} هدف · {history.stop} وقف</dd></div>
          </dl>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Dialog>
              <DialogTrigger asChild>
                <ShimmerButton><IconReceipt size={18} /> اعرض التذكرة الفرضية</ShimmerButton>
              </DialogTrigger>
              <DialogContent>
                <DialogTitle>تذكرة ورقية، لم تُرسل</DialogTitle>
                <DialogDescription>هكذا كان سيبدو الأمر لو أطلق الإعداد إشارة. مدير الميزانية يحسب الكمية من أقصى خسارة في قواعدك.</DialogDescription>
                <div className="num mt-5 divide-y divide-ink-3 rounded-2xl bg-ink-3/60 text-sm">
                  {[
                    ['الاتجاه', 'شراء'],
                    ['الكمية', `${shares} سهم ($${(shares * plan.entry).toLocaleString('en-US', { maximumFractionDigits: 2 })})`],
                    ['الدخول', `$${plan.entry}`],
                    ['وقف الخسارة', `$${plan.stop}`],
                    ['جني الربح', `$${plan.target}`],
                    ['أقصى خسارة عند الوقف', `$${(shares * plan.risk_per_share).toFixed(2)} من حدك $${rules.maxLoss}`],
                    ['تسوية المركز', 'قبل 3:55 مساءً مهما حدث'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between px-4 py-3"><span className="text-mute">{k}</span><span>{v}</span></div>
                  ))}
                </div>
                <div className="mt-5 flex gap-3">
                  <DialogClose asChild><Button className="flex-1" onClick={() => toast.error('مدير المخاطر: مرفوض', { description: 'لا إشارة دخول اليوم، والسوق مغلق. لم يُرسل شيء.' })}>أرسل للفحص</Button></DialogClose>
                  <DialogClose asChild><Button variant="ghost">أغلق</Button></DialogClose>
                </div>
              </DialogContent>
            </Dialog>
            <Button variant="quiet" onClick={() => toast('ضُبط التنبيه', { description: 'ترنّ عند إغلاق شمعة فوق 132.93 بعد 9:45 غداً.', icon: <IconBellRinging size={18} /> })}><IconBellRinging /> نبّهني غداً عند الاختراق</Button>
          </div>
        </article>

        <aside className="rounded-hero bg-ink-2/60 p-6">
          <h2 className="text-base font-semibold">سلسلة اليوم</h2>
          <p className="mt-1 text-xs text-mute">كل مهارة تقرأ ما كتبته التي قبلها.</p>
          <ol className="mt-5 space-y-0">
            {pipeline.map((p, i) => (
              <li key={p.n} className="relative flex gap-4 pb-5 last:pb-0">
                {i < pipeline.length - 1 && <span className="absolute start-[11px] top-6 h-[calc(100%-1.25rem)] w-px bg-ink-4" />}
                <span className={`relative z-10 grid size-6 shrink-0 place-items-center rounded-full border ${p.status === 'done' ? 'border-mint/50 bg-ink' : p.status === 'blocked' ? 'border-coral/60 bg-ink' : 'border-ink-4 bg-ink'}`}><StatusIcon s={p.status} /></span>
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="num text-xs text-mute">{p.n}</span>
                    <span className={`text-sm font-medium ${p.status === 'skipped' ? 'text-mute' : ''}`}>{p.name}</span>
                    <span dir="ltr" className="text-[11px] text-mute">/{p.skill}</span>
                  </div>
                  <div className="mt-0.5 text-xs leading-relaxed text-ivory-2">{p.note}</div>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </section>

      <section className="mt-6 grid border-y border-ink-4 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="النطاق الافتتاحي" value={<span dir="ltr">{orLow} – {orHigh}</span>} sub="لم يُخترق طوال اليوم" />
        <Kpi label="متوسط 20 يوماً" value={ma20.toFixed(2)} sub={`السعر تحته بـ ${((1 - last.c / ma20) * 100).toFixed(0)}%`} tone="down" />
        <Kpi label="متوسط 50 يوماً" value={ma50.toFixed(2)} sub={`السعر تحته بـ ${((1 - last.c / ma50) * 100).toFixed(0)}%`} tone="down" />
        <Kpi label="من قمة ثلاثة أشهر" value={`${((last.c / high3m - 1) * 100).toFixed(0)}%`} sub={`القمة ${high3m}`} tone="down" />
        <Kpi label="المدى اليومي ATR" value="13.05" sub="وقف 1.15 يساوي 9% منه" />
        <Kpi label="الحجم اليوم" value={`${last.v} مليون`} sub="المتوسط 373 مليون" />
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <article className="rounded-hero bg-ink-2/60 p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold">ثلاثة أشهر، شمعة لكل يوم</h2>
            <span className="text-xs text-mute">الخط الذهبي متوسط 20 يوماً</span>
          </div>
          <div className="mt-4"><DailyChart bars={[...daily]} low52={124.5} label="شموع إنفيديا اليومية لثلاثة أشهر، من 243 إلى 131، تحت متوسط عشرين يوماً" /></div>
        </article>
        <article className="rounded-hero bg-ink-2/60 p-6">
          <h2 className="text-base font-semibold">ما يحرّك السهم</h2>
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
        </article>
      </section>

      </>)}

      <footer className="mt-10 text-xs leading-relaxed text-mute">
        {universe?.meta.count ? `قاعدة التحليل: ${universe.meta.count} سهماً، حُسبت ${universe.meta.built_at.slice(0, 16).replace('T', ' ')} بالتوقيت العالمي. ` : ''}بيانات Yahoo Finance المجانية، متأخرة وغير رسمية. أدوات تعليمية تقرأ وتحسب، لا نصيحة مالية. لا يُوضع أمر إلا بعد موافقة مدير المخاطر ونعم صريحة منك.
      </footer>
    </main>
  )
}
