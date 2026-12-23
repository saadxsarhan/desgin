// Breakout alerts in the page: one per symbol, kept in this browser. The watch runs only while the page is open on the
// symbol: it compares the Abyan indicative price the page receives each minute with the level, after 9:45 and during the
// regular session, and fires once. It is a price alert on an indicative minute quote, not a bar-close alert.
import { useEffect, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { nyNow } from '@/lib/market'
import { fireIfBroken, read, subscribe } from '@/lib/alerts-core'
export { setAlert, clearAlert, type Alert } from '@/lib/alerts-core'

export function useAlerts() { return useSyncExternalStore(subscribe, read, read) }
export async function askNotify(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission === 'default') { try { await Notification.requestPermission() } catch { /* denied or blocked */ } }
  return Notification.permission
}
export const ALERT_LIMITS = 'يعمل ما دامت هذه الصفحة مفتوحة على السهم، على سعر أبيان الإرشادي الذي يصل كل دقيقة، بعد 9:45 وأثناء الجلسة النظامية فقط. ليس تنبيهاً على إغلاق شمعة، ولا يعمل والصفحة مغلقة.'

export function useBreakoutWatch(symbol: string, price?: number) {
  const alerts = useAlerts()
  useEffect(() => {
    const now = nyNow()
    const hit = fireIfBroken(symbol, price, { session: now.session, minutes: now.minutes })
    if (!hit) return
    const body = `سعر أبيان الإرشادي ${hit.firedPrice.toFixed(2)} عند ${now.label} بتوقيت نيويورك. سعر بالدقيقة، لا إغلاق شمعة.`
    toast.warning(`${symbol} فوق ${hit.level}`, { description: body, duration: 30_000 })
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') { try { new Notification(`${symbol} فوق ${hit.level}`, { body }) } catch { /* not allowed here */ } }
  }, [alerts, symbol, price])
}
