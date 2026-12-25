import type { Metadata } from "next"
import type { ReactNode } from "react"
import Link from "next/link"
import { PageHeader } from "@/components/app-shell/page-header"
import { notFound } from "next/navigation"
import { AlertTriangle, ArrowLeft } from "lucide-react"
import { DashboardCard } from "@/components/dashboard/dashboard-card"
import { ProjectView } from "@/components/dashboard/project-view"
import { StatusBadge } from "@/components/dashboard/status-badge"
import { ProcessingRefresh } from "@/components/dashboard/processing-refresh"
import { RetryProjectButton } from "@/components/dashboard/retry-project-button"
import { SetupNotice } from "@/components/setup-notice"
import { requireUser } from "@/lib/auth"
import { situacaoDoPlano } from "@/lib/plano"
import { ProjetoPasta } from "@/components/dashboard/projeto-pasta"
import { getMemorialPermissions } from "@/lib/profiles"
import { ProjectActions } from "@/components/dashboard/project-actions"
import { ProjectDeleteButton } from "@/components/dashboard/project-delete-button"
import { formatDate, statusLabels, type ProjectStatus } from "@/lib/format"
import { isSupabaseConfigured } from "@/lib/supabase/config"
import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/server"
import { CODIGO_CROQUI } from "@/lib/geomark-core/croqui-aviso"
import { STALE_PROCESSING_MESSAGE, isStaleProcessing, staleProcessingCutoff } from "@/lib/project-status"
import { linhaParaVertice } from "@/lib/topocad-db/mapeamento"
import { AzimuteRevisao } from "@/components/dashboard/azimute-revisao"
import { AzimuteAncora } from "@/components/dashboard/azimute-ancora"
import { ParteSeletor } from "@/components/dashboard/parte-seletor"
import { AzimutePerguntas } from "@/components/dashboard/azimute-perguntas"
import { AzimuteResumo } from "@/components/dashboard/azimute-resumo"
import { AZIMUTE_STATUS, azimuteDadosSchema, type AzimuteStatus } from "@/lib/azimute/tipos"

const CAMPOS_BASE = "id,name,source_pdf_path,status,utm_zone,utm_hemisphere,datum,error_code,error_message,created_at,updated_at,is_closed,closure_error_m"
const CAMPOS_AZIMUTE = "memorial_type,planta_path,azimute_status,azimute_dados"

export const metadata: Metadata = { title: "Projeto — GeoMark" }

export default async function ProjetoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ etapa?: string }>
}) {
  const userId = await requireUser()
  const { id } = await params
  const { etapa } = await searchParams

  if (!isSupabaseConfigured()) {
    return <SetupNotice variables={["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]} />
  }

  if (!isSupabaseAdminConfigured()) {
    return <SetupNotice variables={["SUPABASE_SECRET_KEY"]} />
  }

  const podeExcluir = (await getMemorialPermissions(userId).catch(() => ({ canDeleteMemorials: false }))).canDeleteMemorials
  const nivelPlano = (await situacaoDoPlano(userId).catch(() => null))?.nivel ?? "gratis"
  const podeLaudo = nivelPlano === "max"
  const podeLaudoResumido = nivelPlano !== "gratis"
  const marca = nivelPlano === "gratis"
  const botoes = (nome: string, pdf: boolean, planta?: string | null) => (
    <>
      <ProjectActions projectId={id} name={nome} pdfHref={pdf ? `/api/projects/${id}/export/pdf` : null} plantaHref={planta} />
      {podeExcluir && <ProjectDeleteButton projectId={id} projectName={nome} redirectTo="/dashboard" />}
    </>
  )

  // RLS blocks direct reads of project_vertices; ownership is enforced by the user_id filter below.
  const supabase = createAdminClient()
  let { data: project, error: projectError } = await supabase
    .from("projects")
    .select(`${CAMPOS_BASE},${CAMPOS_AZIMUTE}`)
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle()

  // Banco sem as colunas do memorial por azimute (SQL 005b/008 pendentes): mostra como coordenadas.
  if (projectError && /memorial_type|planta_path|azimute_/.test(projectError.message)) {
    const legado = await supabase.from("projects").select(CAMPOS_BASE).eq("id", id).eq("user_id", userId).maybeSingle()
    project = legado.data ? { ...legado.data, memorial_type: "coordenadas", planta_path: null, azimute_status: null, azimute_dados: null } : null
    projectError = legado.error
  }

  if (projectError) {
    return (
      <DashboardCard>
        <div role="alert" className="flex items-start gap-3 rounded-2xl bg-red-500/10 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">Não foi possível carregar o projeto</p>
            <p className="mt-1 font-mono text-sm text-muted-foreground">{projectError.message}</p>
          </div>
        </div>
      </DashboardCard>
    )
  }

  if (!project) notFound()

  if (isStaleProcessing(project.status, project.updated_at)) {
    await createAdminClient()
      .from("projects")
      .update({ status: "error", error_code: "PROCESSAMENTO_EXPIRADO", error_message: STALE_PROCESSING_MESSAGE })
      .eq("id", project.id)
      .eq("user_id", userId)
      .eq("status", "processing")
      .lt("updated_at", staleProcessingCutoff())
    project.status = "error"
    project.error_message = STALE_PROCESSING_MESSAGE
  }

  const dadosSelo = azimuteDadosSchema.safeParse(project.azimute_dados).data
  const areaDeclaradaHa = dadosSelo?.cabecalho.areaHa ?? null
  const avisosLeitura = dadosSelo?.avisosLeitura ?? []

  // Cliente e matrícula (Max): consulta separada para não quebrar sem a migração 016.
  const pasta = podeLaudo ? (await supabase.from("projects").select("client_name,registration").eq("id", project.id).maybeSingle()).data : null

  // Proprietário e município para o KML (migração 020): consulta separada para não quebrar sem a coluna.
  const { data: imovelDb } = await supabase.from("projects").select("owner_name,municipality").eq("id", project.id).maybeSingle()
  const cabMunicipio = dadosSelo?.cabecalho.municipio
  const dadosImovel = {
    proprietario: imovelDb?.owner_name ?? "",
    municipio: imovelDb?.municipality ?? (cabMunicipio ? `${cabMunicipio}${dadosSelo?.cabecalho.uf ? `/${dadosSelo.cabecalho.uf}` : ""}` : ""),
  }

  if (project.memorial_type === "azimute") {
    const [memorialUrl, plantaUrl] = await Promise.all(
      [project.source_pdf_path, project.planta_path].map(async (path: string | null) => {
        if (!path) return null
        const { data } = await supabase.storage.from("memoriais").createSignedUrl(path, 3600)
        return data?.signedUrl ?? null
      }),
    )
    // Sem planta enviada: mostra a página 1 do próprio PDF do memorial (planta e memorial costumam vir juntos).
    const plantaUrlFinal = plantaUrl ?? (memorialUrl ? `${memorialUrl}#page=1` : null)
    const plantaDownload = project.planta_path
      ? ((await supabase.storage.from("memoriais").createSignedUrl(project.planta_path, 3600, { download: true })).data?.signedUrl ?? null)
      : null
    const dados = azimuteDadosSchema.safeParse(project.azimute_dados)
    const status = (AZIMUTE_STATUS as readonly string[]).includes(project.azimute_status) ? (project.azimute_status as AzimuteStatus) : "pendente"
    const pronto = project.status === "ready"
    const mostrarPronto = pronto && etapa !== "revisao" && etapa !== "ancora"
    const mostrarAncora = !mostrarPronto && dados.success && etapa !== "revisao" && (etapa === "ancora" || status === "revisado")

    let conteudo: ReactNode
    if (mostrarPronto) {
      const { data: linhas, error: erroVertices } = await supabase
        .from("project_vertices")
        .select("project_id,seq,code,lon_dms,lat_dms,lon_dec,lat_dec,altitude_m,vante_code,azimuth_dms,distance_m,confrontacao,easting,northing,edited")
        .eq("project_id", id)
        .order("seq", { ascending: true })
      conteudo = (
        <>
          {dados.success && <AzimuteResumo projectId={project.id} dados={dados.data} />}
          {erroVertices ? (
            <p role="alert" className="text-sm text-red-400">Não foi possível carregar os vértices: {erroVertices.message}</p>
          ) : (
            <ProjectView
              key={`${project.id}-${project.updated_at}-${project.status}-${project.datum}-${project.utm_zone}-${(linhas ?? []).length}-${(linhas ?? []).reduce((t, l) => t + Number(l.easting ?? 0) + Number(l.northing ?? 0), 0)}`}
              projectId={project.id}
              dadosImovel={dadosImovel}
              initialVertices={(linhas ?? []).map(linhaParaVertice)}
              initialZone={project.utm_zone}
              initialHemisphere={project.utm_hemisphere}
              initialDatum={project.datum}
              initialClosed={project.is_closed ?? null}
              initialClosureErrorM={project.closure_error_m === null ? null : Number(project.closure_error_m)}
              canExport
              podeLaudo={podeLaudo}
              podeLaudoResumido={podeLaudoResumido}
              marca={marca}
              areaDeclaradaHa={areaDeclaradaHa}
              avisosLeitura={avisosLeitura}
            />
          )}
        </>
      )
    } else if (mostrarAncora && dados.success) {
      conteudo = <AzimuteAncora key={JSON.stringify(dados.data.candidatas ?? [])} projectId={project.id} dados={dados.data} pronto={pronto} />
    } else {
      conteudo = (
        <AzimuteRevisao
          key={dados.success ? `${dados.data.lidoEm}-${project.azimute_status}` : "sem-dados"}
          projectId={project.id}
          initialStatus={status}
          initialDados={dados.success ? dados.data : null}
          memorialUrl={memorialUrl}
          plantaUrl={plantaUrlFinal}
          pronto={pronto}
        />
      )
    }

    return (
      <div className="space-y-6">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Projetos
        </Link>
        <PageHeader
          title={project.name}
          description={
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <StatusBadge status={project.status as ProjectStatus} label={statusLabels[project.status as ProjectStatus] ?? project.status} />
              <span>Memorial por azimute · criado em {formatDate(project.created_at)}</span>
            </span>
          }
          actions={botoes(project.name, Boolean(project.source_pdf_path), plantaDownload)}
        />
        {project.error_message && (
          <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">{project.error_message}</p>
        )}
        {dados.success && <AzimutePerguntas projectId={project.id} perguntas={dados.data.perguntas ?? []} />}
        {conteudo}
      </div>
    )
  }

  const { data: rows, error: verticesError } = await supabase
    .from("project_vertices")
    .select("project_id,seq,code,lon_dms,lat_dms,lon_dec,lat_dec,altitude_m,vante_code,azimuth_dms,distance_m,confrontacao,easting,northing,edited")
    .eq("project_id", id)
    .order("seq", { ascending: true })

  const vertices = (rows ?? []).map(linhaParaVertice)

  // Memorial com várias partes: o motor registra "partes" no diagnóstico (sem coluna nova no banco).
  let partes: { total: number; escolhida: number; todas: boolean } | null = null
  const { data: diag } = await supabase.from("projects").select("diagnostico").eq("id", id).eq("user_id", userId).maybeSingle()
  const eventos = (diag?.diagnostico as { eventos?: Array<{ etapa: string; dados?: { total?: number; escolhida?: number; todas?: unknown[] } }> } | null)?.eventos ?? []
  const ev = [...eventos].reverse().find((e) => e.etapa === "partes")
  if (ev?.dados?.total && ev.dados.total > 1) partes = { total: ev.dados.total, escolhida: ev.dados.escolhida ?? 1, todas: Array.isArray(ev.dados.todas) && ev.dados.todas.length === ev.dados.total }

  const ehPlanta = /planta do Sigef/i.test(project.error_message ?? "")
  const ehCroquiAprox = project.status === "ready" && project.error_code === CODIGO_CROQUI

  return (
    <div className="space-y-6">
      <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Projetos
      </Link>
      <PageHeader
          title={project.name}
          description={
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <StatusBadge status={project.status as ProjectStatus} label={statusLabels[project.status as ProjectStatus] ?? project.status} />
              <span>criado em {formatDate(project.created_at)}</span>
            </span>
          }
          actions={botoes(project.name, Boolean(project.source_pdf_path))}
        />
      {project.status === "processing" && <ProcessingRefresh />}
      {ehCroquiAprox && (
        <DashboardCard>
          <div role="status" className="flex items-start gap-3 rounded-2xl bg-amber-500/10 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
            <div>
              <p className="font-medium text-foreground">Croqui aproximado (não oficial)</p>
              <p className="mt-1 text-sm text-muted-foreground">{project.error_message}</p>
              <Link href="/dashboard/novo" className="mt-3 inline-flex items-center rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                Enviar o memorial do lote
              </Link>
            </div>
          </div>
        </DashboardCard>
      )}
      {!ehCroquiAprox && (project.error_message || verticesError) && (
        <DashboardCard>
          <div role="alert" className="flex items-start gap-3 rounded-2xl bg-amber-500/10 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
            <div>
              <p className="font-medium text-foreground">
                {verticesError ? "Não foi possível carregar os vértices" : ehPlanta ? "Este arquivo é uma planta, não um memorial" : "Não foi possível processar este memorial"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {verticesError ? `Erro do banco: ${verticesError.message}` : project.error_message}
              </p>
              {ehPlanta && (
                <Link href="/dashboard/novo" className="mt-3 inline-flex items-center rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                  Enviar o memorial do lote
                </Link>
              )}
              {!verticesError && !ehPlanta && (project.status === "error" || project.status === "draft") && (
                <RetryProjectButton projectId={project.id} />
              )}
            </div>
          </div>
        </DashboardCard>
      )}
      {podeLaudo && pasta && <ProjetoPasta projectId={project.id} cliente={pasta.client_name ?? ""} matricula={pasta.registration ?? ""} />}
      {partes && <ParteSeletor projectId={project.id} total={partes.total} escolhida={partes.escolhida} />}
      <ProjectView
        key={`${project.id}-${project.updated_at}-${project.status}-${project.datum}-${project.utm_zone}-${(rows ?? []).length}-${(rows ?? []).reduce((t, r) => t + Number(r.easting ?? 0) + Number(r.northing ?? 0), 0)}`}
        projectId={project.id}
        dadosImovel={dadosImovel}
        initialVertices={vertices}
        initialZone={project.utm_zone}
        initialHemisphere={project.utm_hemisphere}
        initialDatum={project.datum}
        initialClosed={project.is_closed ?? null}
        initialClosureErrorM={project.closure_error_m === null ? null : Number(project.closure_error_m)}
        canExport={project.status === "ready"}
        podeLaudo={podeLaudo}
        podeLaudoResumido={podeLaudoResumido}
        marca={marca}
        areaDeclaradaHa={areaDeclaradaHa}
        avisosLeitura={avisosLeitura}
        partes={partes}
      />
    </div>
  )
}
