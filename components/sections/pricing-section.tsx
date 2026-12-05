import { GlowEyebrow, GlowPricing, type GlowPlan } from "@/components/sections/glow-pricing"
import { cn } from "@/lib/utils"

type Plan = {
  name: string
  description: string
  price: string
  period: string
  features: string[]
  cta: string
  href: string | null
  highlighted: boolean
  periodo?: "mensal" | "trimestral" | "semestral" | "anual"
  badge?: string
  audience?: string
}

const plans: Plan[] = [
  {
    name: "Grátis",
    description: "Para conhecer a ferramenta e projetos ocasionais",
    price: "R$ 0",
    period: "/mês",
    features: ["3 memoriais no total, de qualquer tipo", "Exportação XLSX e DXF", "Histórico de projetos"],
    cta: "Começar grátis",
    href: "/sign-up",
    highlighted: false,
  },
  {
    name: "Pro",
    description: "Para quem processa memoriais todos os dias",
    price: "R$ 69,99",
    period: "/mês",
    features: ["Memoriais ilimitados", "Todos os tipos de memorial", "Suporte pelo chat"],
    cta: "Assinar o Pro",
    href: "/dashboard/planos",
    highlighted: true,
  },
  {
    name: "Pro Trimestral",
    description: "3 meses de Pro, para testar com calma",
    price: "R$ 189,90",
    period: "/3 meses",
    features: ["Tudo do Pro mensal", "Equivale a R$ 63,30 por mês", "Economia de R$ 20,07 no trimestre"],
    cta: "Assinar o trimestral",
    href: "/dashboard/planos",
    highlighted: false,
    periodo: "trimestral",
    badge: "Economize 9%",
  },
  {
    name: "Pro Semestral",
    description: "6 meses de Pro com desconto, para uso contínuo",
    price: "R$ 349,90",
    period: "/6 meses",
    features: ["Tudo do Pro mensal", "Equivale a R$ 58,32 por mês", "Economia de R$ 70,04 no semestre"],
    cta: "Assinar o semestral",
    href: "/dashboard/planos",
    highlighted: false,
    periodo: "semestral",
    badge: "Economize 17%",
  },
  {
    name: "Pro Anual",
    description: "12 meses de Pro pelo menor preço por mês",
    price: "R$ 599,90",
    period: "/12 meses",
    features: ["Tudo do Pro mensal", "Equivale a R$ 50,00 por mês", "Economia de R$ 239,98 no ano"],
    cta: "Assinar o anual",
    href: "/dashboard/planos",
    highlighted: false,
    periodo: "anual",
    badge: "Economize 29%",
    audience: "Melhor custo-benefício",
  },
]

/** Planos Grátis e Pro no estilo Glow Pricing (componente Framer recriado em React). */
export function PricingSection({
  headingLevel = "h2",
  compact = false,
  currentPlan,
}: {
  headingLevel?: "h1" | "h2"
  compact?: boolean
  currentPlan?: "free" | "pro"
}) {
  const Heading = headingLevel

  const glowPlans: GlowPlan[] = plans.map((plan) => {
    const tipo = plan.periodo || plan.highlighted ? "pro" : "free"
    const isCurrentPlan = currentPlan === tipo
    const showCurrent = compact && isCurrentPlan
    const ehPro = tipo === "pro"
    return {
      id: plan.periodo ? `pro-${plan.periodo}` : tipo,
      name: plan.name,
      audience: plan.audience ? plan.audience : plan.periodo ? "Plano prolongado" : isCurrentPlan && ehPro ? "Plano atual" : plan.highlighted ? "Para uso diário" : "Para começar",
      description: plan.description,
      price: plan.highlighted && isCurrentPlan ? "Ativo" : plan.price,
      period: plan.period,
      features: plan.features,
      checkout: ehPro,
      periodo: plan.periodo ?? "mensal",
      cta: ehPro ? (isCurrentPlan ? "Renovar" + (plan.periodo ? ` (${plan.periodo})` : " o Pro") : plan.cta) : showCurrent ? "Plano atual" : compact ? "Ver projetos" : plan.cta,
      href: !ehPro && plan.href && !showCurrent ? (compact ? "/dashboard" : plan.href) : null,
      featured: plan.highlighted,
      badge: plan.badge ?? (plan.highlighted && !isCurrentPlan ? "Recomendado" : undefined),
    }
  })

  return (
    <section id="precos" className={cn(compact ? "w-full" : "scroll-mt-20 px-6 py-24")}>
      <div className={cn("mx-auto", "max-w-6xl")}>
        {!compact && (
          <header className="mb-12 flex flex-col items-center text-center">
            <GlowEyebrow>Preços</GlowEyebrow>
            <Heading className="mt-5 mb-4 font-display text-4xl font-bold md:text-5xl">Preços simples e transparentes</Heading>
            <p className="mx-auto max-w-xl text-balance text-lg text-muted-foreground">Sem taxas escondidas. Comece grátis e assine quando precisar de mais.</p>
          </header>
        )}
        <GlowPricing plans={glowPlans} />
      </div>
    </section>
  )
}
