import { useEffect, useState } from 'react'

export type Headline = { t: string; title: string; ar?: string; link: string; src: string; tags: string[]; score: number; mentions: boolean }
export type Sentiment = { index: number; mean: number; pos: number; neg: number; neu: number; confidence: number }
export type SymbolNews = { items: Headline[]; sentiment: Sentiment | null }
type NewsFile = { built_at: string; symbols: Record<string, SymbolNews> }

export const tagName: Record<string, string> = {
  earnings: 'أرباح', analyst: 'محلل', legal: 'قانوني', deal: 'صفقة', capital: 'رأس مال', people: 'أشخاص', risk: 'خطر', halt: 'إيقاف', regulatory: 'تنظيمي', macro: 'اقتصاد كلي',
}

// The page cannot reach news sites, so it re-reads its own news.json every minute, past the browser cache.
// A scheduled run rewrites that file; viewers see new headlines within a minute without reloading.
let newsP: Promise<NewsFile> | null = null
let lastBuilt = ''
export const loadNews = (fresh = false) => {
  if (fresh || !newsP) newsP = fetch('./data/news.json', fresh ? { cache: 'no-store' } : undefined).then((r) => r.json())
  return newsP
}
export const NEWS_POLL_MS = 60_000

export function useNews(symbol: string) {
  const [n, setN] = useState<{ builtAt: string; data: SymbolNews | null; freshSince?: string } | undefined>(undefined)
  useEffect(() => {
    let on = true
    setN(undefined)
    const apply = (f: NewsFile, fresh: boolean) => {
      if (!on) return
      const changed = fresh && lastBuilt && f.built_at !== lastBuilt
      lastBuilt = f.built_at
      setN((prev) => ({ builtAt: f.built_at, data: f.symbols[symbol] ?? null, freshSince: changed ? (prev?.builtAt ?? undefined) : prev?.freshSince }))
    }
    loadNews().then((f) => apply(f, false)).catch(() => on && setN({ builtAt: '', data: null }))
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') loadNews(true).then((f) => apply(f, true)).catch(() => {}) }, NEWS_POLL_MS)
    return () => { on = false; window.clearInterval(id) }
  }, [symbol])
  return n
}

export function sentimentLabel(s: Sentiment | null | undefined) {
  if (!s || s.pos + s.neg === 0) return 'بلا ميل واضح'
  const i = s.index
  if (i >= 40) return 'إيجابية بوضوح'
  if (i >= 15) return 'إيجابية قليلاً'
  if (i <= -40) return 'سلبية بوضوح'
  if (i <= -15) return 'سلبية قليلاً'
  return 'متوازنة'
}
