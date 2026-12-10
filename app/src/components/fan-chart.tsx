import { Area, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
// Reference-line labels drawn by hand: Recharts anchors its label at the text's logical start, which in Arabic is the
// right edge, so a label placed at the plot's left edge was clipped. direction=rtl with textAnchor=end pins the left edge.
export const lineLabel = (text: string, fill: string, above = true) => (p: { viewBox?: { x: number; y: number } }) => {
  const vb = p.viewBox ?? { x: 0, y: 0 }
  return <text x={vb.x + 8} y={above ? vb.y - 6 : vb.y + 14} fill={fill} fontSize={12} direction="rtl" textAnchor="end" className="num">{text}</text>
}

export type FanPoint = { t: string; p5: number; p25: number; p50: number; p75: number; p95: number }
export type FanPlan = { entry: number; stop: number; target: number }

export function FanChart({ fan, plan }: { fan: FanPoint[]; plan: FanPlan }) {
  const data = fan.map((b) => ({ ...b, outer: [b.p5, b.p95] as [number, number], inner: [b.p25, b.p75] as [number, number] }))
  const ticks = fan.filter((b, i) => i === 0 || b.t.endsWith(':00')).map((b) => b.t)
  const lo = Math.min(plan.stop, ...fan.map((b) => b.p5)), hi = Math.max(plan.target, ...fan.map((b) => b.p95))
  const pad = (hi - lo) * 0.08
  return (
    <div className="animate-draw h-[300px] w-full sm:h-[360px]" dir="ltr" role="img" aria-label={`مروحة احتمالات السعر بعد الدخول: الهدف ${plan.target} والوقف ${plan.stop}`}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 12, right: 56, bottom: 4, left: 16 }}>
          <defs>
            <linearGradient id="outer" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-target)" stopOpacity={0.22} />
              <stop offset="55%" stopColor="var(--color-ivory)" stopOpacity={0.06} />
              <stop offset="100%" stopColor="var(--chart-stop)" stopOpacity={0.26} />
            </linearGradient>
          </defs>
          <XAxis dataKey="t" ticks={ticks} tickLine={false} axisLine={{ stroke: 'var(--color-ink-4)' }} interval="preserveStartEnd" minTickGap={28} />
          <YAxis orientation="right" domain={[lo - pad, hi + pad]} tickLine={false} axisLine={false} width={52} tickFormatter={(v) => (hi - lo > 8 ? v.toFixed(0) : v.toFixed(2))} />
          <Tooltip
            cursor={{ stroke: 'var(--color-ivory-2)', strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const p = payload[0].payload as (typeof data)[number]
              return (
                <div dir="rtl" className="num rounded-xl bg-ivory px-3 py-2 text-xs text-ink shadow-lg">
                  <div className="mb-1 font-semibold">{p.t} بتوقيت نيويورك</div>
                  <div>الوسيط {p.p50.toFixed(2)}</div>
                  <div>نصف الإعادات بين {p.p25.toFixed(2)} و{p.p75.toFixed(2)}</div>
                  <div>تسعون بالمئة بين {p.p5.toFixed(2)} و{p.p95.toFixed(2)}</div>
                </div>
              )
            }}
          />
          <Area type="monotone" dataKey="outer" stroke="none" fill="url(#outer)" isAnimationActive={false} />
          <Area type="monotone" dataKey="inner" stroke="none" fill="var(--color-ivory)" fillOpacity={0.14} isAnimationActive={false} />
          <Line type="monotone" dataKey="p50" stroke="var(--color-ivory)" strokeWidth={1.75} dot={false} isAnimationActive={false} />
          <ReferenceLine y={plan.target} stroke="var(--chart-target)" strokeDasharray="6 4" label={lineLabel(`الهدف ${plan.target}`, 'var(--chart-target)')} />
          <ReferenceLine y={plan.entry} stroke="var(--color-mute)" strokeOpacity={0.6} label={lineLabel(`الدخول ${plan.entry}`, 'var(--color-mute)')} />
          <ReferenceLine y={plan.stop} stroke="var(--chart-stop)" strokeDasharray="6 4" label={lineLabel(`الوقف ${plan.stop}`, 'var(--chart-stop)', false)} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
