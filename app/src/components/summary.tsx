import { useEffect, useState } from 'react'
import type { Analysis } from '@/lib/timemachine'
import type { Live } from '@/lib/live-price'
import type { SymbolNews } from '@/lib/news'
import type { Stock } from '@/lib/universe'
import { decisionError } from '@/lib/confidence'
import { sentimentLabel } from '@/lib/news'
import { nyNow, sessionName } from '@/lib/market'

const fmtTime = new Intl.DateTimeFormat('ar-SA', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' })

export function useMinute() {
  const [, set] = useState(0)
  useEffect(() => { const id = window.setInterval(() => set((n) => n + 1), 60_000); return () => window.clearInterval(id) }, [])
}

export function buildSummary({ symbol, a, live, news, stock }: { symbol: string; a: Analysis | null; live: Live; news: SymbolNews | null; stock?: Stock }) {
  const clock = nyNow()
  const lines: string[] = []
  const price = 'price' in live && live.price ? live.price : stock?.px
  const at = 'at' in live && live.at ? fmtTime.format(new Date(live.at)) : null
  lines.push(`${sessionName[clock.session]}، نيويورك ${clock.label}.`)
  if (price) {
    const src = live.state === 'live' || ('price' in live && live.price) ? `سعر أبيان ${price.toFixed(2)}${at ? ` عند ${at}` : ''}` : `آخر إغلاق محفوظ ${price.toFixed(2)}`
    if (a) {
      const toHigh = ((a.or_high / price - 1) * 100), toLow = ((price / a.or_low - 1) * 100)
      const where = price > a.or_high ? `فوق قمة النطاق الافتتاحي الأخير ${a.or_high} بنسبة ${(-toHigh).toFixed(1)}%` : price < a.or_low ? `تحت قاع النطاق الافتتاحي الأخير ${a.or_low} بنسبة ${(-toLow).toFixed(1)}%` : `داخل النطاق الافتتاحي الأخير، أقل من قمته ${a.or_high} بـ ${toHigh.toFixed(1)}%`
      lines.push(`${src}، ${where}.`)
    } else lines.push(`${src}.`)
  }
  if (stock) {
    const t = stock.px > stock.ma20 && stock.ma20 > stock.ma50 ? 'صاعد' : stock.px < stock.ma20 && stock.ma20 < stock.ma50 ? 'هابط' : 'متذبذب'
    lines.push(`الاتجاه اليومي ${t}: السعر ${stock.px >= stock.ma20 ? 'فوق' : 'تحت'} متوسط 20 يوماً عند ${stock.ma20}، وRSI ${stock.rsi ?? '؟'}.`)
  }
  if (news?.sentiment) {
    const s = news.sentiment
    lines.push(`العناوين ${sentimentLabel(s)} بمؤشر ${s.index > 0 ? '+' : ''}${s.index.toFixed(0)} وثقة ${Math.round(s.confidence * 100)}% (${s.pos} إيجابي، ${s.neg} سلبي).`)
  }
  let err: ReturnType<typeof decisionError> | null = null
  if (a?.sim) {
    err = decisionError(a.history.target, a.history.stop, a.sim.r_at_target, a.decision)
    lines.push(`${a.headline} آلة الزمن: الهدف أولاً ${(a.sim.p_target * 100).toFixed(0)}% مقابل الوقف ${(a.sim.p_stop * 100).toFixed(0)}%. احتمال أن يكون هذا القرار خاطئاً ${(err.pWrong * 100).toFixed(0)}% من سجل ${err.n} صفقة حسمها الهدف أو الوقف.`)
  } else if (a) lines.push(a.headline)
  const flip = a ? (a.decision === 'no' ? `يتغير القرار بإغلاق شمعة خمس دقائق فوق ${a.or_high} بعد 9:45${news?.sentiment && news.sentiment.index <= -15 ? '، ومع عناوين سلبية يُطلب حجم أعلى من المعتاد' : ''}.` : `يُلغى القرار بإغلاق تحت ${a.plan.stop} أو بخبر إيقاف أو طرح.`) : ''
  if (flip) lines.push(flip)
  return { lines, err, symbol }
}

export function SummaryCard(props: Parameters<typeof buildSummary>[0]) {
  useMinute()
  const { lines, err } = buildSummary(props)
  const stamp = fmtTime.format(new Date())
  return (
    <article className="rounded-hero border border-ink-4 bg-ink-2/40 p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">الملخص</h2>
        <span className="num text-xs text-mute">يُعاد كتابته كل دقيقة · آخر كتابة {stamp} نيويورك</span>
      </div>
      <p className="mt-3 max-w-[28rem] text-sm leading-7 text-ivory-2 [text-wrap:pretty]">{lines.join(' ')}</p>
      {err && (
        <dl className="num mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div><dt className="text-xs text-mute">احتمال خطأ القرار</dt><dd className={`text-xl ${err.pWrong > 0.35 ? 'text-saffron-2' : 'text-ivory'}`}>{(err.pWrong * 100).toFixed(0)}%</dd></div>
          <div><dt className="text-xs text-mute">حد التعادل عند هذا الهدف</dt><dd className="text-xl">{(err.even * 100).toFixed(0)}%</dd></div>
          <div><dt className="text-xs text-mute">نسبة الهدف التاريخية</dt><dd className="text-xl">{(err.share * 100).toFixed(0)}%</dd></div>
          <div><dt className="text-xs text-mute">مداها بثقة 90%</dt><dd className="text-xl">{(err.lo * 100).toFixed(0)}% إلى {(err.hi * 100).toFixed(0)}%</dd></div>
        </dl>
      )}
      <p className="mt-3 text-xs leading-relaxed text-mute">احتمال الخطأ من توزيع بيتا على نسبة الصفقات التي بلغت الهدف قبل الوقف في سجل الإعداد: كلما قلّت الصفقات اتسع المدى وارتفع الاحتمال. السعر والجلسة يتحدثان كل دقيقة، والعناوين والشموع عند إعادة بنائها.</p>
    </article>
  )
}
