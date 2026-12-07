import Link from "next/link"
import { cn } from "@/lib/utils"

/** Marca do Vertix: um V feito de nós (vértices) ligados por linhas. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8 text-primary", className)} fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 12 32 54 54 12" />
        <path d="M21 12 32 33 43 12M10 12H21M43 12H54" strokeWidth="2" opacity=".55" />
      </g>
      <g fill="currentColor">
        <circle cx="10" cy="12" r="4.5" />
        <circle cx="54" cy="12" r="4.5" />
        <circle cx="32" cy="54" r="4.5" />
        <circle cx="21" cy="12" r="3" opacity=".8" />
        <circle cx="43" cy="12" r="3" opacity=".8" />
        <circle cx="32" cy="33" r="3" opacity=".8" />
      </g>
    </svg>
  )
}

export function Logo({ href = "/dashboard", className, compact = false }: { href?: string; className?: string; compact?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
      <LogoMark className="size-11 -mr-1" />
      {!compact && <span className="font-display text-2xl font-semibold tracking-tight">Vertix</span>}
    </Link>
  )
}
