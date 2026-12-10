// After Magic UI's BorderBeam: a light that travels along the border of its parent (parent needs position: relative; overflow: hidden).
export function BorderBeam({ size = 180, color = 'var(--color-saffron)', duration = 7 }: { size?: number; color?: string; duration?: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 rounded-[inherit] [border:1px_solid_transparent] [mask-clip:padding-box,border-box] [mask-composite:intersect] [mask-image:linear-gradient(transparent,transparent),linear-gradient(#000,#000)]">
      <div
        className="absolute aspect-square animate-beam"
        style={{
          width: size,
          offsetPath: 'rect(0 auto auto 0 round 24px)',
          background: `linear-gradient(to left, ${color}, transparent 60%)`,
          animationDuration: `${duration}s`,
        }}
      />
    </div>
  )
}
