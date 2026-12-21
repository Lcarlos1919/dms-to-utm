import { AdminPage } from "@/components/admin/admin-page"
import { Forbidden } from "@/components/admin/forbidden"
import { ADMIN_PERMISSIONS, ForbiddenError, requirePermission } from "@/lib/admin-auth"
import { brl, limiteDoPeriodo, PERIODOS_PRO, PRECO_MAX_MES, PRECO_PRO_MES } from "@/lib/geomark-core/catalogo-planos"
import { LIMITE_GRATIS_POR_CATEGORIA, LIMITE_MES_MAX, LIMITE_MES_PRO, TOTAL_GRATIS } from "@/lib/geomark-core/plano"

// Fonte única: catálogo e limites do app (não mais app_settings, que ficava desatualizado).
const PLANOS = [
  {
    chave: "gratis",
    nome: "Grátis",
    preco: "Grátis",
    limite: `${TOTAL_GRATIS} memoriais no total (até ${LIMITE_GRATIS_POR_CATEGORIA.azimute} por categoria)`,
    extra: "Inclui OCR e exportação XLSX, DXF e KML",
  },
  {
    chave: "pro",
    nome: "Pro",
    preco: `${brl(PRECO_PRO_MES)}/mês`,
    limite: `${LIMITE_MES_PRO} memoriais por mês no mensal; ${PERIODOS_PRO.slice(1).map((p) => `${limiteDoPeriodo(p)} no ${p.label}`).join(", ")}`,
    extra: `Períodos: ${PERIODOS_PRO.slice(1).map((p) => `${p.label} ${brl(p.preco)}`).join(", ")}`,
  },
  {
    chave: "max",
    nome: "Max",
    preco: `${brl(PRECO_MAX_MES)}/mês`,
    limite: `${LIMITE_MES_MAX} memoriais por mês`,
    extra: "Laudo PDF, Shapefile/GeoJSON/CSV, memorial DOCX, cliente e matrícula",
  },
] as const

export default async function PlansPage() {
  try {
    await requirePermission(ADMIN_PERMISSIONS.plansRead)
  } catch (error) {
    if (error instanceof ForbiddenError) return <Forbidden />
    throw error
  }

  return (
    <AdminPage title="Planos" description="Planos e limites reais do app (catálogo e regras de uso). Para mudar valores, altere o código e a oferta na Cakto.">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {PLANOS.map((plano) => (
          <article key={plano.chave} className="flex flex-col gap-5 rounded-2xl border border-border bg-card/60 p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{plano.chave}</p>
              <h2 className="mt-1 font-display text-xl font-semibold text-foreground">{plano.nome}</h2>
            </div>
            <dl className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">Preço</dt>
                <dd className="mt-1 font-medium text-foreground">{plano.preco}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Limite de processamento</dt>
                <dd className="mt-1 font-medium text-foreground">{plano.limite}</dd>
              </div>
            </dl>
            <p className="text-sm text-muted-foreground">{plano.extra}</p>
          </article>
        ))}
      </div>
    </AdminPage>
  )
}
