import { Bar, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { daily } from '@/data/nvda'

const rows = daily.map((d, i) => {
  const win = daily.slice(Math.max(0, i - 19), i + 1)
  return { ...d, body: [Math.min(d.o, d.c), Math.max(d.o, d.c)] as [number, number], wick: [d.l, d.h] as [number, number], up: d.c >= d.o, ma20: i >= 19 ? win.reduce((s, x) => s + x.c, 0) / win.length : null }
})
const low52 = 124.5

export function DailyChart() {
  return (
    <div className="h-[220px] w-full" dir="ltr" role="img" aria-label="شموع إنفيديا اليومية لثلاثة أشهر، من 243 إلى 131، تحت متوسط عشرين يوماً">
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 8, right: 48, bottom: 0, left: 12 }} barCategoryGap="30%">
          <XAxis dataKey="d" tickLine={false} axisLine={{ stroke: 'var(--color-ink-4)' }} tickFormatter={(v: string) => v.slice(5).replace('-', '/')} interval="preserveStartEnd" minTickGap={36} />
          <YAxis orientation="right" domain={['dataMin - 4', 'dataMax + 4']} tickLine={false} axisLine={false} width={44} tickFormatter={(v) => v.toFixed(0)} />
          <Tooltip
            cursor={{ fill: 'var(--color-ink-3)' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const p = payload[0].payload as (typeof rows)[number]
              return (
                <div dir="rtl" className="num rounded-xl bg-ivory px-3 py-2 text-xs text-ink shadow-lg">
                  <div className="mb-1 font-semibold">{p.d}</div>
                  <div>افتتاح {p.o} · أعلى {p.h} · أدنى {p.l} · إغلاق {p.c}</div>
                  <div>الحجم {p.v} مليون سهم</div>
                </div>
              )
            }}
          />
          <Bar dataKey="wick" barSize={1} isAnimationActive={false}>
            {rows.map((r) => <Cell key={r.d} fill={r.up ? 'var(--color-mint)' : 'var(--color-coral)'} />)}
          </Bar>
          <Bar dataKey="body" isAnimationActive={false}>
            {rows.map((r) => <Cell key={r.d} fill={r.up ? 'var(--color-mint)' : 'var(--color-coral)'} />)}
          </Bar>
          <Line type="monotone" dataKey="ma20" stroke="var(--color-saffron)" strokeWidth={1.25} dot={false} connectNulls isAnimationActive={false} />
          <ReferenceLine y={low52} stroke="var(--color-mute)" strokeDasharray="2 4" label={{ value: 'أدنى 52 أسبوعاً', position: 'insideBottomLeft', fill: 'var(--color-mute)', fontSize: 11 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
