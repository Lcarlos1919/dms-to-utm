"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"

interface Resultado {
  tentados: number
  prontos: number
  revisao: number
  falhas: number
  restantes: number
}

/** Relê, em lotes, os memoriais que ficaram sem processar ou incompletos. Cada clique processa um lote; o cron faz o mesmo toda manhã. */
export function ReprocessPendingButton({ pendentes }: { pendentes: number }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")

  async function run() {
    setPending(true)
    setMessage("")
    try {
      const response = await fetch("/api/admin/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ acao: "reprocessar_pendentes" }),
      })
      const result = (await response.json().catch(() => null)) as (Resultado & { error?: string }) | null
      if (!response.ok || !result) {
        setMessage(result?.error ?? "Não foi possível reprocessar os pendentes.")
        return
      }
      setMessage(
        result.tentados === 0
          ? "Nada pendente para ler agora."
          : `${result.tentados} lido(s): ${result.prontos} pronto(s), ${result.revisao} para revisão, ${result.falhas} com falha.${result.restantes ? ` Faltam ${result.restantes}: clique de novo.` : ""}`,
      )
      router.refresh()
    } catch {
      setMessage("Não foi possível reprocessar os pendentes.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button type="button" onClick={run} disabled={pending || pendentes === 0} aria-busy={pending}>
        <RefreshCw data-icon="inline-start" className={pending ? "animate-spin" : undefined} aria-hidden="true" />
        {pending ? "Lendo memoriais…" : "Reprocessar pendentes"}
      </Button>
      <span className="text-xs text-muted-foreground" role="status" aria-live="polite">{message}</span>
    </div>
  )
}
