"use client"

import type { ReactNode } from "react"
import { ShieldCheck } from "lucide-react"
import { motion, useReducedMotion } from "framer-motion"
import { Logo } from "@/components/brand/logo"

const passos = [
  { titulo: "Envie o memorial em PDF", texto: "Descritivos do SIGEF/INCRA e matrículas, inclusive escaneadas." },
  { titulo: "Confira os vértices", texto: "Coordenadas convertidas para UTM e o polígono no mapa, com o fechamento." },
  { titulo: "Baixe DXF, XLSX ou KML", texto: "Desenho com camadas para o AutoCAD, planilha e Google Earth." },
]

const ease = [0.22, 1, 0.36, 1] as const

/** Curvas de nível discretas ao fundo do painel (referência ao levantamento topográfico). */
function Contornos() {
  const aneis = Array.from({ length: 9 }, (_, k) => k + 1)
  return (
    <svg aria-hidden="true" viewBox="0 0 600 600" className="pointer-events-none absolute -right-40 -bottom-40 size-[640px] text-primary">
      {aneis.map((k) => (
        <ellipse
          key={k}
          cx="300"
          cy="300"
          rx={k * 30 + (k % 3) * 6}
          ry={k * 24 + (k % 2) * 5}
          transform={`rotate(${-18 + k * 2} 300 300)`}
          fill="none"
          stroke="currentColor"
          strokeWidth={k % 4 === 0 ? 1.6 : 1}
          opacity={k % 4 === 0 ? 0.22 : 0.1}
        />
      ))}
    </svg>
  )
}

/** Tela de entrada/cadastro: painel editorial da marca à esquerda, formulário do Clerk à direita. */
export function AuthShell({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion()
  const surgir = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 14, filter: "blur(6px)" },
          animate: { opacity: 1, y: 0, filter: "blur(0px)" },
          transition: { duration: 0.6, delay, ease },
        }

  return (
    <main className="app-backdrop grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-border/60 p-12 lg:flex xl:p-16">
        <Contornos />
        <motion.div {...surgir(0)}>
          <Logo href="/" />
        </motion.div>

        <div className="relative max-w-lg">
          <motion.p {...surgir(0.08)} className="font-mono text-xs uppercase tracking-[0.2em] text-primary">
            Memorial descritivo → DXF
          </motion.p>
          <motion.h1
            {...surgir(0.14)}
            className="mt-5 font-display text-5xl leading-[1.05] tracking-tight text-balance"
          >
            Do PDF ao desenho, <span className="text-primary">sem digitar coordenada.</span>
          </motion.h1>
          <motion.p {...surgir(0.2)} className="mt-5 text-base leading-relaxed text-muted-foreground">
            O Vertix lê o memorial, converte as coordenadas e entrega planilha, DXF e KML conferidos.
          </motion.p>

          <ol className="mt-10 border-t border-border/70">
            {passos.map((passo, i) => (
              <motion.li
                key={passo.titulo}
                {...surgir(0.28 + i * 0.08)}
                className="grid grid-cols-[2.5rem_1fr] gap-x-3 border-b border-border/70 py-4"
              >
                <span className="pt-0.5 font-mono text-xs tracking-[0.12em] text-muted-foreground">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{passo.titulo}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{passo.texto}</p>
                </div>
              </motion.li>
            ))}
          </ol>
        </div>

        <motion.p {...surgir(0.55)} className="relative flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          Seus arquivos ficam na sua conta e não são compartilhados.
        </motion.p>
      </section>

      <section className="flex flex-col items-center justify-center gap-8 px-4 py-10 sm:px-6">
        <Logo href="/" className="lg:hidden" />
        <motion.div
          {...(reduce ? {} : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.6, delay: 0.1, ease } })}
          className="w-full max-w-[25rem]"
        >
          {children}
        </motion.div>
      </section>
    </main>
  )
}
