import Link from "next/link"
import { notFound } from "next/navigation"
import { AdminPage } from "@/components/admin/admin-page"
import { AdminProjectDownloads } from "@/components/admin/project-downloads"
import { Forbidden } from "@/components/admin/forbidden"
import { Badge } from "@/components/ui/badge"
import { DiagnosticoLeitura } from "@/components/admin/diagnostico-leitura"
import { ADMIN_PERMISSIONS, ForbiddenError, requirePermission } from "@/lib/admin-auth"
import { resolveAdminUserDirectory } from "@/lib/admin-user-directory"
import { formatArea, formatDate, statusLabels, type ProjectStatus } from "@/lib/format"
import { createAdminClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export default async function AdminProjectDetail({ params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(ADMIN_PERMISSIONS.projectsRead)
  } catch (error) {
    if (error instanceof ForbiddenError) return <Forbidden />
    throw error
  }

  const { id } = await params
  const admin = createAdminClient()
  const { data: projectBase, error } = await admin
    .from("projects")
    .select("id,user_id,name,status,memorial_type,original_filename,source_pdf_path,area_m2,perimeter_m,utm_zone,datum,error_code,error_message,created_at,updated_at")
    .eq("id", id)
    .maybeSingle()

  if (error) throw new Error("Falha ao carregar projeto.")
  if (!projectBase) notFound()
  // Lido à parte: se a migração 009 ainda não foi rodada, a página continua funcionando sem o diagnóstico.
  const { data: diagnosticoRow, error: diagnosticoError } = await admin
    .from("projects")
    .select("diagnostico")
    .eq("id", id)
    .maybeSingle()
  // Planta (projetos de azimute): coluna da migração 005b; se não existir, o botão de planta simplesmente não aparece.
  const { data: plantaRow, error: plantaError } = await admin
    .from("projects")
    .select("planta_path")
    .eq("id", id)
    .maybeSingle()
  const plantaPath = plantaError ? null : ((plantaRow as { planta_path?: string | null } | null)?.planta_path ?? null)
  const project = { ...projectBase, diagnostico: diagnosticoError ? null : (diagnosticoRow?.diagnostico ?? null) }

  const users = await resolveAdminUserDirectory([project.user_id])
  const user = users.get(project.user_id)
  const status = project.status as ProjectStatus

  return (
    <AdminPage title={project.name} description="Detalhes, processamento e arquivos do memorial.">
      <Link href="/admin/projetos" className="w-fit text-sm text-muted-foreground hover:text-foreground">Voltar aos projetos</Link>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumo do projeto">
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Status<strong className="mt-2 block"><Badge variant={status === "error" ? "destructive" : status === "ready" ? "secondary" : "outline"}>{statusLabels[status] ?? "Desconhecido"}</Badge></strong>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Usuário<strong className="mt-1 block text-foreground">{user?.fullName ?? "Sem nome"}</strong>
          <span className="mt-1 block text-xs text-muted-foreground">{user?.email ?? project.user_id}</span>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Área<strong className="mt-1 block text-foreground">{formatArea(project.area_m2)}</strong>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Criado em<strong className="mt-1 block text-foreground">{formatDate(project.created_at)}</strong>
          <span className="mt-1 block text-xs text-muted-foreground">Atualizado em {formatDate(project.updated_at)}</span>
        </div>
      </section>

      {project.error_code || project.error_message ? (
        <section className="rounded-xl border border-destructive/40 bg-destructive/10 p-4" aria-label="Erro de processamento">
          <h2 className="font-medium text-destructive">Erro de processamento</h2>
          {project.error_code && <p className="mt-2 font-mono text-xs text-destructive">{project.error_code}</p>}
          {project.error_message && <p className="mt-1 text-sm text-foreground/80">{project.error_message}</p>}
        </section>
      ) : null}

      <DiagnosticoLeitura
        projectId={project.id}
        status={project.status}
        projeto={{ id: project.id, name: project.name, user_id: project.user_id, status: project.status, memorial_type: project.memorial_type, error_code: project.error_code, error_message: project.error_message, updated_at: project.updated_at }}
        eventos={Array.isArray((project.diagnostico as { eventos?: unknown } | null)?.eventos) ? ((project.diagnostico as { eventos: never[] }).eventos) : []}
      />

      {project.diagnostico || project.error_code ? (
        <section className="rounded-xl border border-border bg-card p-4" aria-label="Diagnóstico técnico">
          <h2 className="font-medium text-foreground">Diagnóstico técnico</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Eventos do processamento, na ordem em que aconteceram. Copie o JSON para investigar a falha.
          </p>
          {project.diagnostico ? null : (
            <p className="mt-2 text-sm text-muted-foreground">
              Este projeto foi processado antes do diagnóstico existir (ou a migração 009 ainda não foi rodada).
            </p>
          )}
          <details className="mt-3" open>
            <summary className="cursor-pointer text-sm text-muted-foreground">JSON completo</summary>
            <pre data-lenis-prevent className="mt-2 max-h-[560px] overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
              {JSON.stringify(
                {
                  projectId: project.id,
                  status: project.status,
                  memorialType: project.memorial_type,
                  erro: project.error_code ? { codigo: project.error_code, mensagem: project.error_message } : null,
                  diagnostico: project.diagnostico ?? null,
                },
                null,
                2,
              )}
            </pre>
          </details>
        </section>
      ) : null}

      <dl className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Arquivo PDF original</dt>
          <dd className="mt-1 break-all text-sm text-foreground">{project.original_filename ?? "Não informado"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Sistema de coordenadas</dt>
          <dd className="mt-1 text-sm text-foreground">{project.datum ?? "—"} · UTM {project.utm_zone ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Perímetro</dt>
          <dd className="mt-1 text-sm text-foreground">{project.perimeter_m == null ? "—" : `${Number(project.perimeter_m).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} m`}</dd>
        </div>
      </dl>

      <AdminProjectDownloads
        projectId={project.id}
        hasPdf={Boolean(project.source_pdf_path)}
        hasPlanta={Boolean(plantaPath)}
        canExport={project.status === "ready"}
      />
    </AdminPage>
  )
}
