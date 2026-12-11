import { toast } from 'sonner'
import { IconRefresh, IconX, IconWallet } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Tip } from '@/components/ui/tooltip'
import { pnlOf, rOf, r2, usePaper, type PaperTrade } from '@/lib/paper'
import type { PriceMap } from '@/lib/live-price'

const fmtTime = new Intl.DateTimeFormat('ar-SA', { timeZone: 'America/New_York', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const reasonName: Record<NonNullable<PaperTrade['reason']>, string> = { stop: 'الوقف', target: 'الهدف', flat: 'تسوية 3:55', manual: 'يدوي', late: 'إغلاق متأخر' }
const money = (x: number) => `${x < 0 ? '-' : ''}$${Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function PaperBook({ prices, defaultCash }: { prices: PriceMap; defaultCash: number }) {
  const paper = usePaper()
  if (!paper) return null
  const { state } = paper
  const start = state.settings?.startCash ?? defaultCash
  const open = state.trades.filter((t) => t.status === 'open')
  const closed = state.trades.filter((t) => t.status === 'closed')
  const realized = r2(closed.reduce((s, t) => s + pnlOf(t), 0))
  const unreal = r2(open.reduce((s, t) => s + pnlOf(t, prices[t.symbol]?.price), 0))
  const invested = r2(open.reduce((s, t) => s + t.entry * t.qty, 0))
  const equity = r2(start + realized + unreal)
  const wins = closed.filter((t) => pnlOf(t) > 0).length
  const sumR = r2(closed.reduce((s, t) => s + rOf(t), 0))
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
  const todayPnl = r2(closed.filter((t) => t.day === today).reduce((s, t) => s + pnlOf(t), 0))

  return (
    <article className="rounded-hero bg-ink-2/60 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IconWallet size={18} className="text-saffron" />
          <h2 className="text-base font-semibold">الدفتر الورقي</h2>
          <Tip label={state.backend === 'db' ? 'محفوظ في حسابك على claude.ai، خاص بك، ويظهر على كل أجهزتك.' : state.backend === 'local' ? 'محفوظ في هذا المتصفح فقط. افتح الصفحة من claude.ai ليُحفظ في حسابك.' : 'يتصل بالتخزين'}>
            <span className="rounded-full bg-ink-3 px-2 py-0.5 text-xs text-mute">{state.backend === 'db' ? 'محفوظ في حسابك' : state.backend === 'local' ? 'في هذا المتصفح' : '…'}</span>
          </Tip>
        </div>
        <div className="flex items-center gap-2">
          <span className="num text-xs text-mute">رأس المال من قواعدك: {money(defaultCash)}{state.settings && state.settings.startCash !== defaultCash ? ` · الدفتر بدأ بـ ${money(state.settings.startCash)}` : ''}</span>
          {state.settings && (
            <Dialog>
              <DialogTrigger asChild><Button variant="ghost" size="sm"><IconRefresh /> ابدأ من جديد</Button></DialogTrigger>
              <DialogContent>
                <DialogTitle>إعادة ضبط الدفتر</DialogTitle>
                <DialogDescription>تُمسح كل الصفقات الورقية ويبدأ الدفتر برأس المال الحالي في قواعدك، {money(defaultCash)}. لا يمكن التراجع.</DialogDescription>
                <div className="mt-5 flex gap-3">
                  <DialogClose asChild><Button className="flex-1" onClick={() => paper.reset(defaultCash).then(() => toast.success('بدأ الدفتر من جديد', { description: `رأس المال ${money(defaultCash)}.` }))}>امسح وابدأ</Button></DialogClose>
                  <DialogClose asChild><Button variant="ghost">إلغاء</Button></DialogClose>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {!state.ready ? <div className="mt-4 h-20 animate-pulse rounded-2xl bg-ink-3/60" /> : (
        <>
          <dl className="num mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <div><dt className="text-xs text-mute">حقوق الملكية</dt><dd className="text-2xl font-light">{money(equity)}</dd></div>
            <div><dt className="text-xs text-mute">منذ البداية</dt><dd className={`text-2xl font-light ${realized + unreal < 0 ? 'text-coral' : realized + unreal > 0 ? 'text-mint' : ''}`}>{money(r2(realized + unreal))}</dd></div>
            <div><dt className="text-xs text-mute">اليوم</dt><dd className={`text-2xl font-light ${todayPnl < 0 ? 'text-coral' : todayPnl > 0 ? 'text-mint' : ''}`}>{money(todayPnl)}</dd></div>
            <div><dt className="text-xs text-mute">مستثمر الآن</dt><dd className="text-2xl font-light">{money(invested)}</dd></div>
            <div><dt className="text-xs text-mute">نسبة الربح</dt><dd className="text-2xl font-light">{closed.length ? `${Math.round((wins / closed.length) * 100)}%` : '—'}<span className="text-xs text-mute"> · {closed.length} صفقة</span></dd></div>
            <div><dt className="text-xs text-mute">مجموع R</dt><dd className={`text-2xl font-light ${sumR < 0 ? 'text-coral' : sumR > 0 ? 'text-mint' : ''}`}>{sumR > 0 ? '+' : ''}{sumR}</dd></div>
          </dl>

          <h3 className="mt-6 text-sm font-medium text-ivory-2">مراكز مفتوحة</h3>
          {open.length ? (
            <ul className="num mt-2 divide-y divide-ink-3 text-sm">
              {open.map((t) => { const mark = prices[t.symbol]?.price; const pnl = pnlOf(t, mark); return (
                <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <a href={`#sym-${t.symbol}`} dir="ltr" className="w-16 font-semibold text-ivory hover:text-saffron-2">{t.symbol}</a>
                  <span className="text-mute">{t.qty} سهم من {t.entry}</span>
                  <span className="text-mute">وقف {t.stop} · هدف {t.target}</span>
                  <span>{mark ? `الآن ${mark.toFixed(2)}` : 'بانتظار سعر أبيان'}</span>
                  <span className={`ms-auto ${pnl < 0 ? 'text-coral' : pnl > 0 ? 'text-mint' : ''}`}>{money(pnl)} · {rOf(t, mark) > 0 ? '+' : ''}{rOf(t, mark)}R</span>
                  {t.flagged && <span className="rounded-full bg-coral/15 px-2 py-0.5 text-xs text-coral">{t.flagged}</span>}
                  <button onClick={() => { if (!mark) return toast.error('لا سعر الآن لإغلاق المركز'); paper.close(t.id, mark, 'manual').then(() => toast('أُغلق المركز', { description: `${t.symbol} عند ${mark.toFixed(2)}` })) }} className="rounded-full p-1 text-mute hover:bg-ink-3 hover:text-ivory" aria-label="أغلق المركز"><IconX size={14} /></button>
                </li>) })}
            </ul>
          ) : <p className="mt-2 text-sm text-mute">لا مراكز. افتح واحداً من تذكرة أي سهم؛ أول صفقة تبدأ الدفتر برأس مال قواعدك.</p>}

          {closed.length > 0 && (
            <>
              <h3 className="mt-6 text-sm font-medium text-ivory-2">آخر الصفقات</h3>
              <ul className="num mt-2 divide-y divide-ink-3 text-sm">
                {closed.slice(0, 8).map((t) => { const pnl = pnlOf(t); return (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                    <a href={`#sym-${t.symbol}`} dir="ltr" className="w-16 font-semibold text-ivory hover:text-saffron-2">{t.symbol}</a>
                    <span className="text-mute">{t.qty} سهم · {t.entry} ← {t.exit}</span>
                    <span className="text-mute">{t.reason ? reasonName[t.reason] : ''} · {t.closedAt ? fmtTime.format(new Date(t.closedAt)) : ''}</span>
                    {t.flagged && <span className="rounded-full bg-coral/15 px-2 py-0.5 text-xs text-coral">{t.flagged}</span>}
                    <span className={`ms-auto ${pnl < 0 ? 'text-coral' : pnl > 0 ? 'text-mint' : ''}`}>{money(pnl)} · {rOf(t) > 0 ? '+' : ''}{rOf(t)}R</span>
                  </li>) })}
              </ul>
            </>
          )}
          <p className="mt-4 text-xs leading-relaxed text-mute">المتابعة تعمل وهذه الصفحة مفتوحة فقط، وبسعر أبيان الإرشادي كل دقيقة، فقد يختلف التنفيذ الورقي عن سوق حقيقي بفارق أو بفجوة. مركز بقي مفتوحاً بعد يومه يُغلق عند أول سعر يصل ويُعلَّم إغلاقاً متأخراً.</p>
        </>
      )}
    </article>
  )
}
