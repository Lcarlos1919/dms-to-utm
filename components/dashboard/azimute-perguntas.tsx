"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { HelpCircle, Loader2 } from "lucide-react"
import { DashboardCard } from "@/components/dashboard/dashboard-card"
import { Button } from "@/components/ui/button"
import type { AzimuteDados } from "@/lib/azimute/tipos"

type Pergunta = NonNullable<AzimuteDados["perguntas"]>[number]

/** Perguntas que o leitor não resolve sozinho (datum, fuso): a resposta vai para a API e a página recarrega. */
export function AzimutePerguntas({ projectId, perguntas }: { projectId: string; perguntas: Pergunta[] }) {
  const router = useRouter()
  const [respostas, setRespostas] = useState<Record<string, string>>(() => Object.fromEntries(perguntas.filter((p) => p.id !== "parte").map((p) => [p.id, p.opcoes.find((o) => o.sugerida)?.valor ?? ""])))
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const abertas = perguntas.filter((p) => p.id === "datum" || p.id === "fuso")
  if (abertas.length === 0) return null

  async function enviar() {
    setCarregando(true)
    setErro(null)
    try {
      const corpo: Record<string, string> = {}
      for (const p of abertas) if (respostas[p.id]) corpo[p.id] = respostas[p.id]
      const r = await fetch(`/api/projetos/${projectId}/azimute/perguntas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) })
      if (!r.ok) setErro((await r.json().catch(() => null))?.message ?? "Não foi possível salvar a resposta.")
      else router.refresh()
    } catch {
      setErro("Falha de rede. Tente novamente.")
    } finally {
      setCarregando(false)
    }
  }

  return (
    <DashboardCard>
      <div className="space-y-4 p-5 text-sm">
        <div className="flex items-start gap-3">
          <HelpCircle className="mt-0.5 size-5 shrink-0 text-amber-400" aria-hidden="true" />
          <p className="font-medium text-foreground">Confirme antes de seguir: o memorial não traz estas informações.</p>
        </div>
        {abertas.map((p) => (
          <fieldset key={p.id} className="space-y-2">
            <legend className="text-foreground">{p.texto}</legend>
            <div className="flex flex-wrap gap-2">
              {p.opcoes.map((o) => (
                <label key={o.valor} className={`cursor-pointer rounded-lg border px-3 py-1.5 ${respostas[p.id] === o.valor ? "border-lime-400 bg-lime-400/10 text-foreground" : "border-border text-muted-foreground"}`}>
                  <input type="radio" name={p.id} value={o.valor} checked={respostas[p.id] === o.valor} onChange={() => setRespostas((r) => ({ ...r, [p.id]: o.valor }))} className="sr-only" />
                  {o.rotulo}{o.sugerida ? " (sugerido)" : ""}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{p.impacto}</p>
          </fieldset>
        ))}
        {erro && <p role="alert" className="text-red-400">{erro}</p>}
        <Button size="sm" onClick={enviar} disabled={carregando}>
          {carregando && <Loader2 className="mr-1 size-3 animate-spin" aria-hidden="true" />}
          Confirmar
        </Button>
      </div>
    </DashboardCard>
  )
}
