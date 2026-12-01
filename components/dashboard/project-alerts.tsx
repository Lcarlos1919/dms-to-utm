import type { ReactNode } from "react"
import { AlertTriangle, Info } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatLength } from "@/lib/format"

type Aviso = { id: string; tom: "atencao" | "info"; titulo: string; texto: ReactNode }

/** Avisos que o usuário precisa ver antes de exportar: datum assumido e polígono aberto. */
export function ProjectAlerts({
  datumInformado,
  datum,
  fechado,
  erroM,
}: {
  datumInformado: boolean
  datum: string
  fechado: boolean | null
  erroM: number | null | undefined
}) {
  const avisos: Aviso[] = []

  if (!datumInformado) {
    avisos.push({
      id: "datum",
      tom: "atencao",
      titulo: "Datum não informado no memorial",
      texto: `Estamos usando ${datum} como padrão. Memoriais antigos (anteriores a 2005) costumam usar SAD 69 ou Córrego Alegre; confira no documento antes de usar as coordenadas.`,
    })
  }

  if (fechado === false) {
    avisos.push({
      id: "fechamento",
      tom: "atencao",
      titulo: "O polígono não fecha",
      texto: `O último vértice não coincide com o primeiro${typeof erroM === "number" ? ` (erro de ${formatLength(erroM)})` : ""}. Confira os vértices e as distâncias no memorial; pode haver erro de leitura ou de digitação no documento original.`,
    })
  }

  if (avisos.length === 0) return null

  return (
    <div className="space-y-3" role="region" aria-label="Avisos do memorial">
      {avisos.map(({ id, tom, titulo, texto }) => {
        const Icon = tom === "atencao" ? AlertTriangle : Info
        return (
          <div
            key={id}
            className={cn(
              "flex items-start gap-3 rounded-2xl border p-4",
              tom === "atencao" ? "border-amber-500/30 bg-amber-500/10" : "border-sky-500/30 bg-sky-500/10",
            )}
          >
            <Icon className={cn("mt-0.5 size-5 shrink-0", tom === "atencao" ? "text-amber-400" : "text-sky-400")} aria-hidden="true" />
            <div className="text-sm">
              <p className="font-medium text-foreground">{titulo}</p>
              <p className="mt-1 leading-relaxed text-muted-foreground">{texto}</p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
