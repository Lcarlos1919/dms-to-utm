import type { LucideIcon } from "lucide-react"
import SpotlightCard from "@/components/react-bits/SpotlightCard"

/** Indicador do topo do painel (React Bits SpotlightCard: o brilho segue o mouse). */
export function StatTile({ icon: Icon, label, children, hint }: { icon: LucideIcon; label: string; children: React.ReactNode; hint?: string }) {
  return (
    <SpotlightCard className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{label}</p>
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 font-display text-3xl font-semibold tabular-nums">{children}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </SpotlightCard>
  )
}
