import { Check } from "lucide-react"
import Link from "next/link"
import SpotlightCard from "@/components/react-bits/SpotlightCard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CardDescription, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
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

/** Planos Grátis e Pro: SpotlightCard (React Bits) com Badge, Button e Separator do shadcn/ui. */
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

  return (
    <section id="precos" className={cn(compact ? "w-full" : "scroll-mt-20 px-6 py-24")}>
      <div className={cn("mx-auto", compact ? "max-w-5xl" : "max-w-3xl")}>
        {!compact && (
          <header className="mb-12 text-center">
            <Heading className="mb-4 font-display text-4xl font-bold md:text-5xl">Preços simples e transparentes</Heading>
            <p className="mx-auto max-w-xl text-balance text-lg text-muted-foreground">Sem taxas escondidas. Comece grátis e assine quando precisar de mais.</p>
          </header>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          {plans.map((plan) => {
            const isCurrentPlan = currentPlan === (plan.highlighted ? "pro" : "free")
            const price = plan.highlighted && isCurrentPlan ? "Ativo" : plan.price

            return (
              <SpotlightCard
                key={plan.name}
                className="flex h-full flex-col"
                spotlightColor={plan.highlighted ? "#4ade80" : "#ffffff"}
                intensity={plan.highlighted ? 0.18 : 0.12}
              >
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="font-heading text-xl">{plan.name}</CardTitle>
                  {isCurrentPlan ? <Badge variant="secondary">Plano atual</Badge> : plan.highlighted ? <Badge>Recomendado</Badge> : null}
                </div>
                <CardDescription className="mt-2">{plan.description}</CardDescription>

                <p className="mt-6">
                  <span className="font-display text-4xl font-bold tracking-tight">{price}</span>
                  {plan.period && <span className="ml-1 text-sm text-muted-foreground">{plan.period}</span>}
                </p>

                <Separator className="my-6" />

                <ul className="mb-8 flex flex-1 flex-col gap-3">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-3 text-sm">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                {plan.href && !(compact && isCurrentPlan) ? (
                  <Button asChild size="lg" variant={plan.highlighted ? "default" : "secondary"} className="w-full">
                    <Link href={compact ? "/dashboard" : plan.href}>{compact ? "Ver projetos" : plan.cta}</Link>
                  </Button>
                ) : (
                  <Button size="lg" variant="secondary" className="w-full" disabled>
                    {compact && isCurrentPlan ? "Plano atual" : plan.cta}
                  </Button>
                )}
              </SpotlightCard>
            )
          })}
        </div>
      </div>
    </section>
  )
}
