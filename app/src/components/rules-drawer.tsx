import { useState } from 'react'
import { Drawer } from 'vaul'
import * as Slider from '@radix-ui/react-slider'
import * as Switch from '@radix-ui/react-switch'
import { toast } from 'sonner'
import { IconAdjustmentsHorizontal } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'

export type Rules = { budget: number; maxLoss: number; dailyLoss: number; tradesPerDay: number; minRR: number; paper: boolean; autopilot: boolean; autoScope: number }
export const defaultRules: Rules = { budget: 5000, maxLoss: 50, dailyLoss: 150, tradesPerDay: 3, minRR: 2, paper: true, autopilot: false, autoScope: 15 }

function Row({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-3 border-b border-ink-3 py-4 last:border-0">
      <div className="text-sm text-ivory-2">{label}</div>
      <div className="num text-base font-medium text-saffron-2">{value}</div>
      <div className="col-span-2">{children}</div>
    </div>
  )
}

function Range({ value, min, max, step, onChange }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <Slider.Root dir="rtl" className="relative flex h-5 w-full touch-none select-none items-center" value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)}>
      <Slider.Track className="relative h-1 grow rounded-full bg-ink-4"><Slider.Range className="absolute h-full rounded-full bg-saffron" /></Slider.Track>
      <Slider.Thumb className="block size-4 rounded-full bg-ivory shadow ring-2 ring-ink focus-visible:outline-none focus-visible:ring-saffron" aria-label="قيمة" />
    </Slider.Root>
  )
}

export function RulesDrawer({ rules, onChange }: { rules: Rules; onChange: (r: Rules) => void }) {
  const [draft, setDraft] = useState(rules)
  const [open, setOpen] = useState(false)
  const set = <K extends keyof Rules>(k: K, v: Rules[K]) => setDraft((d) => ({ ...d, [k]: v }))
  return (
    <Drawer.Root open={open} onOpenChange={(o) => { setOpen(o); if (o) setDraft(rules) }} direction="bottom">
      <Drawer.Trigger asChild>
        <Button variant="quiet"><IconAdjustmentsHorizontal /> قواعدي</Button>
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-ink/70" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88vh] w-full max-w-xl flex-col rounded-t-3xl border-t border-ink-4 bg-ink-2 outline-none">
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-ink-4" />
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">
            <Drawer.Title className="text-xl font-semibold">قواعدي</Drawer.Title>
            <Drawer.Description className="mt-1 text-sm text-mute">مدير المخاطر يرفض أي أمر يخرج عن هذه الحدود، قبل أن يصل إلى الوسيط.</Drawer.Description>
            <div className="mt-4">
              <Row label="رأس المال للتداول اليومي" value={`$${draft.budget.toLocaleString('en-US')}`}><Range value={draft.budget} min={1000} max={50000} step={500} onChange={(v) => set('budget', v)} /></Row>
              <Row label="أقصى خسارة في الصفقة" value={`$${draft.maxLoss}`}><Range value={draft.maxLoss} min={10} max={500} step={5} onChange={(v) => set('maxLoss', v)} /></Row>
              <Row label="حد الخسارة اليومي" value={`$${draft.dailyLoss}`}><Range value={draft.dailyLoss} min={25} max={1500} step={25} onChange={(v) => set('dailyLoss', v)} /></Row>
              <Row label="صفقات في اليوم" value={`${draft.tradesPerDay}`}><Range value={draft.tradesPerDay} min={1} max={10} step={1} onChange={(v) => set('tradesPerDay', v)} /></Row>
              <Row label="أدنى عائد إلى مخاطرة" value={`${draft.minRR.toFixed(1)}R`}><Range value={draft.minRR} min={1} max={4} step={0.5} onChange={(v) => set('minRR', v)} /></Row>
              <div className="flex items-center justify-between border-b border-ink-3 py-4">
                <div>
                  <div className="text-sm text-ivory-2">الطيار الآلي الورقي</div>
                  <div className="text-xs text-mute">يفتح صفقات ورقية بنفسه حين تجتمع القواعد: اختراق النطاق الافتتاحي بسعر أبيان، وآلة الزمن تميل إلى الهدف، وضمن حدودك. يعمل والصفحة مفتوحة فقط.</div>
                </div>
                <Switch.Root checked={draft.autopilot} onCheckedChange={(v) => set('autopilot', v)} className="relative h-6 w-11 shrink-0 rounded-full bg-ink-4 data-[state=checked]:bg-saffron/80" aria-label="الطيار الآلي الورقي">
                  <Switch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-ivory transition-transform data-[state=checked]:-translate-x-5" />
                </Switch.Root>
              </div>
              {draft.autopilot && <Row label="كم سهماً يراقب من الرادار" value={`${draft.autoScope}`}><Range value={draft.autoScope} min={5} max={40} step={5} onChange={(v) => set('autoScope', v)} /></Row>}
              <div className="flex items-center justify-between py-4">
                <div>
                  <div className="text-sm text-ivory-2">تداول ورقي</div>
                  <div className="text-xs text-mute">أوامر تجريبية بلا مال حقيقي. الانتقال للحساب الحقيقي قرارك أنت.</div>
                </div>
                <Switch.Root checked={draft.paper} onCheckedChange={(v) => set('paper', v)} className="relative h-6 w-11 rounded-full bg-ink-4 data-[state=checked]:bg-mint/70" aria-label="تداول ورقي">
                  <Switch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-ivory transition-transform data-[state=checked]:-translate-x-5" />
                </Switch.Root>
              </div>
            </div>
            <div className="mt-2 flex gap-3">
              <Button className="flex-1" onClick={() => { onChange(draft); setOpen(false); toast.success('حُفظت القواعد', { description: `أقصى خسارة $${draft.maxLoss} في الصفقة، $${draft.dailyLoss} في اليوم.` }) }}>احفظ القواعد</Button>
              <Button variant="ghost" onClick={() => setOpen(false)}>إلغاء</Button>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
