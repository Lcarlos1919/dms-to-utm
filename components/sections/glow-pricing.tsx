"use client";

/**
 * Tabela de preços: uma única superfície dividida em colunas (sem cartões flutuantes,
 * brilho ou partículas). Cabeçalho, preço, botão e itens ficam alinhados entre os planos
 * via subgrid no desktop. Mesmo visual da landing (landingpage-vertix: components/glow-pricing.tsx),
 * com a API do app: variantes de período e checkout com periodo/nivel.
 * Usa tokens do tema (foreground, muted-foreground, border) para funcionar no claro e no escuro.
 */
import { ArrowRight, Check } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useState, type ReactNode } from "react";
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
  /** Ainda não disponível: aparece em cinza, marcado "Em breve". */
  emBreve?: string[];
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
  /** Recursos desta opção de período (substituem os do card). */
  features?: string[];
};

const ease = [0.22, 1, 0.36, 1] as const;

export function GlowEyebrow({ children }: { children: ReactNode }) {
  return <span className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{children}</span>;
}

function CtaInner({ label }: { label: string }) {
  return (
    <>
      <span>{label}</span>
      <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover/cta:translate-x-0.5" />
    </>
  );
}

function CheckoutButton({
  label,
  className,
  periodo = "mensal",
  nivel = "pro",
}: {
  periodo?: "mensal" | "trimestral" | "semestral" | "anual";
  nivel?: "pro" | "max";
  label: string;
  className: string;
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
      if (!resposta.ok || !corpo.url) throw new Error(corpo.erro?.mensagem ?? "Não foi possível iniciar o pagamento.");
      window.location.href = corpo.url;
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível iniciar o pagamento.");
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={assinar}
        disabled={pending}
        className={cn(className, "cursor-pointer disabled:cursor-wait disabled:opacity-60")}
      >
        <CtaInner label={pending ? "Abrindo pagamento…" : label} />
      </button>
      {erro && (
        <p role="alert" className="text-xs text-red-500">
          {erro}
        </p>
      )}
    </>
  );
}

/** Preço com o símbolo menor. */
function Price({ value }: { value: string }) {
  const match = /^(R\$)\s*(.+)$/.exec(value);
  if (!match) return <span className="font-display text-5xl leading-none">{value}</span>;
  return (
    <span className="flex items-baseline gap-1.5 leading-none">
      <span className="font-heading text-lg font-medium text-muted-foreground">{match[1]}</span>
      <span className="font-display text-5xl tracking-tight">{match[2]}</span>
    </span>
  );
}

function PlanColumn({ plan }: { plan: GlowPlan }) {
  const [escolhida, setEscolhida] = useState(0);
  const variante = plan.variantes?.[escolhida];
  const precoAtual = variante?.price ?? plan.price;
  const periodoAtual = variante?.period ?? plan.period;
  const notaAtual = variante ? variante.note : plan.note;
  const seloAtual = variante && plan.badge !== "Seu plano" ? variante.badge : plan.badge;
  const featured = !!plan.featured;
  const ctaClass = cn(
    "group/cta inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold no-underline outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    featured
      ? "bg-primary text-primary-foreground hover:bg-[color-mix(in_oklch,var(--primary)_85%,white)]"
      : "border border-border text-foreground hover:bg-muted",
  );

  return (
    <li className={cn("relative flex flex-col gap-7 p-7 sm:p-8 lg:row-span-4 lg:grid lg:grid-rows-subgrid lg:gap-7", featured && "bg-muted/40")}>
      {/* destaque discreto: filete na cor da marca no topo da coluna */}
      {featured && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-primary" />}

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">{plan.audience}</span>
          {seloAtual && <span className="font-mono text-xs uppercase tracking-[0.12em] text-primary">{seloAtual}</span>}
        </div>
        <h3 className="font-heading text-2xl font-semibold tracking-tight text-foreground">{plan.name}</h3>
        <p className="text-[15px] leading-relaxed text-muted-foreground">{plan.description}</p>
      </div>

      <div className="flex flex-col gap-4">
        {plan.variantes && plan.variantes.length > 1 && (
          <div role="radiogroup" aria-label={`Período do plano ${plan.name}`} className="grid grid-cols-4 rounded-lg border border-border p-0.5">
            {plan.variantes.map((v, i) => (
              <button
                key={v.periodo}
                type="button"
                role="radio"
                aria-checked={i === escolhida}
                onClick={() => setEscolhida(i)}
                className={cn(
                  "cursor-pointer rounded-md px-1 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  i === escolhida ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-2">
          <p className="flex items-end gap-1.5 text-foreground">
            <Price value={precoAtual} />
            {periodoAtual && <span className="pb-1 text-sm text-muted-foreground">{periodoAtual}</span>}
          </p>
          {notaAtual && <p className="text-sm text-muted-foreground">{notaAtual}</p>}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {plan.checkout ? (
          <CheckoutButton label={plan.cta} className={ctaClass} periodo={variante?.periodo ?? plan.periodo} nivel={plan.nivel} />
        ) : plan.href ? (
          <Link href={plan.href} className={ctaClass}>
            <CtaInner label={plan.cta} />
          </Link>
        ) : (
          <button type="button" disabled className={cn(ctaClass, "cursor-not-allowed opacity-60")}>
            <CtaInner label={plan.cta} />
          </button>
        )}
        {plan.finePrint && <p className="text-xs text-muted-foreground">{plan.finePrint}</p>}
      </div>

      <div className="border-t border-border pt-6">
        <p className="mb-4 font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">
          {plan.featuresTitle ?? "O que está incluso"}
        </p>
        <ul className="flex flex-col gap-3">
          {(variante?.features ?? plan.features).map((feature) => (
            <li key={feature} className="flex items-start gap-3 text-[15px] text-foreground/85">
              <Check
                aria-hidden="true"
                className={cn("mt-0.5 size-4 shrink-0", featured ? "text-primary" : "text-muted-foreground")}
                strokeWidth={2.5}
              />
              {feature}
            </li>
          ))}
          {plan.emBreve?.map((item) => (
            <li key={item} className="flex items-start gap-3 text-[14px] text-muted-foreground">
              <span aria-hidden="true" className="mt-0.5 w-4 shrink-0 text-center">·</span>
              <span>{item} <span className="ml-1 rounded-full border border-border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider">Em breve</span></span>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

export function GlowPricing({ plans, className }: { plans: GlowPlan[]; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.ul
      initial={reduce ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, ease }}
      className={cn(
        "mx-auto grid w-full overflow-hidden rounded-2xl border border-border bg-card",
        "divide-y divide-border lg:divide-x lg:divide-y-0",
        plans.length === 3 ? "lg:grid-cols-3" : plans.length === 2 ? "max-w-4xl lg:grid-cols-2" : "max-w-md",
        className,
      )}
    >
      {plans.map((plan) => (
        <PlanColumn key={plan.id} plan={plan} />
      ))}
    </motion.ul>
  );
}
