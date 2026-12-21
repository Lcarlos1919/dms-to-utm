import { ShieldCheck } from "lucide-react"
import type { Selo } from "@/lib/laudo/selo"

const ESTILO = {
  alta: "border-lime-400/40 bg-lime-400/10 text-lime-300",
  media: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  baixa: "border-red-400/40 bg-red-400/10 text-red-300",
} as const

/** Selo de confiança do resultado. `marca` mostra "Gerado com GeoMarkBR" (plano Grátis). */
export function SeloConfianca({ selo, marca = false }: { selo: Selo; marca?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${ESTILO[selo.nivel]}`} aria-label={`Selo de confiança: ${selo.rotulo}`}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Selo GeoMarkBR · {selo.rotulo}
      </p>
      <ul className="mt-2 space-y-0.5 text-xs text-foreground/80">
        {selo.motivos.slice(0, 4).map((m) => <li key={m}>{m}</li>)}
      </ul>
      {marca && <p className="mt-2 text-[11px] text-muted-foreground">Gerado com GeoMarkBR</p>}
    </div>
  )
}
