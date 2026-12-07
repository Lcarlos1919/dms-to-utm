import Link from "next/link"
import { AssinarButton } from "@/components/assinatura/assinar-button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardAction } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import type { UsageStatus } from "@/lib/usage"
import { avisoDeUso, avisoMensal } from "@/lib/vertix-core/plano"

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })

/** Cartão do plano no rodapé do menu lateral (shadcn Card). */
export function PlanoCard({ usage }: { usage: UsageStatus }) {
  if (usage.plano === "pro") {
    const dias = usage.diasRestantes ?? 0
    const perto = !usage.vitalicio && !usage.semDataFim && dias <= 5
    const limiteMes = usage.limiteMes ?? 0
    const avisoMes = avisoMensal(usage)
    return (
      <Card className="gap-3 py-4">
        <CardHeader className="px-4">
          <CardTitle className="text-sm">Plano {usage.nomePlano}</CardTitle>
          <CardDescription className="text-xs">
            {usage.vitalicio
              ? "Acesso vitalício (concedido)"
              : usage.semDataFim
                ? "Sem data de fim"
                : dias === 0
                ? "Vence hoje"
                : `${dias} ${dias === 1 ? "dia restante" : "dias restantes"}`}
            {!usage.vitalicio && !usage.semDataFim && usage.proAte ? ` · até ${dataCurta(usage.proAte)}` : ""}
          </CardDescription>
          <CardAction><Badge>Ativo</Badge></CardAction>
        </CardHeader>
        {limiteMes > 0 && (
          <CardContent className="space-y-2 px-4">
            <p className="text-xs text-muted-foreground">{usage.usoMes} de {limiteMes} memoriais neste mês</p>
            <Progress value={Math.min(100, (usage.usoMes / limiteMes) * 100)} aria-label="Memoriais usados no mês" />
            {avisoMes && <p role="status" className="text-xs text-amber-300">{avisoMes}</p>}
          </CardContent>
        )}
        {perto && (
          <CardContent className="space-y-2 px-4">
            <p role="status" className="text-xs text-amber-300">Seu Pro está perto do fim. Renove para não perder o acesso.</p>
            <AssinarButton label="Renovar o Pro" />
          </CardContent>
        )}
      </Card>
    )
  }

  const limite = usage.totalLimite ?? 0
  const bloqueado = !usage.podeCriar
  const aviso = avisoDeUso(usage)
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Plano Grátis</CardTitle>
        <CardDescription className="text-xs">{usage.totalUsado} de {limite} memoriais usados</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        <Progress value={limite ? Math.min(100, (usage.totalUsado / limite) * 100) : 0} aria-label="Memoriais usados" />
        {bloqueado ? (
          <>
            <p role="status" className="text-xs text-amber-300">Limite do Grátis atingido.</p>
            <AssinarButton />
          </>
        ) : (
          <>
            {aviso.nivel === "ultimo" && aviso.mensagem && <p role="status" className="text-xs text-amber-300">{aviso.mensagem}</p>}
            <Link href="/dashboard/planos" className="text-xs underline underline-offset-4">Ver o plano Pro</Link>
          </>
        )}
        <p className="text-[11px] text-muted-foreground">Memorial que não lê não gasta cota.</p>
      </CardContent>
    </Card>
  )
}
