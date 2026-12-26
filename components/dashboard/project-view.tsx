"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import dynamic from "next/dynamic"
import { Map as MapIcon, Plus, Save, Trash2 } from "lucide-react"
import { saveProjectVertices } from "@/app/dashboard/novo/actions"
import { DashboardCard } from "@/components/dashboard/dashboard-card"
import { ProjectAlerts } from "@/components/dashboard/project-alerts"
import { ExportButton } from "@/components/dashboard/export-button"
import { KmlExportButton } from "@/components/dashboard/kml-export-button"
import { ConferenciaTela } from "@/components/dashboard/conferencia-tela"
import { AbrirNoMapa } from "@/components/dashboard/abrir-no-mapa"
import { displayDatum } from "@/lib/project-status"
import { resolveKmlCrs } from "@/lib/export/kml-availability"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { recalcularGeometria, type Vertice } from "@/lib/topocad"
import { formatArea, formatLength } from "@/lib/format"
import { conferir } from "@/lib/laudo/conferencia"
import { calcularSelo, dmsParaGraus } from "@/lib/laudo/selo"
import { SeloConfianca } from "@/components/dashboard/selo-confianca"

export type Vertex = Vertice

const ProjectMap = dynamic(
  () => import("./project-map").then((module) => module.ProjectMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] w-full items-center justify-center rounded-lg bg-card" role="status">
        <MapIcon className="size-8 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Carregando mapa dos vértices</span>
      </div>
    ),
  },
)

function computeMetrics(vertices: Vertex[]) {
  return vertices.length < 3 ? null : recalcularGeometria(vertices).geometria
}

function projectCrs(utmZone: string | null, utmHemisphere: string | null) {
  const match = utmZone?.trim().match(/^(\d{1,2})\s*([NS])?$/i)
  const zone = match ? Number(match[1]) : Number.NaN
  if (!Number.isInteger(zone) || zone < 1 || zone > 60) return null

  const explicitHemisphere = utmHemisphere?.trim().toUpperCase()
  if (explicitHemisphere && explicitHemisphere !== "S" && explicitHemisphere !== "N") return null
  const zoneHemisphere = match?.[2]?.toUpperCase() as "S" | "N" | undefined
  if (explicitHemisphere && zoneHemisphere && explicitHemisphere !== zoneHemisphere) return null
  const hemisphere = (explicitHemisphere as "S" | "N" | undefined) ?? zoneHemisphere
  if (hemisphere !== "S" && hemisphere !== "N") return null

  return {
    hemisphere,
    epsg: hemisphere === "S" ? 31960 + zone : 31954 + zone,
  }
}

export function ProjectView({
  projectId,
  initialVertices,
  initialZone,
  initialHemisphere,
  initialDatum,
  initialClosed = null,
  initialClosureErrorM = null,
  canExport = true,
  podeLaudo = false,
  podeLaudoResumido = false,
  marca = false,
  areaDeclaradaHa = null,
  avisosLeitura = [],
  partes = null,
  dadosImovel = { proprietario: "", municipio: "" },
}: {
  projectId: string
  initialVertices: Vertex[]
  initialZone: string | null
  initialHemisphere: string | null
  initialDatum: string | null
  initialClosed?: boolean | null
  initialClosureErrorM?: number | null
  canExport?: boolean
  /** Plano Max: libera o laudo de conferência em PDF. */
  podeLaudo?: boolean
  /** Planos Pro e Max: laudo de 1 página (Pro) ou completo (Max). */
  podeLaudoResumido?: boolean
  /** Plano Grátis: mostra "Gerado com GeoMark" no selo. */
  marca?: boolean
  areaDeclaradaHa?: number | null
  avisosLeitura?: string[]
  /** Memorial com várias partes; `todas` indica que as demais partes estão guardadas para exportar. */
  partes?: { total: number; escolhida: number; todas: boolean } | null
  /** Proprietário e município guardados no projeto (vão para o ExtendedData do KML). */
  dadosImovel?: { proprietario: string; municipio: string }
}) {
  const [alvo, setAlvo] = useState<number | "todas">(partes?.escolhida ?? 1)
  const parteExport = partes ? alvo : undefined
  const [vertices, setVertices] = useState(initialVertices)
  const [exportError, setExportError] = useState<string | null>(null)
  const datum = displayDatum(initialDatum)
  const crs = useMemo(() => projectCrs(initialZone, initialHemisphere), [initialZone, initialHemisphere])
  const kmlCrs = useMemo(
    () => resolveKmlCrs(initialDatum, initialZone, initialHemisphere),
    [initialDatum, initialZone, initialHemisphere],
  )
  const [message, setMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const metrics = useMemo(() => computeMetrics(vertices), [vertices])
  const [dirty, setDirty] = useState(false)
  const selo = useMemo(() => {
    if (vertices.length < 3) return null
    const resultado = conferir(vertices.map((v) => ({
      codigo: v.codigo, vante: v.vante, este: v.este, norte: v.norte,
      azimuteMemorial: dmsParaGraus(v.azimuteDms ?? ""), distanciaMemorial: Number(v.distancia ?? 0), editado: Boolean(v.editado),
    })))
    return calcularSelo({ resultado, areaDeclaradaHa, avisos: avisosLeitura })
  }, [vertices, areaDeclaradaHa, avisosLeitura])

  useEffect(() => {
    if (!dirty) return
    const aviso = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", aviso)
    return () => window.removeEventListener("beforeunload", aviso)
  }, [dirty])

  function save() {
    setMessage(null)
    startTransition(async () => {
      const result = await saveProjectVertices({ projectId, vertices })
      setMessage(result.ok ? "Vértices salvos." : result.error)
      if (result.ok) setDirty(false)
    })
  }

  function addVertex() {
    setDirty(true)
    setVertices((current) => {
      const code = `MANUAL-${current.length + 1}`
      const next = current.map((vertex, index) => ({
        ...vertex,
        vante: index === current.length - 1 ? code : vertex.vante,
        editado: true,
      }))

      return [
        ...next,
        {
          seq: current.length + 1,
          codigo: code,
          lonDms: "",
          latDms: "",
          lon: 0,
          lat: 0,
          altitude: null,
          vante: current[0]?.codigo ?? code,
          azimuteDms: "",
          distancia: 0,
          confrontacao: "",
          este: 0,
          norte: 0,
          editado: true,
        },
      ]
    })
  }

  function removeVertex(index: number) {
    setDirty(true)
    setVertices((current) => {
      const remaining = current.filter((_, currentIndex) => currentIndex !== index)
      return remaining.map((vertex, sequence) => ({
        ...vertex,
        seq: sequence + 1,
        vante: remaining[sequence + 1]?.codigo ?? remaining[0]?.codigo ?? vertex.vante,
        editado: true,
      }))
    })
  }

  function updateVertex(index: number, field: "este" | "norte", value: string) {
    const normalized = value.trim().replace(",", ".")
    if (!normalized) return
    const parsed = Number(normalized)
    if (!Number.isFinite(parsed)) return
    if (parsed === vertices[index]?.[field]) return
    setDirty(true)

    setVertices((current) =>
      current.map((vertex, currentIndex) =>
        currentIndex === index ? { ...vertex, [field]: parsed, editado: true } : vertex,
      ),
    )
  }

  const isClosed = metrics ? metrics.poligonoFechado : initialClosed
  const distanceDivergence = metrics ? metrics.divergenciaMaxDistanciaM : initialClosureErrorM

  const metricsCards = [
    { label: "Área", value: metrics ? formatArea(metrics.areaM2) : "—" },
    { label: "Perímetro na grade", value: metrics ? formatLength(metrics.perimetroGradeM) : "—" },
    { label: "Perímetro do memorial", value: metrics ? formatLength(metrics.perimetroMemorialM) : "—" },
    { label: "Polígono", value: isClosed === null ? "—" : isClosed ? "Fechado" : "Aberto" },
    {
      label: isClosed === false ? "Erro de fechamento" : "Divergência de distância",
      value: distanceDivergence === null || distanceDivergence === undefined ? "—" : formatLength(distanceDivergence),
    },
  ]

  return (
    <Tabs defaultValue="dados" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <TabsList className="bg-card">
          <TabsTrigger value="dados">Dados</TabsTrigger>
          <TabsTrigger value="conferencia">Conferência</TabsTrigger>
          <TabsTrigger value="mapa">Mapa</TabsTrigger>
        </TabsList>
        <div className="flex flex-wrap items-center gap-2">
        {partes && (
          <div className="flex w-full flex-wrap items-center gap-2 text-sm" role="group" aria-label="Partes a exportar">
            <span className="text-muted-foreground">Baixar:</span>
            {Array.from({ length: partes.total }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" aria-pressed={alvo === n} disabled={n !== partes.escolhida && !partes.todas}
                title={n !== partes.escolhida && !partes.todas ? "Reprocese escolhendo uma parte para liberar as demais." : undefined}
                onClick={() => setAlvo(n)}
                className={`rounded-full border px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50 ${alvo === n ? "border-lime-400 bg-lime-400/10 text-foreground" : "border-border text-muted-foreground hover:bg-accent"}`}>
                Parte {n}
              </button>
            ))}
            <button type="button" aria-pressed={alvo === "todas"} disabled={!partes.todas} onClick={() => setAlvo("todas")}
              title={!partes.todas ? "Reprocese escolhendo uma parte para liberar todas." : undefined}
              className={`rounded-full border px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50 ${alvo === "todas" ? "border-lime-400 bg-lime-400/10 text-foreground" : "border-border text-muted-foreground hover:bg-accent"}`}>
              Todas (ZIP)
            </button>
          </div>
        )}
          <ExportButton parte={parteExport} projectId={projectId} format="xlsx" disabled={!canExport} onError={setExportError} />
          <ExportButton parte={parteExport} projectId={projectId} format="dxf" disabled={!canExport} onError={setExportError} />
          {(podeLaudo || podeLaudoResumido) && (
            <ExportButton parte={parteExport} projectId={projectId} format="laudo" disabled={!canExport} onError={setExportError} />
          )}
          {podeLaudo ? (
            <>
              <ExportButton parte={parteExport} projectId={projectId} format="shp" disabled={!canExport} onError={setExportError} />
              <ExportButton parte={parteExport} projectId={projectId} format="geojson" disabled={!canExport} onError={setExportError} />
              <ExportButton parte={parteExport} projectId={projectId} format="csv" disabled={!canExport} onError={setExportError} />
              <ExportButton parte={parteExport} projectId={projectId} format="docx" disabled={!canExport} onError={setExportError} />
            </>
          ) : (
            <a href="/dashboard/planos" className="inline-flex items-center gap-2 rounded-full border border-dashed border-border px-4 py-2 text-sm text-muted-foreground hover:bg-accent">
              Shapefile, GeoJSON, CSV e DOCX · plano Max (laudo PDF a partir do Pro)
            </a>
          )}
          <KmlExportButton
            parte={parteExport}
            projectId={projectId}
            dados={dadosImovel}
            disabled={!canExport || !kmlCrs.ok}
            disabledReason={canExport && !kmlCrs.ok ? kmlCrs.message : undefined}
            onError={setExportError}
          />
          <AbrirNoMapa
            projectId={projectId}
            vertices={vertices}
            disabled={!canExport}
            kmlDisponivel={kmlCrs.ok}
            onError={setExportError}
          />
        </div>
      </div>
      {canExport && (
        <ProjectAlerts datumInformado={Boolean(initialDatum?.trim())} datum={datum} fechado={isClosed ?? null} erroM={distanceDivergence} />
      )}
      {exportError && (
        <p role="alert" className="text-sm text-amber-400">
          {exportError}
        </p>
      )}

      <TabsContent value="conferencia">
        <ConferenciaTela vertices={vertices} />
      </TabsContent>

      {selo && <SeloConfianca selo={selo} marca={marca} />}
      <TabsContent value="dados" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_240px]">
        <DashboardCard>
          <div data-lenis-prevent className="max-h-[28rem] w-full overflow-auto overscroll-contain [&_[data-slot=table-container]]:overflow-visible">
            {vertices.length === 0 ? (
              <p className="p-10 text-center text-sm text-muted-foreground">
                Os vértices aparecerão aqui assim que o memorial for processado.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="sticky top-0 z-10 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">Vértice</TableHead>
                    <TableHead className="sticky top-0 z-10 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">E (m)</TableHead>
                    <TableHead className="sticky top-0 z-10 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">N (m)</TableHead>
                    <TableHead className="sticky top-0 z-10 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">Azimute</TableHead>
                    <TableHead className="sticky top-0 z-10 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">Distância</TableHead>
                    <TableHead className="sr-only">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vertices.map((vertex, index) => (
                    <TableRow key={`${vertex.codigo}-${index}`} className={vertex.editado ? "border-border bg-amber-500/5" : "border-border"}>
                      <TableCell className="font-mono text-foreground">{vertex.codigo}</TableCell>
                      {(["este", "norte"] as const).map((field) => (
                        <TableCell key={field}>
                          <input
                            type="text"
                            inputMode="decimal"
                            defaultValue={vertex[field]}
                            onBlur={(event) => updateVertex(index, field, event.target.value)}
                            aria-label={`${field === "este" ? "E" : "N"} do vértice ${vertex.codigo}`}
                            className="w-32 rounded-md border border-border bg-card px-2 py-1.5 font-mono text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </TableCell>
                      ))}
                      <TableCell className="font-mono text-muted-foreground">{vertex.azimuteDms || "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{formatLength(vertex.distancia)}</TableCell>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => removeVertex(index)}
                          className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-red-400"
                          aria-label={`Remover vértice ${vertex.codigo}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
              <button
                type="button"
                onClick={addVertex}
                className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-sm text-muted-foreground hover:bg-accent"
              >
                <Plus className="h-4 w-4" aria-hidden="true" /> Adicionar vértice
              </button>
              <div className="flex items-center gap-3">
                {dirty && !isPending && <span className="text-sm text-amber-400">Alterações não salvas</span>}
                {message && !dirty && <span role="status" className="text-sm text-muted-foreground">{message}</span>}
                <button
                  type="button"
                  onClick={save}
                  disabled={isPending}
                  className="inline-flex min-h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:brightness-110 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" aria-hidden="true" /> {isPending ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </div>
          </div>
        </DashboardCard>

        <DashboardCard className="h-fit">
          <aside className="flex flex-col gap-4 p-5">
            <div>
              <h2 className="text-sm font-medium text-muted-foreground">Parâmetros selecionados</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Extraídos do memorial; quando ausentes, o fuso é inferido pelas coordenadas.
              </p>
            </div>
            <dl className="flex flex-col gap-4 text-sm">
              <div>
                <dt className="text-muted-foreground">Fuso UTM</dt>
                <dd className="mt-1 font-medium text-foreground">{initialZone ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Hemisfério</dt>
                <dd className="mt-1 font-medium text-foreground">{crs?.hemisphere ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Datum</dt>
                <dd className="mt-1 font-medium text-foreground">
                  {datum}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">EPSG</dt>
                <dd className="mt-1 font-medium text-foreground">{crs?.epsg ?? "—"}</dd>
              </div>
            </dl>
          </aside>
        </DashboardCard>
      </TabsContent>

      <TabsContent value="mapa" className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {metricsCards.map((card) => (
            <DashboardCard key={card.label} className="h-full">
              <div className="p-5">
                <p className="text-sm text-muted-foreground">{card.label}</p>
                <p className="mt-1 font-display text-lg font-semibold text-foreground">{card.value}</p>
              </div>
            </DashboardCard>
          ))}
        </div>
        <DashboardCard>
          <div className="flex min-h-[320px] items-center justify-center p-6">
            {vertices.length > 0 ? (
              <ProjectMap
                vertices={vertices}
                utmZone={initialZone}
                hemisphere={crs?.hemisphere ?? null}
                datum={datum}
              />
            ) : (
              <div className="text-center">
                <MapIcon className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 text-sm text-muted-foreground">O mapa aparecerá quando o memorial tiver vértices convertidos.</p>
              </div>
            )}
          </div>
        </DashboardCard>
      </TabsContent>
    </Tabs>
  )
}
