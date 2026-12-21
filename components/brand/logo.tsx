import Link from "next/link"
import { cn } from "@/lib/utils"

/**
 * Símbolo GeoMark: um lote (polígono de vértices) com um marco em destaque.
 * Usa currentColor no contorno e --brand-amber no marco; o anel segue a cor do fundo.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8 shrink-0 text-primary", className)} fill="none" aria-hidden="true">
      <path d="M9 25 29 9l25 9-2 25-25 13Z" stroke="currentColor" strokeWidth="5.5" strokeLinejoin="round" />
      <circle cx="52" cy="43" r="8.5" fill="var(--brand-amber)" stroke="var(--background)" strokeWidth="3" />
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
