import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

// After Magic UI's ShimmerButton, restyled to the saffron accent.
export function ShimmerButton({ className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        'relative inline-flex h-11 items-center gap-2 overflow-hidden rounded-full px-6 text-sm font-semibold text-ink',
        'bg-[linear-gradient(110deg,var(--color-saffron)_0%,var(--color-saffron-2)_45%,var(--color-saffron)_55%,var(--color-saffron)_100%)] bg-[length:200%_100%] animate-shimmer',
        'ring-1 ring-saffron/40 hover:brightness-105 disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
