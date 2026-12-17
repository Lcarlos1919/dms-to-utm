import { GlowEyebrow, GlowPricing, type GlowPlan, type GlowVariante } from "@/components/sections/glow-pricing"
import { ComparativoPlanos } from "@/components/sections/comparativo-planos"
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
}: {
  headingLevel?: "h1" | "h2"
  compact?: boolean
  currentPlan?: Nivel
}) {
  const Heading = headingLevel
  const atual = (id: Nivel) => compact && currentPlan === id
  const glowPlans: GlowPlan[] = [
    {
      id: "free", name: CATALOGO.gratis.nome, audience: CATALOGO.gratis.publico, description: CATALOGO.gratis.descricao,
      headline: "Teste com um memorial real", price: "R$ 0", period: "", features: [...CATALOGO.gratis.recursos], checkout: false, nivel: "pro", periodo: "mensal",
      cta: atual("free") ? "Plano atual" : compact ? "Ver projetos" : "Começar grátis",
      href: atual("free") ? null : compact ? "/dashboard" : "/sign-up", featured: false,
    },
    {
      id: "pro", name: CATALOGO.pro.nome, audience: CATALOGO.pro.publico, description: CATALOGO.pro.descricao,
      headline: "Seu dia a dia sem retrabalho", featuresTitle: "Tudo do Grátis, mais:", badge: "Recomendado",
      price: brl(PERIODOS_PRO[0].preco), period: "/mês", features: [...CATALOGO.pro.recursos], checkout: !atual("max"), nivel: "pro", periodo: "mensal",
      variantes, cta: currentPlan === "pro" ? "Renovar o Pro" : "Assinar o Pro", href: null, featured: true,
    },
    {
      id: "max", name: CATALOGO.max.nome, audience: CATALOGO.max.publico, description: CATALOGO.max.descricao,
      headline: "Para quem entrega laudo", featuresTitle: "Tudo do Pro, mais:",
      price: brl(149.99), period: "/mês", features: [...CATALOGO.max.recursos], checkout: true, nivel: "max", periodo: "mensal",
      cta: currentPlan === "max" ? "Renovar o Max" : "Assinar o Max", href: null, featured: false,
    },
    {
      id: "escritorio", name: CATALOGO.escritorio.nome, audience: CATALOGO.escritorio.publico, description: CATALOGO.escritorio.descricao,
      headline: "Um escritório, várias pessoas", featuresTitle: "Tudo do Max, mais:",
      price: "Por assento", period: "", features: [], emBreve: [...CATALOGO.escritorio.emBreve], checkout: false,
      cta: "Em breve", href: null, featured: false,
    },
  ]

  return (
    <section id="precos" className={cn(compact ? "w-full" : "scroll-mt-20 px-6 py-24")}>
      <div className={cn("mx-auto", "max-w-7xl")}>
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
        <ComparativoPlanos />
      </div>
    </section>
  )
}
