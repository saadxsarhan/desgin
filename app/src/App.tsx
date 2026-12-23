import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { IconMoonStars, IconShieldCheck, IconRadar2, IconChartCandle, IconNotebook, IconRobot } from '@tabler/icons-react'
import { JournalView } from '@/components/journal'
import { Button } from '@/components/ui/button'
import { RadarView } from '@/components/radar-view'
import { Tip } from '@/components/ui/tooltip'
import { CommandPalette, type Cmd } from '@/components/command-palette'
import { RulesDrawer, defaultRules, type Rules } from '@/components/rules-drawer'
import { AppearanceMenu } from '@/components/appearance'
import { StockView, type Focus } from '@/components/stock-view'
import { useSymbolRoute, useUniverse } from '@/lib/universe'
import { nyNow, sessionName } from '@/lib/market'
import { PaperContext, usePaperEngine, usePaperStore } from '@/lib/paper'
import { usePrices } from '@/lib/live-price'
import { useTickRecorder } from '@/lib/ticks'
import { PaperBook } from '@/components/paper-book'
import { AutopilotCard } from '@/components/autopilot-card'
import { useAutopilot } from '@/lib/autopilot'
import { heartbeat } from '@/lib/heartbeat'
import { useRadar } from '@/lib/radar'
import { useMemo } from 'react'

// Headlines the news skill read in the chat for NVDA on 2026-12-08. Other symbols get theirs the same way, on request.

export default function App() {
  const [rules, setRules] = useState<Rules>(() => { try { return { ...defaultRules, ...JSON.parse(localStorage.getItem('trading-room.rules') || '{}') } } catch { return defaultRules } })
  useEffect(() => { try { localStorage.setItem('trading-room.rules', JSON.stringify(rules)) } catch { /* private mode */ } }, [rules])
  const [symbol, go] = useSymbolRoute('NVDA')
  const universe = useUniverse()
  const stocks = universe?.stocks ?? []
  const clock = nyNow()
  const paper = usePaperStore()
  const openSymbols = paper.state.trades.filter((t) => t.status === 'open').map((t) => t.symbol)
  const radar = useRadar()
  const watch = useMemo(() => {
    if (!rules.autopilot) return [] as string[]
    const pick = [...((radar?.open?.rows ?? []).map((r) => r.s)), ...((radar?.pre?.rows ?? []).map((r) => r.s))]
    return Array.from(new Set(pick)).slice(0, rules.autoScope)
  }, [radar, rules.autopilot, rules.autoScope])
  const priceSymbols = useMemo(() => Array.from(new Set([...openSymbols, ...watch])), [openSymbols.join(','), watch.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  const prices = usePrices(priceSymbols)
  const auto = useAutopilot(rules.autopilot, rules, paper, watch, prices)
  // a status document every minute, from the latest values, whether or not the autopilot had anything to do
  const hb = { enabled: rules.autopilot, symbols: watch, radarLoaded: radar !== undefined, radarRows: (radar?.open?.rows?.length ?? 0) + (radar?.pre?.rows?.length ?? 0), prices: Object.keys(prices).length, open: openSymbols, todayTrades: paper.state.trades.filter((t) => t.day === new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())).length, log: auto.log.slice(0, 5), lastCheck: auto.lastCheck, backend: paper.state.backend }
  const hbRef = useRef(hb); hbRef.current = hb
  useEffect(() => { const tick = () => heartbeat(hbRef.current as unknown as Record<string, unknown>, true); const id = window.setInterval(tick, 60_000); const t0 = window.setTimeout(tick, 8_000); return () => { window.clearInterval(id); window.clearTimeout(t0) } }, [])
  usePaperEngine(paper, prices)
  useTickRecorder({ symbol: '' }, prices)
  const lastStock = useRef('NVDA'); if (symbol !== 'radar' && symbol !== 'journal') lastStock.current = symbol
  const [focus, setFocus] = useState<Focus | undefined>()
  const run = (c: Cmd) => {
    if (c.where === 'none') return toast.error(`${c.title}: غير متاح في الصفحة`, { description: 'لا اتصال وسيط ولا إرسال أوامر من هنا. المتاح هو الدفتر الورقي بلا وسيط.', icon: <c.icon size={18} /> })
    if (c.where === 'chat') return toast(`${c.title}: في محادثة Claude فقط`, { description: `اطلب /${c.hint} هناك باسم السهم. هذه الصفحة لا تقرأ هذا المصدر.`, icon: <c.icon size={18} /> })
    if (c.id === 'scanner') { go('radar'); return toast('رادار الافتتاح', { description: 'المسح يُحسب من ملف الرادار المجدول، لا من فحص لحظي.', icon: <c.icon size={18} /> }) }
    if (symbol === 'radar' || symbol === 'journal') go(lastStock.current)
    window.setTimeout(() => setFocus({ id: c.id, n: Date.now() }), symbol === 'radar' || symbol === 'journal' ? 350 : 0)
  }

  return (
    <PaperContext.Provider value={paper}>
    <main className="mx-auto max-w-7xl px-5 pb-20 pt-6 sm:px-8">
      <header className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-saffron text-ink"><IconMoonStars size={20} /></span>
          <div>
            <div className="text-lg font-semibold leading-tight">غرفة التداول</div>
            <div className="flex items-center gap-2 text-xs text-mute"><span>{sessionName[clock.session]} · نيويورك {clock.label}</span></div>
          </div>
        </div>
        <div className="flex-1 min-w-[16rem]"><CommandPalette onRun={run} stocks={stocks} onPick={go} current={symbol} /></div>
        <div className="flex items-center gap-2">
          {symbol === 'radar' || symbol === 'journal' ? <Button variant="quiet" onClick={() => go('NVDA')}><IconChartCandle /> الأسهم</Button> : <Button variant="quiet" onClick={() => go('radar')}><IconRadar2 /> الرادار</Button>}
          {symbol !== 'journal' && <Button variant="quiet" onClick={() => go('journal')}><IconNotebook /> السجل</Button>}
          <AppearanceMenu />
          <RulesDrawer rules={rules} onChange={setRules} />
          {/* The same autopilot switch as in the rules drawer, bound to the saved rules.autopilot. Paper trades only: the
              autopilot never sends an order anywhere. The second line reports what it is actually doing right now. */}
          <Tip label={rules.autopilot ? 'الطيار الورقي يعمل ما دامت هذه الصفحة مفتوحة: يفتح صفقات ورقية بلا وسيط من رموز الرادار ضمن قواعدك. اضغط للإيقاف.' : 'الطيار الورقي متوقف: لا يفتح أي صفقة ورقية. اضغط للتشغيل. لا أوامر حقيقية في الحالتين.'}>
            <Button variant={rules.autopilot ? 'default' : 'quiet'} aria-pressed={rules.autopilot} data-testid="autopilot-toggle"
              onClick={() => { const next = !rules.autopilot; setRules((r) => ({ ...r, autopilot: next })); toast(next ? 'الطيار الورقي يعمل' : 'الطيار الورقي متوقف', { description: next ? 'صفقات ورقية فقط، والصفحة مفتوحة. لم تُفتح أي صفقة بهذا الضغط.' : 'لن يفتح صفقات جديدة. المراكز الورقية المفتوحة يتابعها الدفتر حتى إغلاقها.', icon: <IconRobot size={18} /> }) }}>
              <IconRobot /> {rules.autopilot ? 'الطيار الورقي: يعمل' : 'الطيار الورقي: متوقف'}
              <span data-testid="autopilot-state" className="num ms-1 text-[11px] opacity-80">{rules.autopilot ? (clock.session !== 'regular' ? `· ${clock.session === 'closed' ? 'السوق مغلق' : 'خارج نافذة الدخول'}` : radar === undefined ? '· ينتظر الرادار' : watch.length ? `· يراقب ${watch.length}` : '· لا رموز') : ''}</span>
            </Button>
          </Tip>
          <Tip label="كل الأوامر تجريبية حتى تغيّر ذلك في قواعدك"><span className="inline-flex items-center gap-1.5 rounded-full bg-mint/10 px-3 py-1.5 text-xs text-mint"><IconShieldCheck size={14} /> {rules.paper ? 'ورقي' : 'حقيقي'}</span></Tip>
        </div>
      </header>

      {symbol === 'radar' ? <RadarView go={go} rules={rules} /> : symbol === 'journal' ? <JournalView prices={prices} /> : (
      <StockView
        key={symbol}
        symbol={symbol}
        stock={stocks.find((x) => x.s === symbol)}
        builtAt={universe?.meta.built_at ?? ''}
        rules={rules}
        focus={focus}
      />)}

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <AutopilotCard enabled={rules.autopilot} symbols={watch} log={auto.log} lastCheckLabel={auto.lastCheckLabel} />
        <PaperBook prices={prices} defaultCash={rules.budget} />
      </section>

      <footer className="mt-10 text-xs leading-relaxed text-mute">
        {universe?.meta.count ? `قاعدة التحليل: ${universe.meta.count} سهماً، حُسبت ${universe.meta.built_at.slice(0, 16).replace('T', ' ')} بالتوقيت العالمي. ` : ''}بيانات Yahoo Finance المجانية، متأخرة وغير رسمية. أدوات تعليمية تقرأ وتحسب، لا نصيحة مالية. لا يُوضع أمر إلا بعد موافقة مدير المخاطر ونعم صريحة منك.
      </footer>
    </main>
    </PaperContext.Provider>
  )
}
