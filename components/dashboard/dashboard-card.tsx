import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export type DashboardCardProps = {
  children: ReactNode
  className?: string
  /** Mantidos por compatibilidade com o card antigo; o visual agora vem da classe .surface. */
  backgroundColor?: string
  borderRadius?: number
  glowIntensity?: number
}

/** Superfície padrão do painel: vidro sutil com borda fina e realce ao passar o mouse. */
export function DashboardCard({ children, className }: DashboardCardProps) {
  return (
    <div className={cn("surface w-full rounded-2xl transition-colors duration-200 hover:border-primary/25", className)}>
      {children}
    </div>
  )
}
