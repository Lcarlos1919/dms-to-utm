import type { LucideIcon } from "lucide-react"
import ReflectiveCard from "@/components/react-bits/ReflectiveCard"

/** Indicador do topo do painel: mesmo ReflectiveCard (React Bits) do cartão do plano no menu. */
export function StatTile({ icon: Icon, label, children, hint }: { icon: LucideIcon; label: string; children: React.ReactNode; hint?: string }) {
  return (
    <ReflectiveCard
      name={label}
      badge={
        <span className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-primary ring-1 ring-white/20">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      }
    >
      <p className="font-display text-3xl font-semibold tabular-nums text-white">{children}</p>
      {hint && <p className="text-xs text-white/70">{hint}</p>}
    </ReflectiveCard>
  )
}
