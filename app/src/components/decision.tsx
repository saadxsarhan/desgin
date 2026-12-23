import { toast } from 'sonner'
import { IconCheck, IconX, IconMinus, IconBellRinging, IconReceipt } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog'
import { BorderBeam } from '@/components/magic/border-beam'
import { ShimmerButton } from '@/components/magic/shimmer-button'
import { FanChart } from '@/components/fan-chart'
import { barClock, verdictAr, type Analysis } from '@/lib/timemachine'
import type { Rules } from '@/components/rules-drawer'
import { decisionError } from '@/lib/confidence'
import { Tip } from '@/components/ui/tooltip'
import { usePaper } from '@/lib/paper'
import { nyNow } from '@/lib/market'
import { useState } from 'react'
import { ALERT_LIMITS, askNotify, clearAlert, setAlert, useAlerts, useBreakoutWatch } from '@/lib/alerts'

type Status = 'done' | 'blocked' | 'skipped'
const StatusIcon = ({ s }: { s: Status }) =>
  s === 'done' ? <IconCheck size={14} className="text-mint" /> : s === 'blocked' ? <IconX size={14} className="text-coral" /> : <IconMinus size={14} className="text-mute" />

export function ladder(a: Analysis, rules: Rules, newsNote?: string) {
  const sim = a.sim
  const lv = sim ? sim.p_target / Math.max(1e-9, sim.p_target + sim.p_stop) : null
  const steps: { n: number; name: string; skill: string; status: Status; note: string }[] = [
    { n: 1, name: 'المسح', skill: 'scanner', status: 'done', note: `النطاق الافتتاحي لأول 15 دقيقة: ${a.or_low} إلى ${a.or_high}` },
    { n: 2, name: 'الأخبار', skill: 'news', status: newsNote ? 'done' : 'skipped', note: newsNote ?? 'تُقرأ في المحادثة: العناوين وإفصاحات 8-K لا تصل إلى الصفحة' },
    { n: 3, name: 'الدخول', skill: 'entry', status: a.entry.status === 'triggered' ? 'done' : a.entry.status === 'waiting' || a.entry.status === 'forming' ? 'skipped' : 'blocked', note: a.entry.status === 'triggered' ? `أغلقت شمعة ${a.entry.time} فوق ${a.or_high} عند ${a.entry.price}` : a.entry.status === 'waiting' ? `ينتظر إغلاق شمعة فوق ${a.or_high}، آخر شمعة ${barClock(a.bars_seen - 1)}` : a.entry.status === 'forming' ? 'النطاق الافتتاحي يتكوّن' : `لم تُغلق أي شمعة فوق ${a.or_high} حتى 3:30. انتهى الإعداد` },
    { n: 4, name: 'الخروج', skill: 'exit', status: a.plan.ok ? 'done' : a.entry.status === 'forming' ? 'skipped' : 'blocked', note: a.plan.ok ? `${a.entry.status === 'triggered' ? 'خطة' : 'خطة فرضية'}: وقف ${a.plan.stop}، هدف ${a.plan.target}، مخاطرة ${a.plan.risk} للسهم` : a.plan.why ?? 'لا خطة' },
    { n: 5, name: 'آلة الزمن', skill: 'timemachine', status: sim ? (lv !== null && lv >= 1 / (1 + sim.r_at_target) ? 'done' : 'blocked') : 'skipped', note: sim ? `الوقف أولاً في ${Math.round(sim.p_stop * 100)}% من الإعادات. متوسط R ${sim.avg_R >= 0 ? '+' : ''}${sim.avg_R.toFixed(2)}` : 'بلا خطة صالحة' },
    { n: 6, name: 'الميزانية', skill: 'budget', status: a.entry.status === 'triggered' ? (a.budget.ok ? 'done' : 'blocked') : 'skipped', note: a.entry.status !== 'triggered' ? 'لا إشارة دخول، فلا أمر يُحسب حجمه' : a.budget.ok ? `${a.budget.shares} سهم بـ $${a.budget.cost.toLocaleString('en-US')}، حدّدها ${a.budget.decided}` : a.budget.why ?? '' },
    { n: 7, name: 'المخاطر', skill: 'risk', status: a.entry.status !== 'triggered' ? 'skipped' : a.risk.pass ? 'done' : 'blocked', note: a.entry.status !== 'triggered' ? 'لم يصل أمر' : a.risk.pass ? `ضمن الحدود: خسارة ${a.budget.loss} من ${rules.maxLoss}` : a.risk.reasons.filter((r) => !r.startsWith('لا إشارة')).join('، ') },
    { n: 8, name: 'الوسيط', skill: 'broker', status: 'skipped', note: 'لم يُوضع أي أمر' },
  ]
  return steps
}

export function DecisionHero({ symbol, a, rules, header, price, livePrice }: { symbol: string; a: Analysis; rules: Rules; header: React.ReactNode; price: React.ReactNode; livePrice?: number }) {
  const sim = a.sim
  const paper = usePaper()
  const [confirmOff, setConfirmOff] = useState(false)
  const session = nyNow().session
  const alreadyOpen = paper?.state.trades.some((t) => t.status === 'open' && t.symbol === symbol)
  const fill = livePrice && session !== 'closed' ? livePrice : a.plan.entry
  const paperRisk = fill - a.plan.stop
  const paperQty = paperRisk > 0 ? Math.min(a.budget.shares || 0, Math.floor(rules.maxLoss / paperRisk)) : 0
  const offRules = !a.risk.pass
  const openPaper = async () => {
    if (!paper || !paper.state.ready) return toast.error('الدفتر الورقي غير جاهز')
    if (paperQty < 1) return toast.error('لا كمية تناسب أقصى خسارة عند هذا السعر')
    if (offRules && !confirmOff) { setConfirmOff(true); return }
    await paper.open({ symbol, qty: paperQty, entry: Math.round(fill * 100) / 100, stop: a.plan.stop, target: a.plan.target, flagged: offRules ? 'خارج القواعد' : undefined, source: 'manual', pt: sim ? Math.round(sim.p_target * 1000) / 1000 : undefined, ps: sim ? Math.round(sim.p_stop * 1000) / 1000 : undefined, note: a.entry.status === 'triggered' ? `إشارة ${a.entry.time}` : 'دخول يدوي بلا إشارة' }, rules.budget)
    setConfirmOff(false)
    toast.success('فُتح مركز ورقي', { description: `${paperQty} ${symbol} عند ${fill.toFixed(2)}، وقف ${a.plan.stop}، هدف ${a.plan.target}. يتابعه الدفتر بسعر أبيان.` })
  }
  const fan = sim ? sim.bands.map((b, j) => ({ t: barClock(a.entry.bar + j), p5: b[0], p25: b[1], p50: b[2], p75: b[3], p95: b[4] })) : []
  const shares = a.budget.shares
  return (
    <article id="card-decision" className="relative overflow-hidden rounded-hero bg-ink-2 p-6 sm:p-8">
      <BorderBeam color={a.decision === 'go' ? 'var(--chart-target)' : 'var(--chart-stop)'} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {header}
          <h1 className="mt-3 text-4xl font-semibold leading-tight sm:text-5xl">{a.headline}</h1>
          <p className="mt-3 max-w-prose text-base leading-relaxed text-ivory-2">{a.read}</p>
        </div>
        {price}
      </div>

      {sim && (
        <>
          <div className="mt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-sm font-medium text-ivory-2">آلة الزمن: 10,000 إعادة لبقية جلسة {a.live ? 'اليوم' : a.day} من الدخول {a.entry.status === 'triggered' ? '' : 'الفرضي '}عند {a.entry.time}{a.live ? <span className="ms-2 rounded-full bg-mint/10 px-2 py-0.5 text-xs text-mint">جلسة جارية · {a.bars_seen} شمعة حتى {barClock(a.bars_seen - 1)} · حُدّث الملف {a.asof}{a.filled ? ` · ${a.filled} ناقصة مُلئت بالإغلاق السابق` : ''}</span> : null}</h2><span className="text-xs text-mute">من شموع {symbol} نفسها في {a.pool_n} جلسة، {a.pool_from} إلى {a.pool_to}</span></div>
            <div className="mt-3"><FanChart fan={fan} plan={a.plan} /></div>
          </div>
          <dl className="num mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
            <div><dt className="text-mute">الهدف أولاً</dt><dd className="text-xl text-saffron-2">{(sim.p_target * 100).toFixed(1)}%</dd></div>
            <div><dt className="text-mute">الوقف أولاً</dt><dd className="text-xl text-coral">{(sim.p_stop * 100).toFixed(1)}%</dd></div>
            <div><dt className="text-mute">مفتوحة حتى الإغلاق</dt><dd className="text-xl">{(sim.p_neither * 100).toFixed(1)}%</dd></div>
            <div><dt className="text-mute">نفس القاعدة في {a.history.sessions} جلسة</dt><dd className="text-xl">{a.history.triggered} إشارة · {a.history.target} هدف · {a.history.stop} وقف</dd></div>
          </dl>
          {(() => { const e = decisionError(a.history.target, a.history.stop, sim.r_at_target, a.decision); return (
            <Tip label={<span className="num">من توزيع بيتا على نسبة الهدف في {e.n} صفقة حسمها الهدف أو الوقف: النسبة {Math.round(e.share * 100)}% ومداها بثقة 90% من {Math.round(e.lo * 100)}% إلى {Math.round(e.hi * 100)}%، وحد التعادل عند {sim.r_at_target}R هو {Math.round(e.even * 100)}%.</span>}>
              <div className="num mt-3 inline-flex items-center gap-2 rounded-full bg-ink-3 px-3 py-1 text-xs text-ivory-2">احتمال أن يكون القرار خاطئاً <span className={`text-sm ${e.pWrong > 0.35 ? 'text-saffron-2' : 'text-ivory'}`}>{Math.round(e.pWrong * 100)}%</span></div>
            </Tip>) })()}
          <p className="mt-3 text-xs leading-relaxed text-mute">{verdictAr(sim)} محاكاة من جلسات السهم الماضية لا تنبؤ: الأخبار والنتائج والإيقافات تفعل ما لم تفعله تلك الجلسات.</p>
        </>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {a.live && <span className="num w-full text-xs text-mute">جلسة {a.day} حتى شمعة {barClock(a.bars_seen - 1)}. الشموع تصل من التجديد المجدول كل ساعة، والسعر فوقها كل دقيقة.</span>}
        {a.plan.ok && (
          <Dialog>
            <DialogTrigger asChild><ShimmerButton><IconReceipt size={18} /> {a.entry.status === 'triggered' ? 'اعرض التذكرة' : 'اعرض التذكرة الفرضية'}</ShimmerButton></DialogTrigger>
            <DialogContent>
              <DialogTitle>تذكرة ورقية، لم تُرسل</DialogTitle>
              <DialogDescription>{a.entry.status === 'triggered' ? 'هكذا يبدو الأمر الذي كانت ستبنيه السلسلة.' : 'هكذا كان سيبدو الأمر لو أطلق الإعداد إشارة.'} مدير الميزانية يحسب الكمية من أقصى خسارة في قواعدك.</DialogDescription>
              <div className="num mt-5 divide-y divide-ink-3 rounded-2xl bg-ink-3/60 text-sm">
                {[
                  ['الاتجاه', 'شراء'],
                  ['الكمية', shares ? `${shares} سهم ($${a.budget.cost.toLocaleString('en-US')})` : 'لا كمية تناسب الحد'],
                  ['الدخول', `$${a.plan.entry}`],
                  ['وقف الخسارة', `$${a.plan.stop}`],
                  ['جني الربح', `$${a.plan.target}`],
                  ['أقصى خسارة عند الوقف', `$${a.budget.loss.toFixed(2)} من حدك $${rules.maxLoss}`],
                  ['تسوية المركز', 'قبل 3:55 مساءً مهما حدث'],
                ].map(([k, v]) => <div key={k} className="flex items-center justify-between px-4 py-3"><span className="text-mute">{k}</span><span>{v}</span></div>)}
              </div>
              <div className="mt-5 flex gap-3">
                <DialogClose asChild><Button className="flex-1" onClick={() => (a.risk.pass ? toast.success('مدير المخاطر: مقبول', { description: 'ضمن حدودك. الإرسال الفعلي يتم من المحادثة عبر الوسيط وبنعم صريحة منك.' }) : toast.error('مدير المخاطر: مرفوض', { description: a.risk.reasons.join('، ') + '. لم يُرسل شيء.' }))}>أرسل للفحص</Button></DialogClose>
                <DialogClose asChild><Button variant="ghost">أغلق</Button></DialogClose>
              </div>
              {paper && (
                <div className="mt-3 rounded-2xl border border-ink-4 p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-medium">صفقة ورقية بلا وسيط</div>
                      <div className="num mt-0.5 text-xs text-mute">{alreadyOpen ? 'لديك مركز ورقي مفتوح على هذا السهم.' : paperQty >= 1 ? `${paperQty} سهم عند ${fill.toFixed(2)}${livePrice && session !== 'closed' ? ' (سعر أبيان الآن)' : ' (سعر الخطة)'} · خسارة عند الوقف $${(paperQty * paperRisk).toFixed(2)}` : 'لا كمية تناسب أقصى خسارة عند هذا السعر.'}{offRules ? ' · مدير المخاطر يرفضها الآن' : ''}</div>
                    </div>
                    <Button variant={offRules ? 'danger' : 'quiet'} size="sm" disabled={!!alreadyOpen || paperQty < 1} onClick={openPaper}>{offRules ? (confirmOff ? 'تأكيد: افتح خارج القواعد' : 'افتح خارج القواعد') : 'افتح ورقياً'}</Button>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        )}
        <AlertButton symbol={symbol} level={a.or_high} forming={a.entry.status === 'forming'} livePrice={livePrice} />
      </div>
    </article>
  )
}

export function Ladder({ steps }: { steps: ReturnType<typeof ladder> }) {
  return (
    <aside id="card-ladder" className="rounded-hero bg-ink-2/60 p-6">
      <h2 className="text-base font-semibold">سلسلة الجلسة</h2>
      <p className="mt-1 text-xs text-mute">كل مهارة تقرأ ما كتبته التي قبلها.</p>
      <ol className="mt-5 space-y-0">
        {steps.map((p, i) => (
          <li key={p.n} data-step={p.n} className="relative flex gap-4 rounded-xl pb-5 transition-colors last:pb-0 data-[hot=true]:bg-saffron/10">
            {i < steps.length - 1 && <span className="absolute start-[11px] top-6 h-[calc(100%-1.25rem)] w-px bg-ink-4" />}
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
  )
}

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false })
function AlertButton({ symbol, level, forming, livePrice }: { symbol: string; level: number; forming: boolean; livePrice?: number }) {
  const alerts = useAlerts()
  const mine = alerts.find((x) => x.symbol === symbol)
  useBreakoutWatch(symbol, livePrice)
  if (mine?.firedAt) return <Button variant="quiet" onClick={() => clearAlert(symbol)}><IconBellRinging /> رنّ عند {clock.format(new Date(mine.firedAt))} بسعر {mine.firedPrice?.toFixed(2)} · امسح</Button>
  if (mine) return <Tip label={ALERT_LIMITS}><Button variant="quiet" onClick={() => { clearAlert(symbol); toast('أُلغي التنبيه') }}><IconBellRinging /> يراقب فوق {mine.level} · إلغاء</Button></Tip>
  return (
    <Tip label={ALERT_LIMITS}>
      <Button variant="quiet" disabled={forming} onClick={async () => {
        const perm = await askNotify()
        setAlert(symbol, level)
        toast('ضُبط التنبيه', { description: `${symbol} فوق ${level}. ${ALERT_LIMITS}${perm === 'granted' ? ' سيصل أيضاً كإشعار من المتصفح.' : perm === 'denied' ? ' إشعارات المتصفح مرفوضة، فسيظهر داخل الصفحة فقط.' : ''}`, icon: <IconBellRinging size={18} />, duration: 12_000 })
      }}><IconBellRinging /> نبّهني عند الاختراق</Button>
    </Tip>
  )
}
