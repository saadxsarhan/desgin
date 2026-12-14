import { useMemo, useState } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import { IconArrowUpRight, IconArrowDownRight, IconNews, IconRadar2, IconChevronLeft } from '@tabler/icons-react'
import { Tip } from '@/components/ui/tooltip'
import { usePrices } from '@/lib/live-price'
import { tagName } from '@/lib/news'
import { nyNow } from '@/lib/market'
import { useRadar, type RadarList, type RadarRow } from '@/lib/radar'
import { AccuracyCard } from '@/components/accuracy-card'
import type { Rules } from '@/components/rules-drawer'

const pct = (x: number) => `${x > 0 ? '+' : ''}${x.toFixed(1)}%`
const Tone = ({ v, children }: { v: number; children: React.ReactNode }) => <span className={v > 0 ? 'text-mint' : v < 0 ? 'text-coral' : 'text-ivory'}>{children}</span>

function NewsBadge({ r }: { r: RadarRow }) {
  if (!r.news || !r.news.n) return <span className="text-xs text-mute">بلا خبر حديث</span>
  const idx = r.news.index ?? 0
  return (
    <Tip label={r.news.top ?? ''}>
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${idx >= 15 ? 'bg-mint/10 text-mint' : idx <= -15 ? 'bg-coral/15 text-coral' : 'bg-ink-3 text-ivory-2'}`}>
        <IconNews size={12} /> {r.news.n} {r.news.n === 1 ? 'خبر' : 'أخبار'}{r.news.tags[0] ? ` · ${tagName[r.news.tags[0]] ?? r.news.tags[0]}` : ''}
      </span>
    </Tip>
  )
}

function List({ list, kind, prices, go }: { list: RadarList | null; kind: 'pre' | 'open'; prices: ReturnType<typeof usePrices>; go: (s: string) => void }) {
  if (!list) return <p className="mt-6 text-sm text-mute">{kind === 'pre' ? 'لم يُحسب رادار ما قبل الافتتاح بعد. يُحسب عند 9:07 صباحاً بتوقيت نيويورك.' : 'لم يُحسب رادار أول 25 دقيقة بعد. يُحسب عند 9:56 صباحاً بتوقيت نيويورك.'}</p>
  if (!list.rows.length) return <p className="mt-6 text-sm text-mute">لا مرشح يجتاز الشروط في {list.day} عند {list.asof}. يوم هادئ، وهذا خبر أيضاً.</p>
  return (
    <>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 text-xs text-mute">
        <span className="num">جلسة {list.day} · حُسب عند {list.asof} نيويورك · فُحص {list.scanned} سهماً</span>
        <span>{kind === 'pre' ? 'الترتيب: الفجوة × نشاط ما قبل الافتتاح، ويتضاعف مع خبر حديث' : 'الترتيب: الحجم النسبي × الفجوة، يرتفع إن صمد السعر فوق منتصف النطاق، ويتضاعف مع خبر'}</span>
      </div>
      <ol className="mt-3 divide-y divide-ink-3">
        {list.rows.map((r, i) => {
          const live = prices[r.s]?.price
          const liveChg = live ? (live / r.prev_close - 1) * 100 : null
          const p = r.pre, o = r.open
          return (
            <li key={r.s} className="py-3">
              <button onClick={() => go(r.s)} aria-label={`افتح تحليل ${r.s}`} className="group grid w-full grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-2xl px-2 py-1 -mx-2 text-start hover:bg-ink-3/40 focus-visible:bg-ink-3/40">
                <span className="num pt-1 text-sm text-mute">{i + 1}</span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span dir="ltr" className="num text-base font-semibold text-saffron-2 underline decoration-saffron/40 underline-offset-4 group-hover:decoration-saffron">{r.s}</span>
                    <span className="truncate text-sm text-ivory-2">{r.n}</span>
                    <span className="num ms-auto text-sm">
                      {live ? <>الآن {live.toFixed(2)} <Tone v={liveChg ?? 0}>{pct(liveChg ?? 0)}</Tone></> : kind === 'pre' && p ? <>{p.last.toFixed(2)} <Tone v={p.gap}>{pct(p.gap)}</Tone></> : o ? <>{o.last.toFixed(2)} <Tone v={o.chg}>{pct(o.chg)}</Tone></> : null}
                    </span>
                  </span>
                  <span className="num mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mute">
                    {kind === 'pre' && p && (<>
                      <span>فجوة <Tone v={p.gap}>{pct(p.gap)}</Tone> عن إغلاق {r.prev_close}</span>
                      <Tip label="عدد شموع الخمس دقائق التي طُبع فيها تداول قبل الافتتاح اليوم، مقسوماً على متوسطه في نفس النافذة خلال 20 يوماً. Yahoo لا يعطي حجم ما قبل الافتتاح، فهذا أقرب بديل."><span>نشاط {p.activity ?? '؟'}×</span></Tip>
                      <span>مدى {p.range}%</span>
                      <span>آخر طباعة {p.asof}</span>
                    </>)}
                    {kind === 'open' && o && (<>
                      <span>فجوة الافتتاح <Tone v={o.gap}>{pct(o.gap)}</Tone></span>
                      <Tip label={`حجم أول ${o.bars * 5} دقيقة ${o.vol} مليون سهم مقابل متوسط النافذة نفسها في 20 جلسة.`}><span className={o.rvol && o.rvol >= 2 ? 'text-saffron-2' : ''}>حجم نسبي {o.rvol ?? '؟'}×</span></Tip>
                      <span>نطاق {o.or_low} إلى {o.or_high}</span>
                      <span className={o.above_or ? 'text-mint' : o.held ? 'text-ivory-2' : 'text-coral'}>{o.above_or ? <><IconArrowUpRight size={12} className="inline" /> فوق النطاق</> : o.held ? 'صامد فوق المنتصف' : <><IconArrowDownRight size={12} className="inline" /> تحت المنتصف</>}</span>
                      {!o.complete && <span>النافذة لم تكتمل</span>}
                    </>)}
                    <NewsBadge r={r} />
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink-3 px-3 py-1.5 text-xs text-ivory-2 group-hover:bg-saffron group-hover:text-ink">افتح التحليل <IconChevronLeft size={14} /></span>
              </button>
            </li>
          )
        })}
      </ol>
    </>
  )
}

export function RadarView({ go, rules }: { go: (s: string) => void; rules: Rules }) {
  const radar = useRadar()
  const clock = nyNow()
  const [tab, setTab] = useState<'pre' | 'open'>(clock.session === 'pre' || clock.session === 'closed' ? 'pre' : 'open')
  const symbols = useMemo(() => {
    const list = radar?.[tab]?.rows ?? []
    return list.slice(0, 20).map((r) => r.s)
  }, [radar, tab])
  const prices = usePrices(symbols)

  return (
    <section className="mt-8">
      <article className="rounded-hero bg-ink-2 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-mute"><IconRadar2 size={16} className="text-saffron" /> رادار الافتتاح</div>
            <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">من يتحرك قبل الجرس، ومن صمد بعده.</h1>
            <p className="mt-3 max-w-prose text-base leading-relaxed text-ivory-2">ثلاث إشارات تجتمع: فجوة عن إغلاق أمس، مشاركة أعلى من المعتاد في نفس الدقائق من اليوم، وخبر خلال 18 ساعة. الرادار يرشّح ولا يقرر: زر «افتح التحليل» بجانب كل سهم ينقلك إلى صفحته، حيث آلة الزمن وسلسلة الجلسة والتذكرة الورقية.</p>
          </div>
          {radar && <div className="num text-end text-xs text-mute">آخر حساب {radar.ny} نيويورك<br />تُفحص الصفحة كل دقيقة، وأسعار القائمة من أبيان</div>}
        </div>

        <Tabs.Root value={tab} onValueChange={(v) => setTab(v as 'pre' | 'open')} className="mt-6">
          <Tabs.List className="inline-grid grid-cols-2 gap-1 rounded-full bg-ink-3 p-1">
            {(['pre', 'open'] as const).map((k) => (
              <Tabs.Trigger key={k} value={k} className="rounded-full px-5 py-2 text-sm text-mute data-[state=active]:bg-ink-2 data-[state=active]:text-ivory data-[state=active]:shadow">
                {k === 'pre' ? 'قبل الافتتاح' : 'أول 25 دقيقة'}{radar?.[k]?.rows?.length ? <span className="num ms-2 rounded-full bg-saffron/15 px-1.5 text-xs text-saffron-2">{radar[k]!.rows.length}</span> : null}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          <Tabs.Content value="pre">{radar === undefined ? <div className="mt-6 h-24 animate-pulse rounded-2xl bg-ink-3/60" /> : <List list={radar?.pre ?? null} kind="pre" prices={prices} go={go} />}</Tabs.Content>
          <Tabs.Content value="open">{radar === undefined ? <div className="mt-6 h-24 animate-pulse rounded-2xl bg-ink-3/60" /> : <List list={radar?.open ?? null} kind="open" prices={prices} go={go} />}</Tabs.Content>
        </Tabs.Root>

        <div className="mt-6 grid gap-4 text-xs leading-relaxed text-mute sm:grid-cols-3">
          <div><span className="text-ivory-2">الفجوة:</span> آخر سعر قبل الافتتاح أو سعر الافتتاح مقابل إغلاق أمس. يستحق النظر من 1% قبل الافتتاح، ومن 2% عند الجرس.</div>
          <div><span className="text-ivory-2">الحجم النسبي:</span> حجم أول 25 دقيقة على متوسط الدقائق نفسها في 20 جلسة. ضعفان فأكثر مع صمود فوق منتصف النطاق هو ما تبحث عنه. قبل الافتتاح يُستبدل بنشاط الطباعات لأن Yahoo لا يعطي حجمه.</div>
          <div><span className="text-ivory-2">الخبر:</span> عناوين آخر 18 ساعة بوسمها وميولها. فجوة بلا خبر تُغلق غالباً. تحليل تعليمي، لا توصية.</div>
        </div>
      </article>
      <div className="mt-6"><AccuracyCard rules={rules} /></div>
    </section>
  )
}
