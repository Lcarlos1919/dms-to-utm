import type { Metadata } from "next"
import Link from "next/link"
import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { Check, Crosshair, FileText, ScanLine, ShieldCheck } from "lucide-react"
import { Logo } from "@/components/brand/logo"
import { PricingSection } from "@/components/sections/pricing-section"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export const metadata: Metadata = {
  title: "Planos e preços — Vertix",
  description:
    "Comece grátis com 3 memoriais. Pro R$ 69,99/mês (até 100) e Max R$ 149,99/mês (até 500) com IA de conferência. Do memorial descritivo em PDF ao DXF, XLSX e KML. Sem taxas escondidas.",
}

const diferenciais: { icon: typeof Check; titulo: string; texto: string }[] = [
  { icon: FileText, titulo: "Do PDF ao DXF, sem redigitar", texto: "Envie o memorial descritivo, o Vertix lê os vértices, converte DMS para UTM e desenha o lote para você conferir." },
  { icon: Check, titulo: "Confira antes de exportar", texto: "O polígono aparece na tela com as coordenadas. Você revisa o fechamento e só então baixa DXF, XLSX ou KML." },
  { icon: ShieldCheck, titulo: "Seus arquivos são seus", texto: "Cada memorial fica na sua conta e não é compartilhado. Comece grátis e assine quando o volume justificar." },
]

const provaTecnica: { icon: typeof Check; titulo: string; texto: string; destaque?: boolean }[] = [
  { icon: Crosshair, titulo: "UTM em SIRGAS 2000", texto: "Converte DMS para UTM no datum oficial, fusos 18S a 25S, e exporta em DXF, KML e planilha." },
  { icon: ScanLine, titulo: "Lê memorial SIGEF e INCRA", texto: "Tabelas do SIGEF e formulários antigos do INCRA, inclusive escaneados (OCR)." },
  { icon: Check, titulo: "Fechamento conferido antes de exportar", texto: "Calcula o erro de fechamento e compara a área com a declarada. Um dígito trocado vira alerta, não prejuízo." },
  { icon: ShieldCheck, titulo: "Laudo de conferência (Max)", texto: "No plano Max, um PDF com fechamento, área e divergências lado a lado para anexar ao seu processo.", destaque: true },
]

const faq: { pergunta: string; resposta: string }[] = [
  { pergunta: "Como funciona o plano Grátis?", resposta: "São 3 memoriais no total, de qualquer tipo, com exportação em XLSX, DXF e KML. Serve para você testar o fluxo completo antes de assinar." },
  { pergunta: "Qual a diferença entre Pro e Max?", resposta: "O Pro processa até 100 memoriais por mês, inclusive escaneados (OCR). O Max vai até 500 por mês, processa vários PDFs em lote (saída em ZIP) e inclui a IA de conferência, que relê e valida o fechamento." },
  { pergunta: "Posso trocar ou cancelar depois?", resposta: "Sim. Você pode assinar quando precisar de mais volume e os planos pagos têm opções de 3, 6 e 12 meses com desconto. Seus projetos continuam acessíveis." },
]

/** Página pública de preços: visitantes deslogados veem os planos e são levados ao cadastro. Quem já está logado vai para a versão do painel. */
export default async function PlanosPage() {
  const { userId } = await auth()
  if (userId) redirect("/dashboard/planos")

  return (
    <div className="app-backdrop flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
          <Logo href="/planos" />
          <nav className="flex items-center gap-2" aria-label="Acesso à conta">
            <Link href="/sign-in" className={cn(buttonVariants({ variant: "ghost" }))}>
              Entrar
            </Link>
            <Link href="/sign-up" className={cn(buttonVariants())}>
              Criar conta grátis
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <PricingSection headingLevel="h1" publico />

        <section aria-labelledby="prova-heading" className="px-6 pt-16 pb-4">
          <div className="mx-auto max-w-6xl">
            <header className="mb-10 max-w-2xl">
              <span className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Confiança técnica</span>
              <h2 id="prova-heading" className="mt-4 font-display text-3xl font-bold tracking-tight md:text-4xl">
                Feito para quem não pode errar a coordenada
              </h2>
              <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
                O Vertix não é só mais um conversor: ele confere o fechamento e a área antes de você exportar — no datum oficial.
              </p>
            </header>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {provaTecnica.map(({ icon: Icon, titulo, texto, destaque }) => (
                <li
                  key={titulo}
                  className={cn("rounded-xl border p-6", destaque ? "border-primary/40 bg-primary/5" : "border-border bg-card/40")}
                >
                  <Icon className={cn("size-5", destaque ? "text-primary" : "text-primary/80")} aria-hidden="true" />
                  <h3 className="mt-4 font-heading text-base font-semibold tracking-tight">{titulo}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{texto}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="diferenciais-heading" className="px-6 pb-8">
          <div className="mx-auto max-w-6xl">
            <h2 id="diferenciais-heading" className="sr-only">
              Por que usar o Vertix
            </h2>
            <ul className="grid gap-6 sm:grid-cols-3">
              {diferenciais.map(({ icon: Icon, titulo, texto }) => (
                <li key={titulo} className="rounded-xl border border-border bg-card/40 p-6">
                  <Icon className="size-5 text-primary" aria-hidden="true" />
                  <h3 className="mt-4 font-heading text-lg font-semibold tracking-tight">{titulo}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{texto}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="faq-heading" className="px-6 py-16">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
            <div>
              <h2 id="faq-heading" className="font-display text-3xl font-bold tracking-tight">
                Perguntas frequentes
              </h2>
              <p className="mt-3 text-muted-foreground">
                Ficou alguma dúvida?{" "}
                <Link href="/sign-up" className="text-primary underline-offset-4 hover:underline">
                  crie uma conta grátis
                </Link>{" "}
                e teste com seus próprios memoriais.
              </p>
            </div>
            <dl className="divide-y divide-border">
              {faq.map(({ pergunta, resposta }) => (
                <div key={pergunta} className="py-5 first:pt-0">
                  <dt className="font-heading text-base font-semibold">{pergunta}</dt>
                  <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{resposta}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-sm text-muted-foreground sm:flex-row">
          <Logo href="/planos" compact />
          <p>Do memorial descritivo em PDF ao DXF conferido.</p>
          <div className="flex items-center gap-4">
            <Link href="/sign-in" className="hover:text-foreground">
              Entrar
            </Link>
            <Link href="/sign-up" className="hover:text-foreground">
              Criar conta
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
