import Link from "next/link"
import { cn } from "@/lib/utils"

/** Marca do Vertix: um lote (polígono) com os vértices marcados. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <path d="M9 21.5 12.5 9l11 3.5L22 23 9 21.5Z" className="stroke-primary-foreground" strokeWidth="1.8" strokeLinejoin="round" />
      <g className="fill-primary-foreground">
        <circle cx="9" cy="21.5" r="1.9" />
        <circle cx="12.5" cy="9" r="1.9" />
        <circle cx="23.5" cy="12.5" r="1.9" />
        <circle cx="22" cy="23" r="1.9" />
      </g>
    </svg>
  )
}

export function Logo({ href = "/dashboard", className, compact = false }: { href?: string; className?: string; compact?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
      <LogoMark />
      {!compact && <span className="font-display text-xl font-semibold tracking-tight">Vertix</span>}
    </Link>
  )
}
