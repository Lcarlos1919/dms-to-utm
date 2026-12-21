import { Check, Minus } from "lucide-react"
import { LIMITE_MES_MAX, TOTAL_GRATIS, limiteProDoPeriodo } from "@/lib/geomark-core/plano"
import { PERIODOS_PRO } from "@/lib/geomark-core/catalogo-planos"

type Celula = string | boolean
const proLimites = PERIODOS_PRO.map((p) => limiteProDoPeriodo(p.meses))

/** Comparativo escaneável, na mesma fonte dos planos: só lista o que o app entrega hoje. */
const LINHAS: { rotulo: string; gratis: Celula; pro: Celula; max: Celula }[] = [
  { rotulo: "Memoriais", gratis: `${TOTAL_GRATIS} no total`, pro: `${proLimites[0]} a ${proLimites[proLimites.length - 1]} por mês*`, max: `${LIMITE_MES_MAX} por mês` },
  { rotulo: "Leitura de escaneados (OCR)", gratis: true, pro: true, max: true },
  { rotulo: "Exportar XLSX, DXF e KML", gratis: true, pro: true, max: true },
  { rotulo: "Reprocessar sem gastar limite", gratis: false, pro: true, max: true },
  { rotulo: "Laudo de conferência em PDF", gratis: false, pro: false, max: true },
  { rotulo: "Shapefile, GeoJSON e CSV", gratis: false, pro: false, max: true },
  { rotulo: "Cliente e matrícula por projeto", gratis: false, pro: false, max: true },
  { rotulo: "Memorial novo em DOCX", gratis: false, pro: false, max: true },
]

function Valor({ v }: { v: Celula }) {
  if (typeof v === "string") return <span className="text-sm text-foreground">{v}</span>
  return v
    ? <><Check className="mx-auto size-4 text-primary" aria-hidden="true" /><span className="sr-only">Incluído</span></>
    : <><Minus className="mx-auto size-4 text-muted-foreground/60" aria-hidden="true" /><span className="sr-only">Não incluído</span></>
}

export function ComparativoPlanos() {
  return (
    <div className="mx-auto mt-10 w-full max-w-6xl">
      <h2 className="mb-4 font-heading text-lg font-semibold tracking-tight">Compare em detalhe</h2>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[34rem] text-left">
          <thead>
            <tr className="border-b border-border text-sm">
              <th scope="col" className="p-4 font-medium text-muted-foreground"><span className="sr-only">Recurso</span></th>
              <th scope="col" className="p-4 text-center font-medium">Grátis</th>
              <th scope="col" className="bg-muted/40 p-4 text-center font-semibold text-primary">Pro</th>
              <th scope="col" className="p-4 text-center font-medium">Max</th>
            </tr>
          </thead>
          <tbody>
            {LINHAS.map((l) => (
              <tr key={l.rotulo} className="border-b border-border last:border-0">
                <th scope="row" className="p-4 text-sm font-normal text-foreground/85">{l.rotulo}</th>
                <td className="p-4 text-center"><Valor v={l.gratis} /></td>
                <td className="bg-muted/40 p-4 text-center"><Valor v={l.pro} /></td>
                <td className="p-4 text-center"><Valor v={l.max} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">* O limite mensal do Pro cresce com o período: {PERIODOS_PRO.map((p, i) => `${p.label.toLowerCase()} ${proLimites[i]}`).join(", ")}. O limite renova no dia 1º.</p>
    </div>
  )
}
