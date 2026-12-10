// New York market clock. Pre-market 4:00 to 9:30, regular 9:30 to 16:00, after-hours 16:00 to 20:00, Monday to Friday.
// Exchange holidays are not known here.
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, weekday: 'short', hour: '2-digit', minute: '2-digit' })

export type Session = 'pre' | 'regular' | 'after' | 'closed'
export const sessionName: Record<Session, string> = { pre: 'ما قبل الافتتاح', regular: 'السوق مفتوح', after: 'ما بعد الإغلاق', closed: 'السوق مغلق' }

export function nyNow(d = new Date()) {
  const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]))
  const h = Number(parts.hour) % 24
  const m = Number(parts.minute)
  const weekday = parts.weekday as string
  const minutes = h * 60 + m
  const weekend = weekday === 'Sat' || weekday === 'Sun'
  let session: Session = 'closed'
  if (!weekend) {
    if (minutes >= 4 * 60 && minutes < 9 * 60 + 30) session = 'pre'
    else if (minutes >= 9 * 60 + 30 && minutes < 16 * 60) session = 'regular'
    else if (minutes >= 16 * 60 && minutes < 20 * 60) session = 'after'
  }
  return { session, open: session !== 'closed', weekend, minutes, label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` }
}
