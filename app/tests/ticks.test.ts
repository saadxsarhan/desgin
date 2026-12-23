// The recorder in isolation: no claude bridge, an in-memory localStorage. Proves what is stored, which is all the
// chart can ever draw, and that nothing else in the app reads this store (see the grep in the review).
import test from 'node:test'
import assert from 'node:assert/strict'

const store = new Map<string, string>()
;(globalThis as unknown as { window: unknown }).window = { claude: undefined, setInterval, clearInterval }
;(globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } }
;(globalThis as unknown as { document: unknown }).document = { visibilityState: 'visible' }

const { recordTick, loadTicks, nyDay } = await import('../src/lib/ticks.ts')

test('a sample a minute apart is stored even when the price is unchanged; a sample under 55 s later is not', async () => {
  const day = nyDay(new Date(1_800_000_000_000)); const base = 1_800_000_000_000
  await recordTick('TST', 10, base)
  await recordTick('TST', 10, base + 60_000)      // same price, one minute later: kept (it is coverage, flagged later as a flat run)
  await recordTick('TST', 10, base + 90_000)      // 30 s after the previous: dropped
  await recordTick('TST', 10.5, base + 120_000)
  const pts = await loadTicks('TST', day)
  assert.deepEqual(pts, [[base, 10], [base + 60_000, 10], [base + 120_000, 10.5]])
  const saved = JSON.parse(store.get('trading-room.ticks') ?? '{}')
  assert.deepEqual(saved[`TST_${day}`], pts)
})

test('the browser store keeps only the last three days', async () => {
  const dayMs = 86_400_000; const base = 1_800_000_000_000
  for (let d = 0; d < 5; d++) await recordTick('OLD', 1 + d, base + d * dayMs)
  const saved = JSON.parse(store.get('trading-room.ticks') ?? '{}')
  const days = Object.keys(saved).filter((k) => k.startsWith('OLD_')).length
  assert.equal(days, 3)
})
