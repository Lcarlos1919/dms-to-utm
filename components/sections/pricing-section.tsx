import { GlowEyebrow, GlowPricing, type GlowPlan, type GlowVariante } from "@/components/sections/glow-pricing"
import { cn } from "@/lib/utils"

import { CATALOGO, PERIODOS_PRO, brl, economia, recursosPro } from "@/lib/vertix-core/catalogo-planos"

const variantes: GlowVariante[] = PERIODOS_PRO.map((p) => {
  const e = economia(p)
  return p.meses === 1
    ? { periodo: p.periodo, label: p.label, price: brl(p.preco), period: p.sufixo, note: "Cancele quando quiser", badge: "Recomendado", features: recursosPro(p) }
    : {
        periodo: p.periodo,
        label: p.label,
        price: brl(p.preco),
        period: p.sufixo,
        note: `${brl(e.porMes)} por mês · você economiza ${brl(e.valor)}`,
        badge: `Economize ${e.percentual}%`,
        features: recursosPro(p),
      }
})

type Nivel = "free" | "pro" | "max"

/** Planos Grátis, Pro e Max em tabela de colunas (mesmo visual da landing). */
export function PricingSection({
  headingLevel = "h2",
  compact = false,
  currentPlan,
  publico = false,
}: {
  headingLevel?: "h1" | "h2"
  compact?: boolean
  currentPlan?: Nivel
  /** Página pública (visitante deslogado): todos os planos levam ao cadastro, sem tentar o checkout (que exige login). */
  publico?: boolean
}) {
  const Heading = headingLevel
  const atual = (id: Nivel) => compact && currentPlan === id
  const glowPlans: GlowPlan[] = [
    {
      id: "free", name: CATALOGO.gratis.nome, audience: CATALOGO.gratis.publico, description: CATALOGO.gratis.descricao,
      price: "R$ 0", period: "", features: [...CATALOGO.gratis.recursos], featuresTitle: "Para testar o fluxo", checkout: false, nivel: "pro", periodo: "mensal",
      cta: publico ? "Começar grátis" : atual("free") ? "Plano atual" : compact ? "Ver projetos" : "Começar grátis",
      href: publico ? "/sign-up" : atual("free") ? null : compact ? "/dashboard" : "/sign-up", featured: false,
    },
    {
      id: "pro", name: CATALOGO.pro.nome, audience: CATALOGO.pro.publico, description: CATALOGO.pro.descricao,
      price: brl(PERIODOS_PRO[0].preco), period: "/mês", features: [...CATALOGO.pro.recursos], featuresTitle: "Tudo do Grátis, e mais:", checkout: publico ? false : !atual("max"), nivel: "pro", periodo: "mensal",
      variantes, cta: publico ? "Assinar o Pro" : currentPlan === "pro" ? "Renovar o Pro" : "Assinar o Pro", href: publico ? "/sign-up" : null, featured: true,
    },
    {
      id: "max", name: CATALOGO.max.nome, audience: CATALOGO.max.publico, description: CATALOGO.max.descricao,
      price: brl(149.99), period: "/mês", features: [...CATALOGO.max.recursos], featuresTitle: "Tudo do Pro, e mais:", checkout: publico ? false : true, nivel: "max", periodo: "mensal",
      cta: publico ? "Assinar o Max" : currentPlan === "max" ? "Renovar o Max" : "Assinar o Max", href: publico ? "/sign-up" : null, featured: false,
    },
  ]

  return (
    <section id="precos" className={cn(compact ? "w-full" : "scroll-mt-20 px-6 py-24")}>
      <div className={cn("mx-auto", "max-w-6xl")}>
        {!compact && (
          <header className="mb-12 grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
            <div>
              <GlowEyebrow>Preços</GlowEyebrow>
              <Heading className="mt-5 text-balance font-display text-4xl leading-[1.05] font-bold md:text-5xl">
                Preços simples e <span className="text-primary">transparentes</span>
              </Heading>
            </div>
            <p className="max-w-md text-lg leading-relaxed text-muted-foreground">Sem taxas escondidas. Comece grátis e assine quando precisar de mais.</p>
          </header>
        )}
        <GlowPricing plans={glowPlans} />
      </div>
    </section>
  )
}
