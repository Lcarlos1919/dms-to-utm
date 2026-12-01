import type { ReactNode } from "react"
import { FileText, FileSpreadsheet, MapPinned, ShieldCheck } from "lucide-react"
import { Logo } from "@/components/brand/logo"
import SpotlightCard from "@/components/react-bits/SpotlightCard"

const beneficios = [
  { icon: FileText, titulo: "Memorial em PDF", texto: "Envie o descritivo do SIGEF/INCRA, até de matrículas escaneadas." },
  { icon: FileSpreadsheet, titulo: "Planilha UTM e DXF", texto: "Coordenadas convertidas e o desenho pronto para o AutoCAD." },
  { icon: MapPinned, titulo: "Polígono conferido", texto: "Veja o lote no mapa e o fechamento antes de baixar." },
]

/** Tela de entrada/cadastro: painel da marca à esquerda, formulário do Clerk à direita. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="app-backdrop grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between border-r border-border/60 p-12 lg:flex">
        <Logo href="/" />
        <div className="max-w-lg animate-in space-y-8 fade-in slide-in-from-bottom-4 duration-700 fill-mode-both">
            <div className="space-y-4">
              <h1 className="font-display text-4xl font-semibold leading-[1.1] tracking-tight text-balance">
                Do memorial descritivo ao DXF, sem retrabalho.
              </h1>
              <p className="text-base leading-relaxed text-muted-foreground">
                O Vertix lê o PDF, converte as coordenadas e entrega planilha, DXF e KML conferidos.
              </p>
            </div>
            <div className="grid gap-3">
              {beneficios.map(({ icon: Icon, titulo, texto }) => (
                <SpotlightCard key={titulo} className="rounded-xl border border-border/70 bg-card/70 p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/25">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-medium">{titulo}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{texto}</p>
                    </div>
                  </div>
                </SpotlightCard>
              ))}
            </div>
          </div>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          Seus arquivos ficam na sua conta e não são compartilhados.
        </p>
      </section>
      <section className="flex flex-col items-center justify-center gap-8 px-4 py-10 sm:px-6">
        <Logo href="/" className="lg:hidden" />
        {children}
      </section>
    </main>
  )
}
