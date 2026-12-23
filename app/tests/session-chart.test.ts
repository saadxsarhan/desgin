import test from 'node:test'
import assert from 'node:assert/strict'
import { applyFetch, buildSessionChart, compareFiles, fileNewer, initialFetchState, type TodayFile } from '../src/lib/session-chart.ts'

const tickMinutes = (ms: number) => Math.floor(ms / 60_000) % 1440 // tests use ms = minutes * 60000
const T = (m: number) => m * 60_000
const bar = (p: number): [number, number, number, number] => [p, p + 0.5, p - 0.5, p + 0.2]
const file = (day: string, asof: string, bars: ([number, number, number, number] | null)[]): TodayFile => ({ day, asof, bars: { AAPL: bars } })
const full = Array.from({ length: 78 }, (_, i) => bar(100 + i * 0.1))

test('complete session after the close: record ok, complete, no stale note', () => {
  const c = buildSessionChart({ file: file('2026-12-23', '16:05', full), symbol: 'AAPL', ticks: [], now: { day: '2026-12-23', minutes: 16 * 60 + 10, session: 'after' }, tickMinutes })
  assert.equal(c.record.status, 'ok'); assert.equal(c.record.bars, 78); assert.equal(c.record.complete, true)
  assert.equal(c.record.missing.length, 0); assert.equal(c.record.unknownFrom, undefined)
  assert.equal(c.record.orHigh, 100.7); assert.equal(c.record.orLow, 99.5)
  // the file was built at 16:05 but the last bar closes at 16:00: the two times are kept apart
  assert.equal(c.record.asof, '16:05'); assert.equal(c.record.lastBarEnd, 960)
  assert.ok(c.notes.some((n) => n.includes('لا عيّنات حية')))
})

test('mid-session file stops short of now: stale minutes and unknown tail are reported, nothing bridged', () => {
  const c = buildSessionChart({ file: file('2026-12-23', '13:10', full.slice(0, 44)), symbol: 'AAPL', ticks: [], now: { day: '2026-12-23', minutes: 14 * 60 + 2, session: 'regular' }, tickMinutes })
  assert.equal(c.record.status, 'ok'); assert.equal(c.record.bars, 44)
  assert.equal(c.record.staleMinutes, 14 * 60 + 2 - (570 + 44 * 5))
  assert.equal(c.record.unknownFrom, 570 + 44 * 5)
  assert.equal(c.record.lastBarEnd, 570 + 44 * 5)
  assert.equal(c.record.points.length, 44)
})

test('missing bars inside the session stay as gaps and are listed', () => {
  const bars = full.slice(0, 30).map((b, i) => (i === 10 || i === 11 ? null : b))
  const c = buildSessionChart({ file: file('2026-12-23', '12:00', bars), symbol: 'AAPL', ticks: [], now: { day: '2026-12-23', minutes: 12 * 60 + 3, session: 'regular' }, tickMinutes })
  assert.deepEqual(c.record.missing, [620, 625])
  assert.equal(c.record.points[10].c, null)
  assert.equal(c.record.bars, 28)
  assert.ok(c.notes.some((n) => n.includes('10:20')))
})

test('file from an older session is not drawn as today', () => {
  const c = buildSessionChart({ file: file('2026-12-22', '16:05', full), symbol: 'AAPL', ticks: [], now: { day: '2026-12-23', minutes: 11 * 60, session: 'regular' }, tickMinutes })
  assert.equal(c.record.status, 'older-day'); assert.equal(c.record.points.length, 0)
  assert.ok(c.notes.some((n) => n.includes('2026-12-22')))
})

test('symbol absent from the file, and a missing file', () => {
  const a = buildSessionChart({ file: file('2026-12-23', '12:00', full), symbol: 'ZZZZ', ticks: [], now: { day: '2026-12-23', minutes: 12 * 60, session: 'regular' }, tickMinutes })
  assert.equal(a.record.status, 'no-symbol')
  const b = buildSessionChart({ file: null, symbol: 'AAPL', ticks: [], now: { day: '2026-12-23', minutes: 12 * 60, session: 'regular' }, tickMinutes })
  assert.equal(b.record.status, 'no-file'); assert.ok(b.notes[0].includes('غير متاح'))
})

test('live samples break on gaps longer than three minutes and never bridge them', () => {
  const ticks: [number, number][] = [[T(600), 101], [T(601), 101.1], [T(602), 101.2], [T(620), 101.5], [T(621), 101.6]]
  const c = buildSessionChart({ file: null, symbol: 'AAPL', ticks, now: { day: '2026-12-23', minutes: 630, session: 'regular' }, tickMinutes })
  assert.equal(c.live.count, 5); assert.equal(c.live.breaks, 1)
  const nulls = c.live.points.filter((p) => p.p === null)
  assert.equal(nulls.length, 1); assert.equal(c.live.points.length, 6)
  assert.equal(c.live.firstMin, 600); assert.equal(c.live.lastMin, 621)
})

test('live samples before the open widen the x axis to the pre-market', () => {
  const c = buildSessionChart({ file: null, symbol: 'AAPL', ticks: [[T(500), 99], [T(501), 99.2]], now: { day: '2026-12-23', minutes: 505, session: 'pre' }, tickMinutes })
  assert.deepEqual(c.xDomain, [240, 960])
})

test('a live price far from the same-minute Yahoo close is flagged, a close one is not', () => {
  const bars = full.slice(0, 10)
  const lastBarStart = 570 + 9 * 5
  const near = buildSessionChart({ file: file('2026-12-23', '10:20', bars), symbol: 'AAPL', ticks: [[T(lastBarStart + 2), 101.1]], now: { day: '2026-12-23', minutes: 10 * 60 + 22, session: 'regular' }, tickMinutes })
  assert.ok(!near.notes.some((n) => n.includes('يختلف')))
  const far = buildSessionChart({ file: file('2026-12-23', '10:20', bars), symbol: 'AAPL', ticks: [[T(lastBarStart + 2), 103]], now: { day: '2026-12-23', minutes: 10 * 60 + 22, session: 'regular' }, tickMinutes })
  assert.ok(far.notes.some((n) => n.includes('يختلف')))
})

test('closed market with a short file says how many bars never arrived', () => {
  const c = buildSessionChart({ file: file('2026-12-23', '15:10', full.slice(0, 68)), symbol: 'AAPL', ticks: [], now: { day: '2026-12-23', minutes: 17 * 60, session: 'after' }, tickMinutes })
  assert.equal(c.record.complete, false); assert.equal(c.record.unknownFrom, 570 + 68 * 5)
  assert.ok(c.notes.some((n) => n.includes('10 شمعة لم تصل')))
})

test('identical consecutive samples are marked as a flat run, short repeats are not', () => {
  const ticks: [number, number][] = [[T(700), 50], [T(701), 50], [T(702), 50], [T(703), 50], [T(704), 50.1], [T(705), 50.1], [T(706), 50.2]]
  const c = buildSessionChart({ file: null, symbol: 'AAPL', ticks, now: { day: '2026-12-23', minutes: 710, session: 'regular' }, tickMinutes })
  assert.equal(c.live.flatRuns, 1); assert.equal(c.live.flatSamples, 4)
  assert.deepEqual(c.live.points.map((p) => !!p.flat), [true, true, true, true, false, false, false])
  assert.ok(c.notes.some((n) => n.includes('زمن التسجيل')))
})

test('a repeat across a gap longer than three minutes does not count as one flat run', () => {
  const ticks: [number, number][] = [[T(700), 50], [T(701), 50], [T(720), 50], [T(721), 50]]
  const c = buildSessionChart({ file: null, symbol: 'AAPL', ticks, now: { day: '2026-12-23', minutes: 730, session: 'regular' }, tickMinutes })
  assert.equal(c.live.flatRuns, 0); assert.equal(c.live.breaks, 1)
})

const F = (asof: string, built: string, day = '2026-12-23', nbars = 0, nulls = 0): TodayFile => ({ day, asof, built_at: `${day}T${built}+00:00`, bars: nbars ? { AAPL: Array.from({ length: nbars }, (_, i) => (i < nulls ? null : bar(100))) } : {} })

test('fileNewer: day first, then built_at, then asof; same build counts as newer (idempotent refresh)', () => {
  assert.equal(fileNewer(F('16:07', '21:07'), F('13:10', '18:10')), true)
  assert.equal(fileNewer(F('13:10', '18:10'), F('16:07', '21:07')), false)
  assert.equal(fileNewer(F('16:07', '21:07'), F('16:07', '21:07')), true)
  assert.equal(fileNewer(F('09:35', '14:35', '2026-12-24'), F('16:07', '21:07', '2026-12-23')), true)
  assert.equal(fileNewer(F('16:07', '21:07'), null), true)
})

test('an older answer arriving after a newer one does not roll the data back, and the check time stays the newer one', () => {
  let s = initialFetchState<TodayFile>()
  s = applyFetch(s, { seq: 1, at: 1000, file: F('13:10', '18:10') })
  s = applyFetch(s, { seq: 3, at: 3000, file: F('16:30', '21:30') })   // the newer request answers first
  s = applyFetch(s, { seq: 2, at: 3500, file: F('16:07', '21:07') })   // the older one answers late
  assert.equal(s.file?.asof, '16:30'); assert.equal(s.checkedAt, 3000); assert.equal(s.failedSince, null)
})

test('an old failure arriving after a newer success does not mark the state failed', () => {
  let s = initialFetchState<TodayFile>()
  s = applyFetch(s, { seq: 1, at: 1000, file: F('16:07', '21:07') })
  s = applyFetch(s, { seq: 3, at: 3000, file: F('16:30', '21:30') })
  s = applyFetch(s, { seq: 2, at: 3400, file: null })
  assert.equal(s.failedSince, null); assert.equal(s.checkedAt, 3000); assert.equal(s.file?.asof, '16:30')
})

test('a late success from an older request keeps a newer failure on display but still accepts a newer file', () => {
  let s = initialFetchState<TodayFile>()
  s = applyFetch(s, { seq: 1, at: 1000, file: F('16:30', '21:30') })
  s = applyFetch(s, { seq: 3, at: 3000, file: null })                  // newest request failed
  s = applyFetch(s, { seq: 2, at: 3600, file: F('16:45', '21:45') })   // older request succeeds late with a newer build
  assert.equal(s.failedSince, 3000); assert.equal(s.checkedAt, 1000); assert.equal(s.file?.asof, '16:45')
  s = applyFetch(s, { seq: 4, at: 4000, file: F('16:45', '21:45') })   // next real success clears the failure
  assert.equal(s.failedSince, null); assert.equal(s.checkedAt, 4000)
})

test('failures keep the first failure time; a first-ever failure yields file null, not undefined', () => {
  let s = initialFetchState<TodayFile>()
  s = applyFetch(s, { seq: 1, at: 1000, file: null })
  assert.equal(s.file, null); assert.equal(s.failedSince, 1000)
  s = applyFetch(s, { seq: 2, at: 2000, file: null })
  assert.equal(s.failedSince, 1000)
})

test('equal built_at with different content: more slots or more present bars ranks newer', () => {
  assert.equal(compareFiles(F('16:07', '21:07', '2026-12-23', 78), F('16:07', '21:07', '2026-12-23', 44)), 1)
  assert.equal(compareFiles(F('16:07', '21:07', '2026-12-23', 44), F('16:07', '21:07', '2026-12-23', 78)), -1)
  assert.equal(compareFiles(F('16:07', '21:07', '2026-12-23', 78, 2), F('16:07', '21:07', '2026-12-23', 78, 0)), -1)
  assert.equal(compareFiles(F('16:07', '21:07', '2026-12-23', 78), F('16:07', '21:07', '2026-12-23', 78)), 0)
})

test('same built_at, older request answers late with fewer bars: the bars do not go back', () => {
  let s = initialFetchState<TodayFile>()
  s = applyFetch(s, { seq: 1, at: 1000, file: F('13:10', '18:10', '2026-12-23', 44) })
  s = applyFetch(s, { seq: 3, at: 3000, file: F('16:07', '21:07', '2026-12-23', 78) })
  s = applyFetch(s, { seq: 2, at: 3500, file: F('16:07', '21:07', '2026-12-23', 60) })
  assert.equal(s.file?.bars.AAPL.length, 78); assert.equal(s.fileSeq, 3); assert.equal(s.checkedAt, 3000)
})

test('same built_at, identical content from an older request: nothing changes, the newer request keeps the file and the check time', () => {
  let s = initialFetchState<TodayFile>()
  s = applyFetch(s, { seq: 3, at: 3000, file: F('16:07', '21:07', '2026-12-23', 78) })
  const before = s
  s = applyFetch(s, { seq: 2, at: 3500, file: F('16:07', '21:07', '2026-12-23', 78) })
  assert.equal(s, before)
})

test('same built_at, older request carries genuinely newer content (more bars): it is accepted, the status stays with the newer request', () => {
  let s = initialFetchState<TodayFile>()
  s = applyFetch(s, { seq: 3, at: 3000, file: F('16:07', '21:07', '2026-12-23', 60) })
  s = applyFetch(s, { seq: 2, at: 3500, file: F('16:07', '21:07', '2026-12-23', 78) })
  assert.equal(s.file?.bars.AAPL.length, 78); assert.equal(s.fileSeq, 2); assert.equal(s.checkedAt, 3000); assert.equal(s.statusSeq, 3)
})

test('same built_at and content: a newer request replaces the file (seq tie-break), an older one does not', () => {
  let s = initialFetchState<TodayFile>()
  const a = F('16:07', '21:07', '2026-12-23', 78), b = F('16:07', '21:07', '2026-12-23', 78)
  s = applyFetch(s, { seq: 1, at: 1000, file: a })
  s = applyFetch(s, { seq: 2, at: 2000, file: b }); assert.equal(s.file, b)
  s = applyFetch(s, { seq: 1, at: 2500, file: a }); assert.equal(s.file, b)
})

test('an old failure after a newer success with equal built_at still does not mark failure', () => {
  let s = initialFetchState<TodayFile>()
  s = applyFetch(s, { seq: 2, at: 2000, file: F('16:07', '21:07', '2026-12-23', 78) })
  s = applyFetch(s, { seq: 1, at: 2500, file: null })
  assert.equal(s.failedSince, null); assert.equal(s.checkedAt, 2000)
})
