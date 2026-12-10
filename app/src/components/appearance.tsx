import { useEffect, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { IconSun, IconMoon, IconDeviceDesktop, IconPalette, IconCheck } from '@tabler/icons-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

type Theme = 'dark' | 'light' | 'system'
type Accent = 'saffron' | 'mint' | 'rose' | 'sky'
const accents: { id: Accent; name: string; dark: string; light: string }[] = [
  { id: 'saffron', name: 'زعفران', dark: '#e9b94a', light: '#a9731a' },
  { id: 'mint', name: 'نعناع', dark: '#6fcfae', light: '#1e7f60' },
  { id: 'rose', name: 'ورد', dark: '#e99aa6', light: '#b0445a' },
  { id: 'sky', name: 'سماء', dark: '#8cc5ea', light: '#2a6f9e' },
]
const KEY = 'trading-room.appearance'

function read(): { theme: Theme; accent: Accent } {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}')
    return { theme: s.theme ?? 'dark', accent: s.accent ?? 'saffron' }
  } catch { return { theme: 'dark', accent: 'saffron' } }
}

function resolve(theme: Theme): 'dark' | 'light' {
  if (theme !== 'system') return theme
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

export function useAppearance() {
  const [state, setState] = useState(read)
  useEffect(() => {
    const apply = () => {
      document.documentElement.dataset.theme = resolve(state.theme)
      document.documentElement.dataset.accent = state.accent
    }
    apply()
    try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private mode */ }
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [state])
  return [state, setState] as const
}

export function AppearanceMenu() {
  const [state, setState] = useAppearance()
  const isLight = resolve(state.theme) === 'light'
  const themes: { id: Theme; name: string; icon: typeof IconSun }[] = [
    { id: 'light', name: 'فاتح', icon: IconSun },
    { id: 'dark', name: 'داكن', icon: IconMoon },
    { id: 'system', name: 'النظام', icon: IconDeviceDesktop },
  ]
  return (
    <div className="flex items-center gap-1">
      <button
        onClick={() => { const next = isLight ? 'dark' : 'light'; setState((s) => ({ ...s, theme: next })); toast(next === 'light' ? 'الوضع الفاتح' : 'الوضع الداكن', { description: 'يُحفظ في هذا المتصفح.' }) }}
        className="grid size-10 place-items-center rounded-full text-ivory-2 hover:bg-ink-3 hover:text-ivory"
        aria-label={isLight ? 'بدّل إلى الوضع الداكن' : 'بدّل إلى الوضع الفاتح'}
      >
        {isLight ? <IconMoon size={18} /> : <IconSun size={18} />}
      </button>
      <Popover.Root>
        <Popover.Trigger asChild>
          <button className="grid size-10 place-items-center rounded-full text-ivory-2 hover:bg-ink-3 hover:text-ivory" aria-label="المظهر"><IconPalette size={18} /></button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={8} className="z-50 w-72 rounded-3xl border border-ink-4 bg-ink-2 p-4 shadow-2xl shadow-black/30 outline-none">
            <div className="text-sm font-semibold">المظهر</div>
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-ink-3 p-1">
              {themes.map((t) => (
                <button key={t.id} onClick={() => setState((s) => ({ ...s, theme: t.id }))} className={cn('flex h-9 items-center justify-center gap-1.5 rounded-full text-xs', state.theme === t.id ? 'bg-ink-2 text-ivory shadow' : 'text-mute hover:text-ivory')}>
                  <t.icon size={14} /> {t.name}
                </button>
              ))}
            </div>
            <div className="mt-4 text-xs text-mute">اللون الرئيسي</div>
            <div className="mt-2 flex gap-2">
              {accents.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setState((s) => ({ ...s, accent: a.id }))}
                  className="group flex flex-1 flex-col items-center gap-1.5 rounded-2xl py-2 hover:bg-ink-3"
                  aria-label={a.name}
                  aria-pressed={state.accent === a.id}
                >
                  <span className="grid size-8 place-items-center rounded-full ring-2 ring-offset-2 ring-offset-ink-2" style={{ background: isLight ? a.light : a.dark, boxShadow: 'none', ['--tw-ring-color' as string]: state.accent === a.id ? (isLight ? a.light : a.dark) : 'transparent' }}>
                    {state.accent === a.id && <IconCheck size={14} className={isLight ? 'text-white' : 'text-ink'} />}
                  </span>
                  <span className="text-[11px] text-ivory-2">{a.name}</span>
                </button>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-mute">الذهب للهدف، والمرجاني للوقف، والنعناع للصعود تبقى كما هي في الرسوم مهما غيّرت.</p>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}
