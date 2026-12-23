// Pure assembly of the session chart: the 5-minute record from today.json (Yahoo, hourly) and the live Abyan minute
// samples the page recorded itself, kept apart, with every gap, delay and mismatch stated instead of smoothed over.
// No React, no aliases: tests run it directly with node --test.

export type TodayFile = { day: string; asof: string; built_at?: string; bars: Record<string, ([number, number, number, number] | null)[]> }
export type Tick = [number, number]
export type NowNY = { day: string; minutes: number; session: 'pre' | 'regular' | 'after' | 'closed' }

export const OPEN_MIN = 570, CLOSE_MIN = 960, SESSION_BARS = 78, TICK_GAP_MS = 3 * 60_000

export type BarPoint = { m: number; o: number; h: number; l: number; c: number } | { m: number; o: null; h: null; l: null; c: null }
export type TickPoint = { t: number; m: number; p: number | null; flat?: boolean }
export const FLAT_RUN = 3 // this many identical consecutive samples are shown as a flat run, not as fresh prices

export type SessionChart = {
  record: {
    status: 'ok' | 'no-file' | 'no-symbol' | 'older-day' | 'empty'
    day?: string; asof?: string; asofMin?: number   // asof = when the file was built, not the last bar
    lastBarEnd?: number                               // minute at which the last bar in the file closes
    points: BarPoint[]; bars: number; missing: number[]; complete: boolean
    staleMinutes: number | null; unknownFrom?: number
    orHigh?: number; orLow?: number
    lastClose?: number
  }
  live: { points: TickPoint[]; count: number; firstMin?: number; lastMin?: number; lastAt?: number; breaks: number; flatSamples: number; flatRuns: number }
  xDomain: [number, number]
  notes: string[]
}

const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
const r2 = (x: number) => Math.round(x * 100) / 100

export function minutesNY(ms: number, tz = 'America/New_York') {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms))
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24
  const mi = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  return h * 60 + mi
}

export function buildSessionChart(args: { file: TodayFile | null | undefined; symbol: string; ticks: Tick[]; now: NowNY; tickMinutes?: (ms: number) => number }): SessionChart {
  const { file, symbol, ticks, now } = args
  const toMin = args.tickMinutes ?? minutesNY
  const notes: string[] = []

  // live samples: break the line where more than TICK_GAP_MS passed between samples, never bridge
  const livePts: TickPoint[] = []
  let breaks = 0
  const sorted = [...ticks].sort((a, b) => a[0] - b[0])
  for (let i = 0; i < sorted.length; i++) {
    const [t, p] = sorted[i]
    if (i > 0 && t - sorted[i - 1][0] > TICK_GAP_MS) { livePts.push({ t: sorted[i - 1][0] + 1, m: toMin(sorted[i - 1][0]) + 0.5, p: null }); breaks++ }
    livePts.push({ t, m: toMin(t), p })
  }
  // identical consecutive values: the page recorded them a minute apart, but Abyan may have returned the same stale quote.
  // The recording time is the page's clock, never the quote's time, and Abyan's delay has not been measured.
  let flatSamples = 0, flatRuns = 0
  {
    let run = 1
    const mark = (end: number) => { if (run >= FLAT_RUN) { flatRuns++; flatSamples += run; for (let j = end - run + 1; j <= end; j++) { const pt = livePts.find((q) => q.t === sorted[j][0]); if (pt) pt.flat = true } } }
    for (let i = 1; i <= sorted.length; i++) {
      if (i < sorted.length && sorted[i][1] === sorted[i - 1][1] && sorted[i][0] - sorted[i - 1][0] <= TICK_GAP_MS) run++
      else { mark(i - 1); run = 1 }
    }
  }
  if (flatRuns) notes.push(`${flatSamples} عيّنة في ${flatRuns} ${flatRuns === 1 ? 'فترة' : 'فترات'} بقيمة متطابقة متتالية: زمنها زمن التسجيل في الصفحة لا زمن السعر عند أبيان، وقد تكون تكراراً لقيمة لم تتجدد عند المصدر.`)
  const live = { points: livePts, count: sorted.length, firstMin: sorted.length ? toMin(sorted[0][0]) : undefined, lastMin: sorted.length ? toMin(sorted[sorted.length - 1][0]) : undefined, lastAt: sorted.length ? sorted[sorted.length - 1][0] : undefined, breaks, flatSamples, flatRuns }

  // the 5-minute record
  const record: SessionChart['record'] = { status: 'no-file', points: [], bars: 0, missing: [], complete: false, staleMinutes: null }
  if (!file || !file.bars) {
    notes.push('سجل الجلسة من Yahoo غير متاح: تعذّر تحميل ملف شموع اليوم.')
  } else {
    const asofMin = (() => { const [h, m] = file.asof.split(':').map(Number); return h * 60 + m })()
    record.day = file.day; record.asof = file.asof; record.asofMin = asofMin
    if (file.day !== now.day) {
      record.status = 'older-day'
      notes.push(`ملف الشموع من جلسة ${file.day} حتى ${file.asof}، ولم يصل ملف جلسة ${now.day} بعد.`)
    } else {
      const raw = file.bars[symbol]
      if (!raw) {
        record.status = 'no-symbol'
        notes.push(`لا شموع لهذا الرمز في ملف اليوم (${file.asof}).`)
      } else {
        const pts: BarPoint[] = []
        const missing: number[] = []
        raw.forEach((b, i) => {
          const m = OPEN_MIN + 5 * i
          if (b) pts.push({ m, o: b[0], h: b[1], l: b[2], c: b[3] })
          else { pts.push({ m, o: null, h: null, l: null, c: null }); missing.push(m) }
        })
        const bars = pts.filter((p) => p.c !== null).length
        record.status = bars ? 'ok' : 'empty'
        record.points = pts; record.bars = bars; record.missing = missing
        record.complete = raw.length >= SESSION_BARS && missing.length === 0
        const lastBar = pts.length ? pts[pts.length - 1].m + 5 : OPEN_MIN
        record.lastBarEnd = lastBar
        const first3 = pts.slice(0, 3)
        if (first3.length === 3 && first3.every((p) => p.c !== null)) {
          record.orHigh = r2(Math.max(...first3.map((p) => p.h as number)))
          record.orLow = r2(Math.min(...first3.map((p) => p.l as number)))
        }
        const lastWithClose = [...pts].reverse().find((p) => p.c !== null)
        record.lastClose = lastWithClose ? r2(lastWithClose.c as number) : undefined
        // delay: how far the record stops short of now, during and after the session
        if (now.session === 'regular') {
          record.staleMinutes = Math.max(0, now.minutes - lastBar)
          if (record.staleMinutes > 5) { record.unknownFrom = lastBar; notes.push(`آخر شمعة في الملف تنتهي ${hhmm(lastBar)}، والآن ${hhmm(now.minutes)}: ${record.staleMinutes} دقيقة بلا سجل حتى التجديد القادم.`) }
        } else if (now.session === 'after' || now.session === 'closed') {
          if (!record.complete) {
            record.unknownFrom = lastBar
            notes.push(raw.length < SESSION_BARS ? `الجلسة أُغلقت لكن الملف يقف عند ${hhmm(lastBar)}؛ ${SESSION_BARS - raw.length} شمعة لم تصل بعد.` : `${missing.length} شمعة ناقصة داخل الجلسة.`)
          }
          record.staleMinutes = 0
        } else record.staleMinutes = null
        if (missing.length && !(now.session !== 'regular' && raw.length >= SESSION_BARS)) notes.push(`${missing.length} شمعة لم يُطبع فيها تداول أو لم تصل: ${missing.slice(0, 4).map(hhmm).join('، ')}${missing.length > 4 ? '…' : ''}.`)
      }
    }
  }

  // live-vs-record mismatch, only when both cover the same minute
  if (record.status === 'ok' && record.lastClose && live.lastMin !== undefined && record.points.length) {
    const lastBarPt = [...record.points].reverse().find((p) => p.c !== null)
    if (lastBarPt && live.lastMin >= lastBarPt.m && live.lastMin < lastBarPt.m + 5) {
      const lp = sorted[sorted.length - 1][1]
      const diff = (lp / (lastBarPt.c as number) - 1) * 100
      if (Math.abs(diff) > 0.5) notes.push(`سعر أبيان في الدقيقة نفسها يختلف عن إغلاق شمعة Yahoo بـ ${diff.toFixed(2)}%.`)
    }
  }
  if (!sorted.length) notes.push('لا عيّنات حية من أبيان لهذا الرمز اليوم: تبدأ مع فتح الصفحة على السهم.')

  const earliest = Math.min(live.firstMin ?? OPEN_MIN, OPEN_MIN)
  const latest = Math.max(live.lastMin ?? CLOSE_MIN, CLOSE_MIN)
  const xDomain: [number, number] = [earliest < OPEN_MIN ? 240 : OPEN_MIN, latest > CLOSE_MIN ? 1200 : CLOSE_MIN]
  return { record, live, xDomain, notes }
}

// Fetch bookkeeping for today.json. Requests can overlap (the minute timer and the return from the background) and
// answer out of order. Rules: the file never goes backwards (an older build never replaces a newer one), and the check
// status (checked / failed since) follows only the most recently *started* request, so a late answer from an older
// request can neither flip a fresh success into a failure nor clear a newer failure.
export type FileMeta = { day: string; asof: string; built_at?: string; bars?: Record<string, unknown[]> }
export type FetchState<F extends FileMeta = FileMeta> = { file: F | null | undefined; fileSeq: number; checkedAt: number | null; failedSince: number | null; statusSeq: number }
export const initialFetchState = <F extends FileMeta>(): FetchState<F> => ({ file: undefined, fileSeq: 0, checkedAt: null, failedSince: null, statusSeq: 0 })

// built_at has minute precision, so two builds can share it with different content: ties are broken on content
// (slots covered, then bars present), and a full tie goes to the request that was started later.
const minutes = (x: string) => { const [h, mi] = x.split(':').map(Number); return h * 60 + mi }
export function fileRank(f: FileMeta): [string, string, number, number] {
  const cols = Object.values(f.bars ?? {})
  const slots = cols.reduce((m, v) => Math.max(m, v.length), 0)
  const present = cols.reduce((n, v) => n + v.filter((b) => b !== null && b !== undefined).length, 0)
  return [f.day, f.built_at ?? String(minutes(f.asof)).padStart(4, '0'), slots, present]
}
export function compareFiles(a: FileMeta, b: FileMeta): -1 | 0 | 1 {
  const ra = fileRank(a), rb = fileRank(b)
  for (let i = 0; i < ra.length; i++) { if (ra[i] > rb[i]) return 1; if (ra[i] < rb[i]) return -1 }
  return 0
}
export const fileNewer = (a: FileMeta, b: FileMeta | null | undefined) => !b || compareFiles(a, b) >= 0

export function applyFetch<F extends FileMeta>(s: FetchState<F>, r: { seq: number; at: number; file: F | null }): FetchState<F> {
  const latest = r.seq > s.statusSeq
  let file = s.file, fileSeq = s.fileSeq
  if (r.file) {
    const c = s.file ? compareFiles(r.file, s.file) : 1
    if (c > 0 || (c === 0 && r.seq > s.fileSeq)) { file = r.file; fileSeq = r.seq }
  } else if (file === undefined && latest) file = null
  if (!latest) return file === s.file ? s : { ...s, file, fileSeq }
  return r.file
    ? { file, fileSeq, checkedAt: r.at, failedSince: null, statusSeq: r.seq }
    : { file, fileSeq, checkedAt: s.checkedAt, failedSince: s.failedSince ?? r.at, statusSeq: r.seq }
}
