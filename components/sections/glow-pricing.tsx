"use client";

/**
 * Preços no estilo "Glow Pricing" (componente Framer), recriado em React.
 * Visual: cartão claro com painel interno, cartão destaque escuro com brilho e botão pílula com seta.
 * Animações: entrada escalonada, elevação no hover e toque com escala (iguais ao original).
 */
import { ArrowUpRight, Check } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import PixelCard from "@/components/react-bits/PixelCard";
import { cn } from "@/lib/utils";

export type GlowPlan = {
  id: string;
  name: string;
  audience: string;
  description: string;
  price: string;
  period?: string;
  note?: string;
  features: string[];
  featuresTitle?: string;
  cta: string;
  /** Link do botão. Sem link, o botão fica desabilitado. */
  href?: string | null;
  /** Abre o checkout da Cakto pelo app (POST /api/assinatura/checkout) em vez de um link. */
  checkout?: boolean;
  /** Período cobrado no checkout (padrão: mensal). */
  periodo?: "mensal" | "trimestral" | "semestral" | "anual";
  featured?: boolean;
  badge?: string;
  finePrint?: string;
  /** Nível cobrado no checkout (padrão: pro). */
  nivel?: "pro" | "max";
  /** Opções de período dentro do mesmo card (a primeira vem selecionada). Cada uma sobrepõe preço, período, nota e selo. */
  variantes?: GlowVariante[];
};

export type GlowVariante = {
  periodo: "mensal" | "trimestral" | "semestral" | "anual";
  label: string;
  price: string;
  period: string;
  note?: string;
  badge?: string;
};

const ease = [0.22, 1, 0.36, 1] as const;

export function GlowEyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium text-muted-foreground">
      <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
      {children}
    </span>
  );
}

function CtaInner({ label, featured }: { label: string; featured?: boolean }) {
  return (
    <>
      <span className="text-sm font-semibold">{label}</span>
      <span
        className={cn(
          "grid size-10 place-items-center rounded-full",
          featured
            ? "bg-primary-foreground text-primary"
            : "bg-primary text-primary-foreground",
        )}
      >
        <ArrowUpRight
          aria-hidden="true"
          className="size-4"
          strokeWidth={2.25}
        />
      </span>
    </>
  );
}

function CheckoutButton({
  label,
  className,
  featured,
  periodo = "mensal",
  nivel = "pro",
}: {
  periodo?: "mensal" | "trimestral" | "semestral" | "anual";
  nivel?: "pro" | "max";
  label: string;
  className: string;
  featured?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function assinar() {
    setPending(true);
    setErro(null);
    try {
      const resposta = await fetch("/api/assinatura/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ periodo, nivel }),
      });
      const corpo = (await resposta.json().catch(() => ({}))) as {
        url?: string;
        erro?: { mensagem?: string };
      };
      if (!resposta.ok || !corpo.url)
        throw new Error(
          corpo.erro?.mensagem ?? "Não foi possível iniciar o pagamento.",
        );
      window.location.href = corpo.url;
    } catch (e) {
      setErro(
        e instanceof Error
          ? e.message
          : "Não foi possível iniciar o pagamento.",
      );
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={assinar}
        disabled={pending}
        className={cn(
          className,
          "cursor-pointer disabled:cursor-wait disabled:opacity-60",
        )}
      >
        <CtaInner
          label={pending ? "Abrindo pagamento…" : label}
          featured={featured}
        />
      </button>
      {erro && (
        <p role="alert" className="text-center text-xs text-red-400">
          {erro}
        </p>
      )}
    </>
  );
}

/** Preço com o símbolo menor e algarismos tabulares, em peso médio e espaçamento aberto (evita letras coladas). */
function Price({ value }: { value: string }) {
  const match = /^(R\$)\s*(.+)$/.exec(value);
  if (!match)
    return (
      <span className="font-heading text-5xl leading-none font-medium tracking-normal">
        {value}
      </span>
    );
  return (
    <span className="flex items-baseline gap-1.5 leading-none">
      <span className="font-heading text-xl font-medium text-muted-foreground">
        {match[1]}
      </span>
      <span className="font-heading text-5xl font-medium tracking-[0.01em] tabular-nums">
        {match[2]}
      </span>
    </span>
  );
}

function PlanCard({ plan, index }: { plan: GlowPlan; index: number }) {
  const reduce = useReducedMotion();
  const [escolhida, setEscolhida] = useState(0);
  const variante = plan.variantes?.[escolhida];
  const precoAtual = variante?.price ?? plan.price;
  const periodoAtual = variante?.period ?? plan.period;
  const notaAtual = variante ? variante.note : plan.note;
  const seloAtual = variante ? variante.badge : plan.badge;
  const featured = !!plan.featured;
  const ctaClass = cn(
    "flex h-[52px] w-full items-center justify-between rounded-full py-1.5 pr-1.5 pl-[22px] no-underline outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
    featured
      ? "bg-primary text-primary-foreground hover:bg-[color-mix(in_oklch,var(--primary)_78%,white)]"
      : "bg-secondary text-foreground hover:bg-accent",
    "transition-colors duration-[450ms]",
  );
  const hover = featured
    ? {
        y: -2,
        boxShadow:
          "0px 12px 28px -8px color-mix(in oklch, var(--primary) 55%, transparent)",
      }
    : { y: -2, boxShadow: "0px 10px 24px -8px rgba(0, 0, 0, 0.6)" };

  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.55, ease, delay: index * 0.12 }}
      whileHover={reduce ? undefined : { y: -4 }}
      className="group flex w-full"
    >
      <PixelCard
        colors={
          featured ? "#4fb35f,#86efac,#4f7cff" : "#2a2a2a,#3a3a3a,#4fb35f"
        }
        gap={featured ? 5 : 7}
        speed={featured ? 40 : 28}
        className={cn(
          "flex w-full flex-col rounded-[28px] border p-1.5 text-foreground transition-shadow duration-500",
          featured
            ? "border-primary/40 bg-card shadow-[0_28px_56px_-20px_color-mix(in_oklch,var(--primary)_35%,transparent)] hover:shadow-[0_36px_64px_-20px_color-mix(in_oklch,var(--primary)_55%,transparent)]"
            : "border-border bg-card hover:border-input",
        )}
      >
        <div
          className={cn(
            "relative flex flex-col gap-7 overflow-hidden rounded-[22px] border border-border/60 bg-secondary/30 p-6",
          )}
        >
          {featured && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-[110px] -right-[90px] h-[200px] w-[260px] rounded-full bg-primary opacity-[0.32] blur-[60px] transition-opacity duration-500 group-hover:opacity-50"
            />
          )}

          <div className="relative z-10 flex flex-col gap-3.5">
            <div className="flex h-7 items-center justify-between">
              <span
                className={cn(
                  "text-xs font-medium",
                  featured ? "text-muted-foreground" : "text-muted-foreground",
                )}
              >
                {plan.audience}
              </span>
              {seloAtual && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
                  {seloAtual}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <h3 className="font-heading text-2xl font-semibold tracking-tight">
                {plan.name}
              </h3>
              <p
                className={cn(
                  "text-sm text-pretty",
                  featured ? "text-muted-foreground" : "text-muted-foreground",
                )}
              >
                {plan.description}
              </p>
            </div>
          </div>

          <div className="relative z-10 flex flex-col gap-2">
            {plan.variantes && plan.variantes.length > 1 && (
              <div role="radiogroup" aria-label="Período da assinatura" className="grid grid-cols-4 gap-1 rounded-full border border-border bg-card p-1">
                {plan.variantes.map((v, i) => (
                  <button
                    key={v.periodo}
                    type="button"
                    role="radio"
                    aria-checked={i === escolhida}
                    onClick={() => setEscolhida(i)}
                    className={cn(
                      "rounded-full px-1 py-1.5 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      i === escolhida ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}
            <p className="flex items-end gap-1">
              <Price value={precoAtual} />
              {periodoAtual && (
                <span
                  className={cn(
                    "pb-1.5 text-sm",
                    featured
                      ? "text-muted-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {periodoAtual}
                </span>
              )}
            </p>
            {notaAtual && (
              <p
                className={cn(
                  "text-xs",
                  featured ? "text-muted-foreground" : "text-muted-foreground",
                )}
              >
                {notaAtual}
              </p>
            )}
          </div>

          <div className="relative z-10 flex flex-col items-center gap-3">
            {plan.checkout ? (
              <CheckoutButton
                label={plan.cta}
                className={ctaClass}
                featured={featured}
                periodo={variante?.periodo ?? plan.periodo}
                nivel={plan.nivel}
              />
            ) : plan.href ? (
              <motion.div
                className="w-full"
                whileHover={reduce ? undefined : hover}
                whileTap={reduce ? undefined : { scale: 0.98 }}
                transition={{ duration: 0.45, ease }}
                style={{ borderRadius: 999 }}
              >
                <Link href={plan.href} className={ctaClass}>
                  <CtaInner label={plan.cta} featured={featured} />
                </Link>
              </motion.div>
            ) : (
              <button
                type="button"
                disabled
                className={cn(ctaClass, "cursor-not-allowed opacity-60")}
              >
                <CtaInner label={plan.cta} featured={featured} />
              </button>
            )}
            {plan.finePrint && (
              <p
                className={cn(
                  "text-center text-xs",
                  featured ? "text-muted-foreground" : "text-muted-foreground",
                )}
              >
                {plan.finePrint}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-[18px] px-[22px] pt-6 pb-[22px]">
          <p
            className={cn(
              "text-xs font-medium",
              featured ? "text-muted-foreground" : "text-muted-foreground",
            )}
          >
            {plan.featuresTitle ?? "O que está incluso"}
          </p>
          <ul className="flex flex-col gap-3.5">
            {plan.features.map((feature, i) => (
              <motion.li
                key={feature}
                initial={reduce ? false : { opacity: 0, x: -8 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{
                  duration: 0.4,
                  ease,
                  delay: index * 0.12 + 0.25 + i * 0.06,
                }}
                className="flex items-start gap-3 text-sm"
              >
                <span
                  className={cn(
                    "mt-px grid size-5 shrink-0 place-items-center rounded-full",
                    featured
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-foreground",
                  )}
                >
                  <Check
                    aria-hidden="true"
                    className="size-[11px]"
                    strokeWidth={3}
                  />
                </span>
                <span>{feature}</span>
              </motion.li>
            ))}
          </ul>
        </div>
      </PixelCard>
    </motion.article>
  );
}

export function GlowPricing({
  plans,
  className,
}: {
  plans: GlowPlan[];
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "mx-auto flex w-full max-w-4xl flex-wrap justify-center gap-5 lg:max-w-6xl",
        className,
      )}
    >
      {plans.map((plan, i) => (
        <li key={plan.id} className="flex w-full md:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.85rem)]">
          <div className="flex w-full">
            <PlanCard plan={plan} index={i} />
          </div>
        </li>
      ))}
    </ul>
  );
}
