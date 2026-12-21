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
  vitalicio = false,
}: {
  headingLevel?: "h1" | "h2"
  compact?: boolean
  currentPlan?: Nivel
  /** Plano concedido no admin sem data de fim: nunca mostra "Renovar" nem pede assinatura. */
  vitalicio?: boolean
}) {
  const Heading = headingLevel
  const atual = (id: Nivel) => compact && currentPlan === id
  const ordem: Nivel[] = ["free", "pro", "max"]
  /** Plano abaixo do atual: já está incluso, não pede assinatura. */
  const abaixo = (id: Nivel) => compact && !!currentPlan && ordem.indexOf(id) < ordem.indexOf(currentPlan)
  const ctaPlano = (id: "pro" | "max", nome: string) =>
    atual(id) ? (vitalicio ? "Seu plano · vitalício" : `Renovar o ${nome}`) : abaixo(id) ? "Incluído no seu plano" : `Assinar o ${nome}`
  const travado = (id: "pro" | "max") => abaixo(id) || (atual(id) && vitalicio)
  const seu = (id: Nivel) => (atual(id) ? "Seu plano" : undefined)
  const glowPlans: GlowPlan[] = [
    {
      id: "free", name: CATALOGO.gratis.nome, audience: CATALOGO.gratis.publico, description: CATALOGO.gratis.descricao,
      headline: "Teste com um memorial real", price: "R$ 0", period: "", features: [...CATALOGO.gratis.recursos], checkout: false, nivel: "pro", periodo: "mensal",
      badge: seu("free"),
      cta: atual("free") ? "Seu plano" : abaixo("free") ? "Incluído no seu plano" : compact ? "Ver projetos" : "Começar grátis",
      href: atual("free") || abaixo("free") ? null : compact ? "/dashboard" : "/sign-up", featured: atual("free"),
    },
    {
      id: "pro", name: CATALOGO.pro.nome, audience: CATALOGO.pro.publico, description: CATALOGO.pro.descricao,
      headline: "Seu dia a dia sem retrabalho", featuresTitle: "Tudo do Grátis, mais:", badge: compact && currentPlan ? seu("pro") : "Recomendado",
      price: brl(PERIODOS_PRO[0].preco), period: "/mês", features: [...CATALOGO.pro.recursos], checkout: !travado("pro") && currentPlan !== "max", nivel: "pro", periodo: "mensal",
      variantes: currentPlan === "max" ? undefined : variantes, cta: ctaPlano("pro", "Pro"), href: null,
      featured: compact && currentPlan ? currentPlan === "pro" : true,
    },
    {
      id: "max", name: CATALOGO.max.nome, audience: CATALOGO.max.publico, description: CATALOGO.max.descricao,
      headline: "Para quem entrega laudo", featuresTitle: "Tudo do Pro, mais:",
      price: brl(149.99), period: "/mês", features: [...CATALOGO.max.recursos], badge: seu("max"), checkout: !travado("max"), nivel: "max", periodo: "mensal",
      cta: ctaPlano("max", "Max"), href: null, featured: atual("max"),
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
