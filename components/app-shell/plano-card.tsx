import Link from "next/link"
import { AssinarButton } from "@/components/assinatura/assinar-button"
import { Badge } from "@/components/ui/badge"
import Counter from "@/components/react-bits/Counter"
import ReflectiveCard from "@/components/react-bits/ReflectiveCard"
import { Progress } from "@/components/ui/progress"
import type { UsageStatus } from "@/lib/usage"
import { avisoDeUso, avisoMensal } from "@/lib/geomark-core/plano"

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })

/** Cartão do plano no rodapé do menu lateral (shadcn Card). */
export function PlanoCard({ usage }: { usage: UsageStatus }) {
  if (usage.plano === "pro") {
    const dias = usage.diasRestantes ?? 0
    const perto = !usage.vitalicio && !usage.semDataFim && dias <= 5
    const limiteMes = usage.limiteMes ?? 0
    const avisoMes = avisoMensal(usage)
    const fim = usage.vitalicio ? "Acesso vitalício (concedido)" : usage.semDataFim ? "Sem data de fim" : null
    return (
      <ReflectiveCard name={`Plano ${usage.nomePlano}`} role={fim ?? (dias === 0 ? "Vence hoje" : "Renova em breve")} badge={<Badge>Ativo</Badge>}>
        {!fim && dias > 0 && (
          <p className="flex items-baseline gap-1.5 text-xs text-white/70">
            <Counter value={dias} fontSize={28} label={`${dias} dias restantes`} className="text-white" />
            {dias === 1 ? "dia restante" : "dias restantes"}
            {usage.proAte ? ` · até ${dataCurta(usage.proAte)}` : ""}
          </p>
        )}
        {usage.ilimitado && <p className="text-xs text-white/70">Uso ilimitado de memoriais · {usage.usoMes} neste mês</p>}
        {limiteMes > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-white/70">{usage.usoMes} de {limiteMes} memoriais neste mês</p>
            <Progress value={Math.min(100, (usage.usoMes / limiteMes) * 100)} aria-label="Memoriais usados no mês" />
            {avisoMes && <p role="status" className="text-xs text-amber-300">{avisoMes}</p>}
          </div>
        )}
        {perto && (
          <div className="space-y-2">
            <p role="status" className="text-xs text-amber-300">Seu Pro está perto do fim. Renove para não perder o acesso.</p>
            <AssinarButton label="Renovar o Pro" />
          </div>
        )}
      </ReflectiveCard>
    )
  }

  const limite = usage.totalLimite ?? 0
  const bloqueado = !usage.podeCriar
  const aviso = avisoDeUso(usage)
  return (
    <ReflectiveCard name="Plano Grátis" role="Cota de memoriais">
      <div className="space-y-3">
        <p className="flex items-baseline gap-1.5 text-xs text-white/70">
          <Counter value={usage.totalUsado} fontSize={28} label={`${usage.totalUsado} memoriais usados`} className="text-white" />
          de {limite} memoriais usados
        </p>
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
        <p className="text-[11px] text-white/50">Memorial que não lê não gasta cota.</p>
      </div>
    </ReflectiveCard>
  )
}
