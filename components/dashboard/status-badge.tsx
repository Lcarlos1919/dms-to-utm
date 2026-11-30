import { AlertCircle, CheckCircle2, Clock, FileEdit, Loader2, type LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { ProjectStatus } from "@/lib/format"

const estilos: Record<ProjectStatus, { icon: LucideIcon; classe: string; spin?: boolean }> = {
  ready: { icon: CheckCircle2, classe: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" },
  processing: { icon: Loader2, classe: "border-sky-500/30 bg-sky-500/10 text-sky-300", spin: true },
  error: { icon: AlertCircle, classe: "border-red-500/30 bg-red-500/10 text-red-300" },
  draft: { icon: FileEdit, classe: "border-zinc-700 bg-zinc-800/60 text-zinc-300" },
}

/** Selo de status com ícone e cor: o estado não depende só da cor (acessível a daltônicos). */
export function StatusBadge({ status, label, pendente }: { status: ProjectStatus; label: string; pendente?: boolean }) {
  const estilo = pendente
    ? { icon: Clock, classe: "border-amber-500/30 bg-amber-500/10 text-amber-300", spin: false }
    : (estilos[status] ?? estilos.draft)
  const Icon = estilo.icon
  return (
    <Badge variant="outline" className={cn("gap-1.5 rounded-full px-2.5", estilo.classe)}>
      <Icon className={cn("size-3.5", estilo.spin && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
      {label}
    </Badge>
  )
}
