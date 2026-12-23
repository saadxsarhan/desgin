// The alert store and firing rule, isolated from React and the browser: an in-memory localStorage, a stubbed toast,
// and the hook's effect body exercised through the exported helpers.
import test from 'node:test'
import assert from 'node:assert/strict'

const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } }
const { setAlert, clearAlert, armed, fireIfBroken } = await import('../src/lib/alerts-core.ts')

test('one alert per symbol; setting again replaces the level', () => {
  setAlert('AAPL', 342.96); setAlert('AAPL', 343.5); setAlert('NVDA', 136.58)
  const all = JSON.parse(store.get('trading-room.alerts')!) as { symbol: string; level: number }[]
  // replacing re-appends, so AAPL now follows its own earlier slot: compare as a set keyed by symbol
  assert.deepEqual(all.map((a) => [a.symbol, a.level]).sort(), [['AAPL', 343.5], ['NVDA', 136.58]])
  assert.equal(all.filter((a) => a.symbol === 'AAPL').length, 1)
})

test('fires once, only in the regular session after 9:45, only at or above the level', () => {
  clearAlert('AAPL'); clearAlert('NVDA'); setAlert('AAPL', 343.5)
  assert.equal(fireIfBroken('AAPL', 344, { session: 'regular', minutes: 580 }, 1000), null, 'before 9:45')
  assert.equal(fireIfBroken('AAPL', 344, { session: 'pre', minutes: 500 }, 1000), null, 'pre-market')
  assert.equal(fireIfBroken('AAPL', 343.49, { session: 'regular', minutes: 600 }, 1000), null, 'below level')
  const hit = fireIfBroken('AAPL', 343.5, { session: 'regular', minutes: 600 }, 1000)
  assert.deepEqual(hit, { symbol: 'AAPL', level: 343.5, firedAt: 1000, firedPrice: 343.5 })
  assert.equal(fireIfBroken('AAPL', 350, { session: 'regular', minutes: 601 }, 2000), null, 'already fired')
  assert.equal(armed('AAPL'), null)
})

test('an alert for another symbol never fires for this one', () => {
  clearAlert('AAPL'); setAlert('NVDA', 136.58)
  assert.equal(fireIfBroken('AAPL', 999, { session: 'regular', minutes: 600 }, 1000), null)
})
