import { IconArrowDownRight, IconArrowUpRight, IconPlugConnectedX } from '@tabler/icons-react'
import { NumberTicker } from '@/components/magic/number-ticker'
import { Tip } from '@/components/ui/tooltip'
import type { Live } from '@/lib/live-price'
import { nyNow } from '@/lib/market'

const fmtTime = new Intl.DateTimeFormat('ar-SA', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' })

const fixes: Record<string, string> = {
  needs_reauth: 'أعد ربط أبيان من إعدادات claude.ai ← الموصلات.',
  server_not_connected: 'أضف موصل أبيان تداول في إعدادات claude.ai ← الموصلات.',
  approval_required: 'اسمح للصفحة باستخدام أبيان حين يسألك claude.ai.',
  consent_required: 'اسمح للصفحة باستخدام أبيان حين يسألك claude.ai.',
  not_in_manifest: 'الصفحة غير مصرّح لها بقراءة أبيان في هذا العرض.',
  blocked_by_policy: 'قراءة السعر من أبيان غير متاحة في هذا العرض.',
}

export function LiveBadge({ live }: { live: Live }) {
  if (live.state === 'static') return <span className="rounded-full bg-ink-3 px-2 py-0.5">آخر إغلاق محفوظ</span>
  if (live.state === 'waiting') return <span className="rounded-full bg-ink-3 px-2 py-0.5">يتصل بأبيان</span>
  if (live.state === 'paused') return <span className="rounded-full bg-ink-3 px-2 py-0.5">التحديث متوقف حتى 4:00 صباحاً نيويورك</span>
  if (live.state === 'error') return <Tip label={fixes[live.code] ?? `تعذّر التحديث (${live.code}). يُعاد تلقائياً.`}><span className="inline-flex items-center gap-1 rounded-full bg-coral/15 px-2 py-0.5 text-coral"><IconPlugConnectedX size={12} /> بلا تحديث</span></Tip>
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-mint/10 px-2 py-0.5 text-mint">
      <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-mint opacity-60 motion-reduce:hidden" /><span className="relative inline-flex size-2 rounded-full bg-mint" /></span>
      مباشر كل دقيقة{nyNow().session === 'regular' ? '' : nyNow().session === 'pre' ? ' · قبل الافتتاح' : ' · بعد الإغلاق'}
    </span>
  )
}

export function LivePrice({ live, staticPrice, prevClose, staticLabel = 'إغلاق الثلاثاء 8 ديسمبر، 4:00 نيويورك', sinceLabel = 'التغير منذ آخر إغلاق محفوظ' }: { live: Live; staticPrice: number; prevClose: number; staticLabel?: string; sinceLabel?: string }) {
  const price = 'price' in live && live.price ? live.price : staticPrice
  const isLive = live.state === 'live' || (('price' in live) && !!live.price)
  const base = (isLive ? staticPrice : prevClose) || price || 1
  const change = price - base
  const at = 'at' in live && live.at ? fmtTime.format(new Date(live.at)) : null
  return (
    <div className="num text-end">
      <div className="text-4xl font-light">{price ? <NumberTicker key={price} value={price} /> : <span className="text-mute">—</span>}</div>
      {price > 0 && staticPrice > 0 && (
        <div className={`mt-1 flex items-center justify-end gap-1 text-sm ${change < 0 ? 'text-coral' : 'text-mint'}`}>
          {change < 0 ? <IconArrowDownRight size={16} /> : <IconArrowUpRight size={16} />}{change >= 0 ? '+' : ''}{change.toFixed(2)} ({((change / base) * 100).toFixed(2)}%)
        </div>
      )}
      <div className="mt-1 text-xs text-mute">
        {isLive ? `قيمة أبيان الإرشادية${at ? ` · حُدّثت ${at} نيويورك` : ''}${staticPrice ? ` · ${sinceLabel}` : ''}` : staticLabel}
      </div>
    </div>
  )
}
