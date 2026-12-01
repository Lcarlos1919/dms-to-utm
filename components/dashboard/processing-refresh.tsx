"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"

/** Mostra que o memorial está sendo lido e recarrega a página até terminar. */
export function ProcessingRefresh({ intervalMs = 4000 }: { intervalMs?: number }) {
  const router = useRouter()
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh()
    }, intervalMs)
    return () => window.clearInterval(id)
  }, [router, intervalMs])

  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4">
      <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-sky-400 motion-reduce:animate-none" aria-hidden="true" />
      <div className="text-sm">
        <p className="font-medium text-foreground">Lendo o memorial...</p>
        <p className="mt-1 text-muted-foreground">Isso costuma levar menos de um minuto. A página atualiza sozinha quando terminar; você pode sair e voltar depois.</p>
      </div>
    </div>
  )
}
