import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const ar = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 2 })
export const usd = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const pct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`
