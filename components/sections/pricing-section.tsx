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
    price: "Por 30 dias",
    period: "",
    features: ["Memoriais ilimitados por 30 dias", "Todos os tipos de memorial", "Suporte pelo chat"],
    cta: "Assinar o Pro",
    href: "/dashboard/planos",
    highlighted: true,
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
    const isCurrentPlan = currentPlan === (plan.highlighted ? "pro" : "free")
    const showCurrent = compact && isCurrentPlan
    return {
      id: plan.highlighted ? "pro" : "free",
      name: plan.name,
      audience: isCurrentPlan ? "Plano atual" : plan.highlighted ? "Para uso diário" : "Para começar",
      description: plan.description,
      price: plan.highlighted && isCurrentPlan ? "Ativo" : plan.price,
      period: plan.period,
      features: plan.features,
      checkout: plan.highlighted,
      cta: plan.highlighted ? (isCurrentPlan ? "Renovar o Pro" : "Assinar o Pro") : showCurrent ? "Plano atual" : compact ? "Ver projetos" : plan.cta,
      href: !plan.highlighted && plan.href && !showCurrent ? (compact ? "/dashboard" : plan.href) : null,
      featured: plan.highlighted,
      badge: plan.highlighted && !isCurrentPlan ? "Recomendado" : undefined,
    }
  })

  return (
    <section id="precos" className={cn(compact ? "w-full" : "scroll-mt-20 px-6 py-24")}>
      <div className={cn("mx-auto", compact ? "max-w-5xl" : "max-w-4xl")}>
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
