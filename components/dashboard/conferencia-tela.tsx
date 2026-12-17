"use client"

import { useMemo } from "react"
import { AlertTriangle, CheckCircle2 } from "lucide-react"
import { DashboardCard } from "@/components/dashboard/dashboard-card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { conferir, dmsParaGraus, TOL_DISTANCIA_M, TOL_AZIMUTE_SEG, TOL_FECHAMENTO_M } from "@/lib/laudo/conferencia"
import { formatLength } from "@/lib/format"
import type { Vertice } from "@/lib/topocad"

const n2 = (v: number, d = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })
const sinal = (v: number, d = 2) => `${v > 0 ? "+" : ""}${n2(v, d)}`
const seg = (s: number) => (s < 60 ? `${n2(s, 1)}″` : `${Math.floor(s / 60)}′ ${n2(s % 60, 0)}″`)

/** Conferência na tela: escrito no memorial (distância e azimute) x calculado das coordenadas, lado a lado. */
export function ConferenciaTela({ vertices }: { vertices: Vertice[] }) {
  const r = useMemo(
    () =>
      vertices.length < 3
        ? null
        : conferir(
            vertices.map((v) => ({
              codigo: v.codigo, vante: v.vante, este: v.este, norte: v.norte,
              azimuteMemorial: dmsParaGraus(v.azimuteDms ?? ""), distanciaMemorial: Number(v.distancia ?? 0), editado: Boolean(v.editado),
            })),
          ),
    [vertices],
  )
  if (!r) return <p className="p-6 text-sm text-muted-foreground">A conferência aparece quando houver pelo menos 3 vértices.</p>

  const difPerim = r.perimetroCalculado - r.perimetroMemorial
  const pctPerim = r.perimetroMemorial > 0 ? (difPerim / r.perimetroMemorial) * 100 : 0
  const ok = r.veredito === "conferido"
  const cards = [
    { label: "Perímetro escrito", value: formatLength(r.perimetroMemorial) },
    { label: "Perímetro calculado", value: formatLength(r.perimetroCalculado) },
    { label: "Diferença no perímetro", value: `${sinal(difPerim)} m (${sinal(pctPerim, 3)}%)`, ruim: Math.abs(pctPerim) > 0.5 },
    { label: "Erro de fechamento", value: `${n2(r.erroFechamento, 3)} m${r.precisao ? ` · 1:${Math.round(r.precisao).toLocaleString("pt-BR")}` : ""}`, ruim: r.erroFechamento > TOL_FECHAMENTO_M },
    { label: "Área calculada", value: `${n2(r.areaHa, 4)} ha` },
  ]

  return (
    <div className="space-y-4">
      <DashboardCard>
        <div role="status" className={`flex items-start gap-3 rounded-2xl p-4 ${ok ? "bg-emerald-500/10" : "bg-amber-500/10"}`}>
          {ok ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-400" aria-hidden="true" />}
          <div className="text-sm">
            <p className="font-medium text-foreground">
              {ok ? "Memorial confere com as coordenadas" : `${r.divergencias} lado(s) divergente(s)${r.editados ? ` · ${r.editados} vértice(s) editado(s)` : ""}`}
            </p>
            <p className="mt-1 text-muted-foreground">
              Tolerâncias: distância {n2(TOL_DISTANCIA_M)} m, azimute {TOL_AZIMUTE_SEG}″, fechamento {n2(TOL_FECHAMENTO_M)} m. Lados em destaque precisam de conferência com o documento original.
            </p>
          </div>
        </div>
      </DashboardCard>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => (
          <DashboardCard key={c.label}>
            <div className="p-4">
              <p className="text-xs text-muted-foreground">{c.label}</p>
              <p className={`mt-1 font-mono text-sm ${c.ruim ? "text-amber-400" : "text-foreground"}`}>{c.value}</p>
            </div>
          </DashboardCard>
        ))}
      </div>

      <DashboardCard>
        <div data-lenis-prevent className="max-h-[28rem] overflow-auto overscroll-contain [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                {["Lado", "Dist. escrita", "Dist. calculada", "Diferença", "Azimute escrito", "Azimute calculado", "Dif. azimute"].map((h) => (
                  <TableHead key={h} className="sticky top-0 z-10 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.lados.map((l, i) => (
                <TableRow key={`${l.de}-${i}`} className={l.divergente ? "border-border bg-amber-500/10" : "border-border"}>
                  <TableCell className="font-mono text-foreground">{l.de} → {l.para}</TableCell>
                  <TableCell className="font-mono text-muted-foreground">{n2(l.distanciaMemorial)} m</TableCell>
                  <TableCell className="font-mono text-muted-foreground">{n2(l.distanciaCalculada)} m</TableCell>
                  <TableCell className={`font-mono ${Math.abs(l.difDistancia) > TOL_DISTANCIA_M ? "text-amber-400" : "text-muted-foreground"}`}>
                    {sinal(l.difDistancia)} m{l.difDistanciaPct !== null ? ` (${n2(l.difDistanciaPct, 3)}%)` : ""}
                  </TableCell>
                  <TableCell className="font-mono text-muted-foreground">{l.azimuteMemorial === null ? "—" : `${n2(l.azimuteMemorial, 4)}°`}</TableCell>
                  <TableCell className="font-mono text-muted-foreground">{n2(l.azimuteCalculado, 4)}°</TableCell>
                  <TableCell className={`font-mono ${l.difAzimuteSeg !== null && l.difAzimuteSeg > TOL_AZIMUTE_SEG ? "text-amber-400" : "text-muted-foreground"}`}>
                    {l.difAzimuteSeg === null ? "—" : seg(l.difAzimuteSeg)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </DashboardCard>
    </div>
  )
}
