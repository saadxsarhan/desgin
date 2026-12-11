import { useEffect, useState } from 'react'

export type Headline = { t: string; title: string; ar?: string; link: string; src: string; tags: string[]; score: number; mentions: boolean }
export type Sentiment = { index: number; mean: number; pos: number; neg: number; neu: number; confidence: number }
export type SymbolNews = { items: Headline[]; sentiment: Sentiment | null }
type NewsFile = { built_at: string; symbols: Record<string, SymbolNews> }

export const tagName: Record<string, string> = {
  earnings: 'أرباح', analyst: 'محلل', legal: 'قانوني', deal: 'صفقة', capital: 'رأس مال', people: 'أشخاص', risk: 'خطر', halt: 'إيقاف', regulatory: 'تنظيمي', macro: 'اقتصاد كلي',
}

let newsP: Promise<NewsFile> | null = null
export const loadNews = () => (newsP ??= fetch('./data/news.json').then((r) => r.json()))

export function useNews(symbol: string) {
  const [n, setN] = useState<{ builtAt: string; data: SymbolNews | null } | undefined>(undefined)
  useEffect(() => { let on = true; setN(undefined); loadNews().then((f) => on && setN({ builtAt: f.built_at, data: f.symbols[symbol] ?? null })).catch(() => on && setN({ builtAt: '', data: null })); return () => { on = false } }, [symbol])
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
