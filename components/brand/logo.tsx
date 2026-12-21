import Link from "next/link"
import { cn } from "@/lib/utils"

/** Marca do GeoMarkBR: marcador de mapa (pin) com um lote de vértices dentro. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="6 2 52 62" className={cn("size-8 text-primary", className)} fill="none" aria-hidden="true">
      <path d="M32 61C32 61 11 40 11 26a21 21 0 0 1 42 0c0 14-21 35-21 35Z" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" />
      <path d="M23 21 40 18 43 32 27 34Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" opacity=".6" />
      <g fill="currentColor">
        <circle cx="23" cy="21" r="3.2" />
        <circle cx="40" cy="18" r="3.2" />
        <circle cx="43" cy="32" r="3.2" />
        <circle cx="27" cy="34" r="3.2" />
      </g>
    </svg>
  )
}

export function Logo({ href = "/dashboard", className, compact = false }: { href?: string; className?: string; compact?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
      <LogoMark className="size-11 -mr-1" />
      {!compact && <span className="font-display text-2xl font-semibold tracking-tight">GeoMark<span className="text-primary">BR</span></span>}
    </Link>
  )
}
