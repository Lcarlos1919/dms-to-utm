"use client"

/**
 * Preços no estilo "Glow Pricing" (componente Framer), recriado em React.
 * Visual: cartão claro com painel interno, cartão destaque escuro com brilho e botão pílula com seta.
 * Animações: entrada escalonada, elevação no hover e toque com escala (iguais ao original).
 */
import { ArrowUpRight, Check, Sparkles } from "lucide-react"
import { motion, useReducedMotion } from "framer-motion"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { cn } from "@/lib/utils"

export type GlowPlan = {
  id: string
  name: string
  audience: string
  description: string
  price: string
  period?: string
  note?: string
  features: string[]
  featuresTitle?: string
  cta: string
  /** Link do botão. Sem link, o botão fica desabilitado. */
  href?: string | null
  /** Abre o checkout da Cakto pelo app (POST /api/assinatura/checkout) em vez de um link. */
  checkout?: boolean
  featured?: boolean
  badge?: string
  finePrint?: string
}

const ease = [0.22, 1, 0.36, 1] as const

export function GlowEyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium text-muted-foreground">
      <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
      {children}
    </span>
  )
}

function CtaInner({ label, featured }: { label: string; featured?: boolean }) {
  return (
    <>
      <span className="text-sm font-semibold">{label}</span>
      <span
        className={cn("grid size-10 place-items-center rounded-full", featured ? "bg-[#0f110e] text-primary" : "bg-primary text-[#0f110e]")}
      >
        <ArrowUpRight aria-hidden="true" className="size-4" strokeWidth={2.25} />
      </span>
    </>
  )
}

function CheckoutButton({ label, className, featured }: { label: string; className: string; featured?: boolean }) {
  const [pending, setPending] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function assinar() {
    setPending(true)
    setErro(null)
    try {
      const resposta = await fetch("/api/assinatura/checkout", { method: "POST" })
      const corpo = (await resposta.json().catch(() => ({}))) as { url?: string; erro?: { mensagem?: string } }
      if (!resposta.ok || !corpo.url) throw new Error(corpo.erro?.mensagem ?? "Não foi possível iniciar o pagamento.")
      window.location.href = corpo.url
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível iniciar o pagamento.")
      setPending(false)
    }
  }

  return (
    <>
      <button type="button" onClick={assinar} disabled={pending} className={cn(className, "cursor-pointer disabled:cursor-wait disabled:opacity-60")}>
        <CtaInner label={pending ? "Abrindo pagamento…" : label} featured={featured} />
      </button>
      {erro && (
        <p role="alert" className="text-center text-xs text-red-400">
          {erro}
        </p>
      )}
    </>
  )
}

function PlanCard({ plan, index }: { plan: GlowPlan; index: number }) {
  const reduce = useReducedMotion()
  const featured = !!plan.featured
  const ctaClass = cn(
    "flex h-[52px] w-full items-center justify-between rounded-full py-1.5 pr-1.5 pl-[22px] no-underline outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
    featured ? "bg-primary text-[#0f110e] hover:bg-[color-mix(in_oklch,var(--primary)_78%,white)]" : "bg-[#0f110e] text-[#f4f5f0] hover:bg-[#2c3029]",
    "transition-colors duration-[450ms]",
  )
  const hover = featured
    ? { y: -2, boxShadow: "0px 12px 28px -8px color-mix(in oklch, var(--primary) 55%, transparent)" }
    : { y: -2, boxShadow: "0px 10px 24px -8px rgba(15, 17, 14, 0.45)" }

  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.55, ease, delay: index * 0.12 }}
      whileHover={reduce ? undefined : { y: -4 }}
      className={cn(
        "group flex w-full flex-col overflow-hidden rounded-[28px] border p-1.5 transition-shadow duration-500",
        featured
          ? "border-[#0f110e] bg-[#0f110e] text-[#f4f5f0] shadow-[0_2px_4px_rgba(15,17,14,0.12),0_28px_56px_-16px_rgba(15,17,14,0.4)] hover:shadow-[0_2px_4px_rgba(15,17,14,0.14),0_36px_64px_-16px_rgba(15,17,14,0.55)] ring-1 ring-primary/30"
          : "border-[#e4e5dd] bg-white text-[#0f110e] shadow-[0_1px_2px_rgba(15,17,14,0.04),0_12px_32px_-12px_rgba(15,17,14,0.1)] hover:border-[#cecfc7] hover:shadow-[0_2px_4px_rgba(15,17,14,0.05),0_28px_56px_-20px_rgba(15,17,14,0.22)]",
      )}
    >
      <div className={cn("relative flex flex-col gap-7 overflow-hidden rounded-[22px] p-6", featured ? "bg-[#1d201c]" : "bg-[#f2f2ee]")}>
        {featured && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-[110px] -right-[90px] h-[200px] w-[260px] rounded-full bg-primary opacity-[0.32] blur-[60px] transition-opacity duration-500 group-hover:opacity-50"
          />
        )}

        <div className="relative z-10 flex flex-col gap-3.5">
          <div className="flex h-7 items-center justify-between">
            <span className={cn("text-xs font-medium", featured ? "text-[#a9ab9f]" : "text-[#6b6e63]")}>{plan.audience}</span>
            {plan.badge && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary py-1.5 pr-3 pl-2.5 text-xs font-semibold text-[#0f110e]">
                <Sparkles aria-hidden="true" className="size-3.5" strokeWidth={2} />
                {plan.badge}
              </span>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <h3 className="font-heading text-2xl font-semibold tracking-tight">{plan.name}</h3>
            <p className={cn("text-sm text-pretty", featured ? "text-[#a9ab9f]" : "text-[#6b6e63]")}>{plan.description}</p>
          </div>
        </div>

        <div className="relative z-10 flex flex-col gap-2">
          <p className="flex items-end gap-1">
            <span className="font-display text-5xl leading-none font-semibold tracking-tight">{plan.price}</span>
            {plan.period && <span className={cn("pb-1.5 text-sm", featured ? "text-[#a9ab9f]" : "text-[#6b6e63]")}>{plan.period}</span>}
          </p>
          {plan.note && <p className={cn("text-xs", featured ? "text-[#a9ab9f]" : "text-[#6b6e63]")}>{plan.note}</p>}
        </div>

        <div className="relative z-10 flex flex-col items-center gap-3">
          {plan.checkout ? (
            <CheckoutButton label={plan.cta} className={ctaClass} featured={featured} />
          ) : plan.href ? (
            <motion.div className="w-full" whileHover={reduce ? undefined : hover} whileTap={reduce ? undefined : { scale: 0.98 }} transition={{ duration: 0.45, ease }} style={{ borderRadius: 999 }}>
              <Link href={plan.href} className={ctaClass}>
                <CtaInner label={plan.cta} featured={featured} />
              </Link>
            </motion.div>
          ) : (
            <button type="button" disabled className={cn(ctaClass, "cursor-not-allowed opacity-60")}>
              <CtaInner label={plan.cta} featured={featured} />
            </button>
          )}
          {plan.finePrint && <p className={cn("text-center text-xs", featured ? "text-[#a9ab9f]" : "text-[#6b6e63]")}>{plan.finePrint}</p>}
        </div>
      </div>

      <div className="flex flex-col gap-[18px] px-[22px] pt-6 pb-[22px]">
        <p className={cn("text-xs font-medium", featured ? "text-[#a9ab9f]" : "text-[#6b6e63]")}>{plan.featuresTitle ?? "O que está incluso"}</p>
        <ul className="flex flex-col gap-3.5">
          {plan.features.map((feature, i) => (
            <motion.li
              key={feature}
              initial={reduce ? false : { opacity: 0, x: -8 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, ease, delay: index * 0.12 + 0.25 + i * 0.06 }}
              className="flex items-start gap-3 text-sm"
            >
              <span className={cn("mt-px grid size-5 shrink-0 place-items-center rounded-full", featured ? "bg-primary text-[#0f110e]" : "bg-[#0f110e] text-[#f4f5f0]")}>
                <Check aria-hidden="true" className="size-[11px]" strokeWidth={3} />
              </span>
              <span>{feature}</span>
            </motion.li>
          ))}
        </ul>
      </div>
    </motion.article>
  )
}

export function GlowPricing({ plans, className }: { plans: GlowPlan[]; className?: string }) {
  return (
    <ul className={cn("mx-auto grid w-full max-w-4xl gap-5 md:grid-cols-2", className)}>
      {plans.map((plan, i) => (
        <li key={plan.id} className="flex">
          <div className="flex w-full">
            <PlanCard plan={plan} index={i} />
          </div>
        </li>
      ))}
    </ul>
  )
}
