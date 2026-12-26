"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"

/** Erro inesperado em qualquer página: mensagem clara e saída em um clique (sem expor detalhes técnicos). */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="app-backdrop flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center" role="alert">
      <h1 className="font-display text-2xl font-semibold">Algo deu errado</h1>
      <p className="max-w-sm text-muted-foreground">
        Não foi possível carregar esta página. Tente de novo; se continuar, fale com o suporte.
      </p>
      {error.digest ? <p className="text-xs text-muted-foreground">Código: {error.digest}</p> : null}
      <div className="flex gap-3">
        <Button onClick={reset}>Tentar de novo</Button>
        <Button asChild variant="outline"><Link href="/dashboard">Ir para os projetos</Link></Button>
      </div>
    </main>
  )
}
