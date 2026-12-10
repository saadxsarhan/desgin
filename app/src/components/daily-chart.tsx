import { Bar, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Bar as DayBar } from '@/lib/universe'
import { lineLabel } from '@/components/fan-chart'

function build(bars: DayBar[]) {
  return bars.map((d, i) => {
    const win = bars.slice(Math.max(0, i - 19), i + 1)
    return { ...d, body: [Math.min(d.o, d.c), Math.max(d.o, d.c)] as [number, number], wick: [d.l, d.h] as [number, number], up: d.c >= d.o, ma20: i >= 19 ? win.reduce((s, x) => s + x.c, 0) / win.length : null }
  })
}

export function DailyChart({ bars, low52, label }: { bars: DayBar[]; low52?: number | null; label: string }) {
  const rows = build(bars)
  return (
    <div className="h-[220px] w-full" dir="ltr" role="img" aria-label={label}>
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
            {rows.map((r) => <Cell key={r.d} fill={r.up ? 'var(--chart-up)' : 'var(--chart-stop)'} />)}
          </Bar>
          <Bar dataKey="body" isAnimationActive={false}>
            {rows.map((r) => <Cell key={r.d} fill={r.up ? 'var(--chart-up)' : 'var(--chart-stop)'} />)}
          </Bar>
          <Line type="monotone" dataKey="ma20" stroke="var(--chart-target)" strokeWidth={1.25} dot={false} connectNulls isAnimationActive={false} />
          {low52 != null && low52 >= Math.min(...rows.map((r) => r.l)) - 4 && <ReferenceLine y={low52} stroke="var(--color-mute)" strokeDasharray="2 4" label={lineLabel('أدنى 52 أسبوعاً', 'var(--color-mute)')} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
