"use client"

import type { ReactNode } from "react"
import { ShieldCheck } from "lucide-react"
import { motion, useReducedMotion } from "framer-motion"
import { Logo } from "@/components/brand/logo"

const ease = [0.22, 1, 0.36, 1] as const

/** Lote de exemplo (coordenadas da prancha ilustrativa). */
const VERTICES: { id: string; x: number; y: number; e: string; n: string }[] = [
  { id: "V-01", x: 44, y: 70, e: "333.512,41", n: "7.395.120,88" },
  { id: "V-02", x: 138, y: 24, e: "333.776,02", n: "7.395.110,64" },
  { id: "V-03", x: 246, y: 46, e: "333.801,37", n: "7.394.902,15" },
  { id: "V-04", x: 288, y: 124, e: "333.655,90", n: "7.394.811,03" },
  { id: "V-05", x: 198, y: 172, e: "333.540,12", n: "7.394.840,77" },
  { id: "V-06", x: 74, y: 160, e: "333.498,63", n: "7.394.998,20" },
]

const CAMINHO = VERTICES.map((v, i) => `${i ? "L" : "M"}${v.x} ${v.y}`).join(" ") + " Z"

/** Prévia do produto: uma prancha com o polígono lido do memorial e as coordenadas UTM. */
function Prancha({ reduce }: { reduce: boolean }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-white/10 bg-black/50 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)]">
      <figcaption className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        <span>memorial_lote14.pdf</span>
        <span>SIRGAS 2000 · UTM 22S</span>
      </figcaption>

      <div className="px-4 pt-3">
        <svg viewBox="0 0 320 196" className="h-40 w-full xl:h-44" aria-hidden="true">
          <defs>
            <pattern id="malha" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M20 0H0V20" fill="none" stroke="currentColor" strokeOpacity=".06" />
            </pattern>
          </defs>
          <rect width="320" height="196" fill="url(#malha)" className="text-foreground" />

          <motion.path
            d={CAMINHO}
            className="fill-primary/10 stroke-primary"
            strokeWidth="1.6"
            strokeLinejoin="round"
            initial={reduce ? false : { pathLength: 0, fillOpacity: 0 }}
            animate={{ pathLength: 1, fillOpacity: 1 }}
            transition={{ pathLength: { duration: 1.4, delay: 0.4, ease }, fillOpacity: { duration: 0.6, delay: 1.6 } }}
          />

          {VERTICES.map((v, i) => (
            <motion.g
              key={v.id}
              initial={reduce ? false : { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, delay: 0.4 + i * 0.2, ease }}
              style={{ transformOrigin: `${v.x}px ${v.y}px` }}
            >
              <circle cx={v.x} cy={v.y} r="3.5" className="fill-primary" />
              <text
                x={v.x + (v.x > 200 ? -8 : 8)}
                y={v.y + (v.y > 120 ? 16 : -8)}
                textAnchor={v.x > 200 ? "end" : "start"}
                className="fill-foreground/60 font-mono"
                fontSize="9"
              >
                {v.id}
              </text>
            </motion.g>
          ))}

          {/* seta de norte */}
          <g className="text-foreground/50" transform="translate(300 18)">
            <path d="M0 -8 L4 6 L0 3 L-4 6 Z" fill="currentColor" />
            <text y="18" textAnchor="middle" fontSize="8" className="fill-current font-mono">N</text>
          </g>
        </svg>
      </div>

      <table className="w-full border-t border-white/10 font-mono text-[11px] tabular-nums">
        <thead className="text-muted-foreground">
          <tr>
            <th className="px-4 py-2 text-left font-normal">Vértice</th>
            <th className="px-4 py-2 text-right font-normal">E (m)</th>
            <th className="px-4 py-2 text-right font-normal">N (m)</th>
          </tr>
        </thead>
        <tbody className="text-foreground/85">
          {VERTICES.slice(0, 3).map((v) => (
            <tr key={v.id} className="border-t border-white/5">
              <td className="px-4 py-1.5">{v.id}</td>
              <td className="px-4 py-1.5 text-right">{v.e}</td>
              <td className="px-4 py-1.5 text-right">{v.n}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex items-center justify-between border-t border-white/10 px-4 py-2.5 text-xs">
        <span className="flex items-center gap-2 text-foreground/85">
          <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
          Polígono fechado
        </span>
        <span className="font-mono text-muted-foreground">DXF · XLSX · KML</span>
      </div>
    </figure>
  )
}

/** Tela de entrada/cadastro: prévia do produto à esquerda, formulário do Clerk à direita. */
export function AuthShell({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion() ?? false
  const surgir = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.6, delay, ease },
        }

  return (
    <main className="dark app-backdrop grid min-h-screen bg-background text-foreground lg:grid-cols-[1.05fr_1fr]">
      <section className="hidden flex-col justify-between gap-10 border-r border-border/60 p-12 lg:flex xl:p-16">
        <Logo href="/" />

        <div className="mx-auto w-full max-w-md">
          <motion.h1 {...surgir(0)} className="font-display text-4xl leading-[1.1] tracking-tight text-balance">
            Do memorial em PDF ao DXF conferido.
          </motion.h1>
          <motion.p {...surgir(0.08)} className="mt-4 text-base leading-relaxed text-muted-foreground">
            O GeoMark lê os vértices, converte para UTM e desenha o lote para você conferir antes de baixar.
          </motion.p>
          <motion.div {...surgir(0.16)} className="mt-8">
            <Prancha reduce={reduce} />
          </motion.div>
        </div>

        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          Seus arquivos ficam na sua conta e não são compartilhados.
        </p>
      </section>

      <section className="flex flex-col items-center justify-center gap-8 px-4 py-10 sm:px-6">
        <Logo href="/" className="lg:hidden" />
        <motion.div {...surgir(0.1)} className="w-full max-w-[25rem]">
          {children}
        </motion.div>
      </section>
    </main>
  )
}
