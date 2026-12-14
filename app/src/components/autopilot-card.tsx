import { IconRobot } from '@tabler/icons-react'
import type { AutoEvent } from '@/lib/autopilot'

const fmt = new Intl.DateTimeFormat('ar-SA', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' })

export function AutopilotCard({ enabled, symbols, log, lastCheckLabel }: { enabled: boolean; symbols: string[]; log: AutoEvent[]; lastCheckLabel: string | null }) {
  return (
    <article className="rounded-hero bg-ink-2/60 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IconRobot size={18} className={enabled ? 'text-saffron' : 'text-mute'} />
          <h2 className="text-base font-semibold">الطيار الآلي الورقي</h2>
          <span className={`rounded-full px-2 py-0.5 text-xs ${enabled ? 'bg-saffron/15 text-saffron-2' : 'bg-ink-3 text-mute'}`}>{enabled ? 'يعمل' : 'متوقف'}</span>
        </div>
        {enabled && <span className="num text-xs text-mute">يراقب {symbols.length} سهماً{lastCheckLabel ? ` · آخر فحص ${lastCheckLabel} نيويورك` : ''}</span>}
      </div>
      {!enabled ? (
        <p className="mt-3 max-w-prose text-sm leading-relaxed text-ivory-2">دقته على الماضي في صفحة <a href="#radar" className="text-saffron-2 underline underline-offset-4">رادار الافتتاح</a>. شغّله من «قواعدي». حين يعمل، يراقب أسهم الرادار بسعر أبيان كل دقيقة، ويفتح صفقة ورقية بنفسه عند اختراق النطاق الافتتاحي إن مالت آلة الزمن إلى الهدف وبقيت الصفقة ضمن حدودك. الدفتر يغلقها عند الوقف أو الهدف أو 3:55. لا يلمس حسابك الحقيقي أبداً.</p>
      ) : (
        <>
          <p className="mt-2 text-xs leading-relaxed text-mute">الأسهم المراقبة: <span dir="ltr" className="num">{symbols.join(' · ')}</span></p>
          <p className="mt-1 text-xs leading-relaxed text-mute">شرط الدخول: سعران متتاليان من أبيان فوق قمة النطاق الافتتاحي، داخل 9:45 إلى 3:30، ثم آلة الزمن تميل إلى الهدف، ثم الكمية من أقصى خسارتك، وحد الخسارة اليومي وعدد الصفقات. صفقة واحدة لكل سهم في اليوم، ومركزان مفتوحان كحد أقصى.</p>
          <ul className="mt-3 divide-y divide-ink-3 text-sm">
            {log.length ? log.slice(0, 12).map((e, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-3 py-2">
                <span className="num text-xs text-mute">{fmt.format(new Date(e.at))}</span>
                <span dir="ltr" className="num font-semibold">{e.symbol}</span>
                <span className={e.kind === 'opened' ? 'text-mint' : 'text-ivory-2'}>{e.kind === 'opened' ? 'فتح: ' : 'تجاوز: '}{e.text}</span>
              </li>
            )) : <li className="py-2 text-xs text-mute">لا أحداث بعد. يبدأ الفحص مع وصول شموع اليوم وأول أسعار من أبيان.</li>}
          </ul>
        </>
      )}
    </article>
  )
}
