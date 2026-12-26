import Link from "next/link"
import { AssinarButton } from "@/components/assinatura/assinar-button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

const linhas: { recurso: string; gratis: string; pro: string }[] = [
  { recurso: "Memoriais", gratis: "3 no total", pro: "100 a 160 por mês, conforme o período (Max: 500)" },
  { recurso: "Exportar XLSX, DXF e KML", gratis: "Sim, sem marca d'água", pro: "Sim, ilimitado" },
  { recurso: "Memorial escaneado (OCR) e azimute", gratis: "Dentro dos 3", pro: "Sim" },
  { recurso: "Suporte", gratis: "Chat", pro: "Chat" },
]

/** Tela de limite: mostra o que já foi feito, compara Grátis x Pro e leva ao checkout direto. */
export function LimiteAtingido({ usado, total }: { usado: number; total: number }) {
  return (
    <Card role="status" className="gap-4 border-primary/40">
      <CardHeader>
        <CardTitle>Você usou {usado} de {total} memoriais grátis</CardTitle>
        <CardDescription>
          Seus projetos e arquivos continuam acessíveis em <Link href="/dashboard" className="underline underline-offset-4">Projetos</Link>. Para processar novos memoriais, assine o Pro.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr><th className="py-1 pr-4 font-medium">Recurso</th><th className="py-1 pr-4 font-medium">Grátis</th><th className="py-1 font-medium">Pro</th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.recurso} className="border-t border-border">
                  <td className="py-2 pr-4">{l.recurso}</td><td className="py-2 pr-4 text-muted-foreground">{l.gratis}</td><td className="py-2 font-medium">{l.pro}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">Garantia de leitura: se o GeoMark não conseguir ler o memorial, ele não conta na cota. Reembolso em 7 dias.</p>
        <AssinarButton label="Assinar o Pro por R$ 69,99/mês" />
      </CardContent>
    </Card>
  )
}
