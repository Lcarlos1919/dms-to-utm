import { GlowEyebrow, GlowPricing, type GlowPlan, type GlowVariante } from "@/components/sections/glow-pricing"
import { cn } from "@/lib/utils"

type Plan = {
  id: "free" | "pro" | "max"
  name: string
  description: string
  price: string
  period: string
  features: string[]
  cta: string
  href: string | null
  highlighted: boolean
  audience: string
  variantes?: GlowVariante[]
}

const plans: Plan[] = [
  {
    id: "free",
    name: "Grátis",
    description: "Para conhecer a ferramenta e projetos ocasionais",
    price: "R$ 0",
    period: "",
    features: ["3 memoriais no total, de qualquer tipo", "Exportação XLSX, DXF e KML", "Histórico de projetos"],
    cta: "Começar grátis",
    href: "/sign-up",
    highlighted: false,
    audience: "Para começar",
  },
  {
    id: "pro",
    name: "Pro",
    description: "Para quem processa memoriais todos os dias",
    price: "R$ 69,99",
    period: "/mês",
    features: ["Até 100 memoriais por mês", "Todos os tipos, inclusive escaneados (OCR)", "Suporte pelo chat"],
    cta: "Assinar o Pro",
    href: null,
    highlighted: true,
    audience: "Para uso diário",
    variantes: [
      { periodo: "mensal", label: "Mensal", price: "R$ 69,99", period: "/mês", badge: "Recomendado" },
      { periodo: "trimestral", label: "3 meses", price: "R$ 189,99", period: "/3 meses", note: "R$ 63,33 por mês · economia de R$ 19,98", badge: "Economize 9%" },
      { periodo: "semestral", label: "6 meses", price: "R$ 349,99", period: "/6 meses", note: "R$ 58,33 por mês · economia de R$ 69,95", badge: "Economize 17%" },
      { periodo: "anual", label: "12 meses", price: "R$ 629,99", period: "/12 meses", note: "R$ 52,50 por mês · economia de R$ 209,89", badge: "Economize 25%" },
    ],
  },
  {
    id: "max",
    name: "Max",
    description: "Para escritórios e volume alto de memoriais",
    price: "R$ 149,99",
    period: "/mês",
    features: ["Até 500 memoriais por mês", "Tudo do Pro", "Processamento em lote (vários PDFs, saída em ZIP)", "IA de conferência: relê e valida o fechamento"],
    cta: "Assinar o Max",
    href: null,
    highlighted: false,
    audience: "Volume alto",
  },
]

/** Planos Grátis, Pro e Max em tabela de colunas (mesmo visual da landing). */
export function PricingSection({
  headingLevel = "h2",
  compact = false,
  currentPlan,
  publico = false,
}: {
  headingLevel?: "h1" | "h2"
  compact?: boolean
  currentPlan?: "free" | "pro"
  /** Página pública (visitante deslogado): todos os planos levam ao cadastro, sem tentar o checkout (que exige login). */
  publico?: boolean
}) {
  const Heading = headingLevel

  const glowPlans: GlowPlan[] = plans.map((plan) => {
    const ehPago = plan.id !== "free"
    const isCurrentPlan = currentPlan === (ehPago ? "pro" : "free") && plan.id !== "max"
    const showCurrent = compact && isCurrentPlan && !ehPago
    return {
      id: plan.id,
      name: plan.name,
      audience: plan.audience,
      description: plan.description,
      price: plan.price,
      period: plan.period,
      features: plan.features,
      checkout: publico ? false : ehPago,
      nivel: plan.id === "max" ? "max" : "pro",
      periodo: "mensal",
      variantes: plan.variantes,
      cta: publico ? plan.cta : ehPago ? (currentPlan === "pro" && plan.id === "pro" ? "Renovar o Pro" : plan.cta) : showCurrent ? "Plano atual" : compact ? "Ver projetos" : plan.cta,
      href: publico ? "/sign-up" : !ehPago && plan.href && !showCurrent ? (compact ? "/dashboard" : plan.href) : null,
      featured: plan.highlighted,
    }
  })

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
