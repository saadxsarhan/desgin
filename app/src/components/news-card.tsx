import { IconExternalLink, IconCopy } from '@tabler/icons-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/ui/tooltip'
import { sentimentLabel, tagName, type SymbolNews } from '@/lib/news'

const fmt = new Intl.DateTimeFormat('ar-SA', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit' })

export function SentimentGauge({ s }: { s: SymbolNews['sentiment'] }) {
  const idx = s?.index ?? 0
  const label = sentimentLabel(s)
  const tone = idx >= 15 ? 'text-mint' : idx <= -15 ? 'text-coral' : 'text-ivory'
  const conf = s?.confidence ?? 0
  return (
    <Tip label={<span className="num">المؤشر هو متوسط درجات العناوين موزوناً بحداثتها، نصف عمر 24 ساعة، ومضغوطاً إلى المدى من سالب 100 إلى موجب 100. درجة كل عنوان = (كلمات إيجابية ناقص سلبية) على مجموعهما. الثقة ترتفع مع عدد العناوين المحمّلة: {s?.pos ?? 0} إيجابي، {s?.neg ?? 0} سلبي، {s?.neu ?? 0} محايد.</span>}>
      <div className="rounded-2xl bg-ink-3/60 p-4">
        <div className="flex items-baseline justify-between">
          <div className="text-xs text-mute">ميول العناوين</div>
          <div className={`num text-2xl font-light ${tone}`}>{idx > 0 ? '+' : ''}{idx.toFixed(0)}</div>
        </div>
        <div dir="ltr" className="relative mt-2 h-2 rounded-full bg-gradient-to-r from-coral/50 via-ink-4 to-mint/50">
          <span className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-ivory/40" style={{ left: '50%' }} />
          <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ivory shadow ring-2 ring-ink" style={{ left: `${50 + idx / 2}%`, opacity: 0.4 + 0.6 * conf }} />
        </div>
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className={tone}>{label}</span>
          <span className="num text-mute">ثقة {Math.round(conf * 100)}% · {(s?.pos ?? 0) + (s?.neg ?? 0) + (s?.neu ?? 0)} عنوان</span>
        </div>
      </div>
    </Tip>
  )
}

export function NewsCard({ symbol, news, builtAt, loading, freshSince }: { symbol: string; news: SymbolNews | null; builtAt: string; loading: boolean; freshSince?: string }) {
  const isNew = (t: string) => !!freshSince && t > freshSince
  const ask = `حلّل ${symbol} بسلسلة المهارات: المسح ثم الأخبار ثم الدخول ثم الخروج ثم آلة الزمن، وأعطني قراراً واحداً.`
  const copy = () => navigator.clipboard?.writeText(ask).then(() => toast('نُسخ الطلب', { description: 'ألصقه في محادثة Claude لقراءة الأخبار قراءة كاملة.' })).catch(() => toast(ask))
  return (
    <article className="rounded-hero bg-ink-2/60 p-6">
      <div className="flex items-baseline justify-between">
        <h2 className="text-base font-semibold">ما يحرّك السهم</h2>
        {builtAt && <span className="num text-xs text-mute">آخر جلب {builtAt.slice(11, 16)} عالمي · تُفحص كل دقيقة</span>}
      </div>
      {loading ? <div className="mt-4 h-24 animate-pulse rounded-2xl bg-ink-3/60" /> : news && news.items.length ? (
        <>
          <div className="mt-4"><SentimentGauge s={news.sentiment} /></div>
          <ul className="mt-2 divide-y divide-ink-3">
            {news.items.slice(0, 6).map((n) => (
              <li key={n.link} className="py-3">
                <a href={n.link} target="_blank" rel="noreferrer" className="group block">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-mute">
                    <span className={`inline-block size-2 rounded-full ${n.score > 0 ? 'bg-mint' : n.score < 0 ? 'bg-coral' : 'bg-ink-4'}`} aria-label={n.score > 0 ? 'إيجابي' : n.score < 0 ? 'سلبي' : 'محايد'} />
                    {isNew(n.t) && <span className="rounded-full bg-saffron/20 px-1.5 py-0.5 text-[10px] text-saffron-2">جديد</span>}
                    <span className="num">{fmt.format(new Date(n.t))}</span>
                    <span dir="ltr">{n.src}</span>
                    {n.tags.slice(0, 2).map((t) => <span key={t} className={`ms-auto rounded-full px-2 py-0.5 ${['halt', 'risk', 'legal'].includes(t) ? 'bg-coral/15 text-coral' : 'bg-ink-3 text-ivory-2'}`}>{tagName[t] ?? t}</span>)}
                  </div>
                  <div dir={n.ar ? 'rtl' : 'auto'} className="mt-1 flex items-start gap-2 text-sm leading-relaxed text-ivory group-hover:text-saffron-2">{n.ar ?? n.title}<IconExternalLink size={14} className="mt-1 shrink-0 text-mute opacity-0 group-hover:opacity-100" /></div>
                  {n.ar && <div dir="ltr" className="mt-0.5 text-start text-xs leading-relaxed text-mute">{n.title}</div>}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-mute">العناوين إشارات لا حقائق، والدرجة عدّ لكلمات محمّلة لا رأي في الشركة. للقراءة الكاملة مع إفصاحات 8-K اطلبها في المحادثة.</p>
        </>
      ) : (
        <div className="mt-4 space-y-3 text-sm leading-relaxed text-ivory-2">
          <p>لا عناوين محفوظة لهذا الرمز. مهارة الأخبار تقرؤها في المحادثة وتقول إن كان في الطريق تقرير أرباح أو إيقاف أو طرح.</p>
          <Button variant="quiet" onClick={copy}><IconCopy /> انسخ طلب التحليل مع الأخبار</Button>
        </div>
      )}
    </article>
  )
}
