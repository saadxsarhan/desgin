import { useEffect, useRef } from 'react'
import { animate, useInView, useMotionValue } from 'motion/react'

// After Magic UI's NumberTicker, with motion: counts up once when it enters the view.
export function NumberTicker({ value, decimals = 2, className }: { value: number; decimals?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const mv = useMotionValue(0)
  const inView = useInView(ref, { once: true })
  useEffect(() => {
    if (!inView) return
    const controls = animate(mv, value, { duration: 1.4, ease: [0.2, 0.7, 0.2, 1] })
    const unsub = mv.on('change', (v) => {
      if (ref.current) ref.current.textContent = v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    })
    return () => { controls.stop(); unsub() }
  }, [inView, value, decimals, mv])
  return <span ref={ref} className={className}>{(0).toFixed(decimals)}</span>
}
