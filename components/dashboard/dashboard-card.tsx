import type { ReactNode } from "react"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"

/** Cartão do painel: o Card do shadcn/ui, sem o espaçamento interno padrão (cada tela define o seu). */
export function DashboardCard({ children, className }: { children: ReactNode; className?: string; backgroundColor?: string; borderRadius?: number; glowIntensity?: number }) {
  return <Card className={cn("gap-0 py-0", className)}>{children}</Card>
}
