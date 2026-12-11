// How wrong can the decision be? The decision rests on the share of trades where the target came before the stop.
// With `hits` targets and `misses` stops observed in the history, the true share has a Beta(1 + hits, 1 + misses)
// posterior. The error of a "no trade" is the probability that the true share is at least the break-even share
// 1 / (1 + R); the error of a "trade" is the probability that it is below it.
function logGamma(z: number): number {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z)
  z -= 1
  let x = c[0]
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i)
  const t = z + g + 0.5
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x)
}
function betacf(x: number, a: number, b: number) {
  const MAXIT = 200, EPS = 3e-12, FPMIN = 1e-300
  const qab = a + b, qap = a + 1, qam = a - 1
  let c = 1, d = 1 - (qab * x) / qap
  if (Math.abs(d) < FPMIN) d = FPMIN
  d = 1 / d
  let h = d
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN
    d = 1 / d; h *= d * c
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < EPS) break
  }
  return h
}
/** Regularized incomplete beta I_x(a, b): P(Beta(a, b) <= x). */
export function betaCdf(x: number, a: number, b: number) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x))
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(x, a, b)) / a : 1 - (bt * betacf(1 - x, b, a)) / b
}

export type DecisionError = { pWrong: number; even: number; lo: number; hi: number; n: number; share: number }
export function decisionError(hits: number, misses: number, targetR: number, decision: 'go' | 'no'): DecisionError {
  const a = 1 + hits, b = 1 + misses
  const even = 1 / (1 + targetR)
  const pAbove = 1 - betaCdf(even, a, b)
  const pWrong = decision === 'no' ? pAbove : 1 - pAbove
  // 90% credible interval by bisection
  const q = (p: number) => { let lo = 0, hi = 1; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (betaCdf(m, a, b) < p) lo = m; else hi = m } return (lo + hi) / 2 }
  return { pWrong, even, lo: q(0.05), hi: q(0.95), n: hits + misses, share: a / (a + b) }
}
