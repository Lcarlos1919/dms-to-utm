import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, CardAction } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { AssinarButton } from "@/components/assinatura/assinar-button"
import type { UsageStatus } from "@/lib/usage"

/** Uso do plano na tela de projetos e de planos (shadcn Card + Progress + Badge). */
export function UsageCard({ usage }: { usage: UsageStatus }) {
  const isPro = usage.plano === "pro"
  const usado = usage.totalUsado
  const limite = usage.totalLimite ?? 0

  return (
    <Card className="w-full max-w-xl">
      <CardHeader>
        <CardTitle id="usage-title">{isPro ? "Plano Pro" : "Plano Grátis"}</CardTitle>
        <CardDescription>{isPro ? "Memoriais ilimitados enquanto o plano estiver ativo." : "Memoriais de qualquer tipo, até o limite do plano."}</CardDescription>
        <CardAction>
          <Badge variant={isPro ? "default" : "secondary"}>{isPro ? "Ativo" : "Grátis"}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {!usage.canCreateMemorials ? (
          <p role="status" className="text-sm text-muted-foreground">
            A criação de memoriais está bloqueada para esta conta. Fale com o suporte para solicitar a liberação.
          </p>
        ) : isPro ? (
          <>
            <p className="text-sm">
              <span className="font-display text-3xl font-semibold tabular-nums">{usage.diasRestantes ?? 0}</span>{" "}
              <span className="text-muted-foreground">dias restantes</span>
            </p>
            <Progress value={((usage.diasRestantes ?? 0) / 30) * 100} aria-label="Dias restantes do Pro" />
          </>
        ) : (
          <>
            <p className="text-sm">
              <span className="font-display text-3xl font-semibold tabular-nums">{usado}</span>{" "}
              <span className="text-muted-foreground">de {limite} memoriais usados</span>
            </p>
            <Progress value={limite ? Math.min(100, (usado / limite) * 100) : 0} aria-label="Memoriais usados no plano Grátis" />
          </>
        )}
      </CardContent>
      {!isPro && (
        <CardFooter className="flex-wrap gap-3 border-t">
          <AssinarButton />
          <Button asChild variant="link" className="px-0">
            <Link href="/dashboard/planos">Comparar planos</Link>
          </Button>
        </CardFooter>
      )}
    </Card>
  )
}
