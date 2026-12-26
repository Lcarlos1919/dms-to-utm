"use client"

import { Button } from "@/components/ui/button"

/** Erro dentro do painel: mantém menu e navegação, só a área de conteúdo mostra o aviso. */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <h2 className="font-display text-xl font-semibold">Não foi possível carregar esta tela</h2>
      <p className="text-muted-foreground">Seus projetos continuam salvos. Tente de novo em instantes.</p>
      {error.digest ? <p className="text-xs text-muted-foreground">Código: {error.digest}</p> : null}
      <Button onClick={reset}>Tentar de novo</Button>
    </div>
  )
}
