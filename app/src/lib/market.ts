// New York market clock. Regular session 9:30 to 16:00, Monday to Friday. Exchange holidays are not known here.
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, weekday: 'short', hour: '2-digit', minute: '2-digit' })

export function nyNow(d = new Date()) {
  const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]))
  const h = Number(parts.hour) % 24
  const m = Number(parts.minute)
  const weekday = parts.weekday as string
  const minutes = h * 60 + m
  const weekend = weekday === 'Sat' || weekday === 'Sun'
  const open = !weekend && minutes >= 9 * 60 + 30 && minutes < 16 * 60
  return { open, weekend, minutes, label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` }
}
