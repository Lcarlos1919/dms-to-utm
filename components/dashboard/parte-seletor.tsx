"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Layers, Loader2 } from "lucide-react"
import { DashboardCard } from "@/components/dashboard/dashboard-card"
import { Button } from "@/components/ui/button"

/** Memorial com várias partes (PARTE 01, 02...): mostra qual está desenhada e deixa trocar. */
export function ParteSeletor({ projectId, total, escolhida }: { projectId: string; total: number; escolhida: number }) {
  const router = useRouter()
  const [carregando, setCarregando] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function trocar(parte: number) {
    setCarregando(parte)
    setErro(null)
    try {
      const r = await fetch(`/api/projetos/${projectId}/processar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ parte }) })
      if (!r.ok) {
        const j = await r.json().catch(() => null)
        setErro(j?.message ?? j?.error?.message ?? "Não foi possível processar essa parte.")
      } else router.refresh()
    } catch {
      setErro("Falha de rede. Tente novamente.")
    } finally {
      setCarregando(null)
    }
  }

  return (
    <DashboardCard>
      <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 text-sm">
          <Layers className="mt-0.5 size-5 shrink-0 text-lime-400" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">Memorial com {total} partes</p>
            <p className="text-muted-foreground">Está desenhada a parte {escolhida}. Cada parte é um polígono separado; escolha qual processar.</p>
            {erro && <p role="alert" className="mt-1 text-red-400">{erro}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
            <Button key={n} size="sm" variant={n === escolhida ? "default" : "outline"} disabled={carregando !== null || n === escolhida} onClick={() => trocar(n)}>
              {carregando === n && <Loader2 className="mr-1 size-3 animate-spin" aria-hidden="true" />}
              Parte {n}
            </Button>
          ))}
        </div>
      </div>
    </DashboardCard>
  )
}
