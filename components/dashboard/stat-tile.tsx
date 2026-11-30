import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/** Cartão de indicador do topo do painel. */
export function StatTile({ icon: Icon, label, children, hint, tone = "default" }: { icon: LucideIcon; label: string; children: React.ReactNode; hint?: string; tone?: "default" | "ok" | "info" }) {
  return (
    <div className="surface rounded-2xl p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-zinc-400">{label}</p>
        <span
          className={cn(
            "flex size-8 items-center justify-center rounded-lg",
            tone === "ok" && "bg-primary/15 text-primary",
            tone === "info" && "bg-sky-500/15 text-sky-300",
            tone === "default" && "bg-white/5 text-zinc-300",
          )}
          aria-hidden="true"
        >
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-3 font-display text-2xl font-semibold tracking-tight text-zinc-50">{children}</p>
      {hint && <p className="mt-1 text-xs text-zinc-500">{hint}</p>}
    </div>
  )
}
