import { useEffect, useState } from 'react'
import { searchStocks, type Stock } from '@/lib/universe'
import { Command } from 'cmdk'
import * as Dialog from '@radix-ui/react-dialog'
import {
  IconRadar2, IconNews, IconDoorEnter, IconDoorExit, IconHourglassHigh, IconWallet, IconShieldCheck,
  IconBuildingBank, IconBellRinging, IconReportAnalytics, IconGavel, IconSearch, IconChartCandle, IconNotebook,
} from '@tabler/icons-react'

export type Where = 'page' | 'chat' | 'none'
export type Cmd = { id: string; title: string; hint: string; icon: typeof IconRadar2; group: 'سلسلة الصفقة' | 'أثناء الصفقة' | 'على جدول'; where: Where }
export const whereLabel: Record<Where, string> = { page: 'في الصفحة', chat: 'في المحادثة فقط', none: 'غير متاح هنا' }

export const commands: Cmd[] = [
  { id: 'scanner', title: 'امسح السوق', hint: 'trader-scanner', icon: IconRadar2, group: 'سلسلة الصفقة', where: 'page' },
  { id: 'news', title: 'أخبار قائمة المراقبة', hint: 'trader-news', icon: IconNews, group: 'سلسلة الصفقة', where: 'page' },
  { id: 'entry', title: 'راقب الدخول', hint: 'trader-entry', icon: IconDoorEnter, group: 'سلسلة الصفقة', where: 'page' },
  { id: 'exit', title: 'خطّط الخروج', hint: 'trader-exit', icon: IconDoorExit, group: 'سلسلة الصفقة', where: 'page' },
  { id: 'timemachine', title: 'شغّل آلة الزمن', hint: 'trader-timemachine', icon: IconHourglassHigh, group: 'سلسلة الصفقة', where: 'page' },
  { id: 'budget', title: 'حدّد حجم المركز', hint: 'trader-budget', icon: IconWallet, group: 'سلسلة الصفقة', where: 'page' },
  { id: 'risk', title: 'افحص المخاطر', hint: 'trader-risk', icon: IconShieldCheck, group: 'سلسلة الصفقة', where: 'page' },
  { id: 'broker', title: 'أرسل إلى الوسيط', hint: 'trader-broker', icon: IconBuildingBank, group: 'سلسلة الصفقة', where: 'none' },
  { id: 'alerts', title: 'نبّهني عند سعر', hint: 'trader-alerts', icon: IconBellRinging, group: 'أثناء الصفقة', where: 'page' },
  { id: 'analyst', title: 'حلّل نتائج الأرباح', hint: 'trader-analyst', icon: IconReportAnalytics, group: 'على جدول', where: 'chat' },
  { id: 'pelosi', title: 'صفقات الكونغرس', hint: 'trader-pelosi', icon: IconGavel, group: 'على جدول', where: 'chat' },
]

export function CommandPalette({ onRun, stocks, onPick, current }: { onRun: (c: Cmd) => void; stocks: Stock[]; onPick: (symbol: string) => void; current: string }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const hits = searchStocks(stocks, q)
  const typed = q.trim().toUpperCase()
  const typedIsNew = /^[A-Z.-]{1,6}$/.test(typed) && !hits.some((h) => h.s === typed)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'ن') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setOpen((o) => !o) }
    }
    document.addEventListener('keydown', down)
    return () => document.removeEventListener('keydown', down)
  }, [])
  const groups = Array.from(new Set(commands.map((c) => c.group)))
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex h-10 w-full max-w-md items-center gap-3 rounded-full border border-ink-4 bg-ink-2/70 px-4 text-sm text-mute hover:border-mute/40 hover:text-ivory-2"
      >
        <IconSearch size={16} />
        <span className="flex-1 text-start">ابحث عن سهم أو اكتب أمراً · الحالي <span dir="ltr" className="num text-ivory">{current}</span></span>
        <kbd className="rounded-md border border-ink-4 px-1.5 py-0.5 text-[11px] text-ivory-2">⌘K</kbd>
      </button>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/70 backdrop-blur-sm" />
          <Dialog.Content className="fixed start-1/2 top-[18vh] z-50 w-[min(92vw,38rem)] translate-x-1/2 overflow-hidden rounded-3xl border border-ink-4 bg-ink-2 shadow-2xl shadow-black/50 outline-none">
            <Dialog.Title className="sr-only">قائمة الأوامر</Dialog.Title>
            <Command label="قائمة الأوامر" loop shouldFilter={false}>
              <div className="border-b border-ink-4">
                <Command.Input placeholder="رمز السهم أو اسم الشركة، أو أمر" autoFocus value={q} onValueChange={setQ} />
              </div>
              <Command.List>
                {(!q || 'رادار الافتتاح radar سجل الصفقات journal'.includes(q.toLowerCase())) && (
                  <Command.Group heading="صفحات">
                    <Command.Item value="page-radar" onSelect={() => { setOpen(false); setQ(''); onPick('radar') }}>
                      <IconRadar2 size={18} className="text-saffron" />
                      <span className="flex-1">رادار الافتتاح</span>
                      <span dir="ltr" className="text-xs text-mute">#radar</span>
                    </Command.Item>
                    <Command.Item value="page-journal" onSelect={() => { setOpen(false); setQ(''); onPick('journal') }}>
                      <IconNotebook size={18} className="text-saffron" />
                      <span className="flex-1">سجل الصفقات</span>
                      <span dir="ltr" className="text-xs text-mute">#journal</span>
                    </Command.Item>
                  </Command.Group>
                )}
                <Command.Group heading={q ? 'أسهم' : 'الأكثر تداولاً'}>
                  {hits.map((st) => (
                    <Command.Item key={st.s} value={`stock-${st.s}`} onSelect={() => { setOpen(false); setQ(''); onPick(st.s) }}>
                      <IconChartCandle size={18} className="text-saffron" />
                      <span dir="ltr" className="num w-16 font-semibold">{st.s}</span>
                      <span className="flex-1 truncate text-ivory-2">{st.n}</span>
                      <span dir="ltr" className={`num text-xs ${st.chg < 0 ? 'text-coral' : 'text-mint'}`}>{st.chg > 0 ? '+' : ''}{st.chg}%</span>
                    </Command.Item>
                  ))}
                  {typedIsNew && (
                    <Command.Item value={`stock-new-${typed}`} onSelect={() => { setOpen(false); setQ(''); onPick(typed) }}>
                      <IconChartCandle size={18} className="text-mute" />
                      <span dir="ltr" className="num w-16 font-semibold">{typed}</span>
                      <span className="flex-1 text-mute">خارج قاعدة التحليل: السعر والتصنيف الشرعي من أبيان فقط</span>
                    </Command.Item>
                  )}
                </Command.Group>
                <Command.Empty>لا شيء بهذا الاسم.</Command.Empty>
                {groups.map((g) => (
                  <Command.Group key={g} heading={g}>
                    {commands.filter((c) => c.group === g && (!q || `${c.title} ${c.hint}`.toLowerCase().includes(q.toLowerCase()))).map((c) => (
                      <Command.Item key={c.id} value={`${c.title} ${c.hint}`} onSelect={() => { setOpen(false); onRun(c) }}>
                        <c.icon size={18} className="text-saffron" />
                        <span className="flex-1">{c.title}</span>
                        <span className={`text-xs ${c.where === 'page' ? 'text-mute' : 'text-coral'}`}>{whereLabel[c.where]}</span>
                        <span dir="ltr" className="text-xs text-mute">/{c.hint}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                ))}
              </Command.List>
            </Command>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}
