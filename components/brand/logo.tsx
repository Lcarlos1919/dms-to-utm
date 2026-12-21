import Link from "next/link"
import { cn } from "@/lib/utils"

/**
 * Símbolo GeoMark: um lote (polígono de vértices) com um marco em destaque.
 * G em currentColor, M no tom do texto e o marco em --brand-amber.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8 shrink-0 text-primary", className)} fill="none" aria-hidden="true">
      <path d="M49.5 16A23 23 0 1 0 55 32H43" stroke="currentColor" strokeWidth="5.5" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M19 43V24l8.5 10L36 24v19" stroke="var(--foreground)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx="36" cy="24" r="3.6" fill="var(--brand-amber)" />
    </svg>
  )
}

/** "Geo" leve + "Mark" forte. */
function Name({ className }: { className?: string }) {
  return (
    <span className={cn("font-display text-xl leading-none tracking-[-0.03em]", className)} aria-hidden="true">
      <span className="font-medium">Geo</span>
      <span className="font-bold">Mark</span>
    </span>
  )
}

/** Logo responsivo: símbolo + nome; com `compact` (ou abaixo de 360px, se `responsive`) só o símbolo. */
export function Logo({
  href = "/dashboard",
  className,
  compact = false,
  responsive = false,
}: {
  href?: string
  className?: string
  compact?: boolean
  responsive?: boolean
}) {
  return (
    <Link
      href={href}
      aria-label="GeoMark"
      className={cn("inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      <LogoMark className="size-8" />
      {!compact && <Name className={responsive ? "max-[359px]:hidden" : undefined} />}
    </Link>
  )
}
