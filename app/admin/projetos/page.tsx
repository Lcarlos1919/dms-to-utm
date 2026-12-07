import Link from "next/link"
import { clerkClient } from "@clerk/nextjs/server"
import { AdminPage } from "@/components/admin/admin-page"
import { AdminProjectDeleteButton } from "@/components/admin/project-delete-button"
import { AdminProjectReprocessButton } from "@/components/admin/project-reprocess-button"
import { Badge } from "@/components/ui/badge"
import { AdminCell, AdminDataTable, AdminFilters, AdminSection, FilterField, FilterSelect, FilterSubmit, StatusPill } from "@/components/admin/admin-ui"
import { AdminLinkRow } from "@/components/admin/linha-clicavel"
import { ReprocessPendingButton } from "@/components/admin/reprocess-pending-button"
import { Forbidden } from "@/components/admin/forbidden"
import { ADMIN_PERMISSIONS, ForbiddenError, requirePermission } from "@/lib/admin-auth"
import { resolveAdminUserDirectory } from "@/lib/admin-user-directory"
import { formatArea, formatDate, statusLabels, type ProjectStatus } from "@/lib/format"
import { createAdminClient } from "@/lib/supabase/server"

type SearchParams = Promise<{ status?: string | string[]; user?: string | string[] }>
type AdminProjectRow = {
  id: string
  user_id: string
  name: string
  status: string
  area_m2: number | null
  error_code: string | null
  error_message: string | null
  created_at: string
  memorial_type?: string | null
}

const projectStatuses: ProjectStatus[] = ["draft", "processing", "ready", "error"]

export default async function AdminProjectsPage({ searchParams }: { searchParams: SearchParams }) {
  let access
  try {
    access = await requirePermission(ADMIN_PERMISSIONS.projectsRead)
  } catch (error) {
    if (error instanceof ForbiddenError) return <Forbidden />
    throw error
  }

  const params = await searchParams
  const rawStatus = Array.isArray(params.status) ? params.status[0] : params.status
  const rawUser = Array.isArray(params.user) ? params.user[0] : params.user
  const status = projectStatuses.includes(rawStatus as ProjectStatus) ? rawStatus as ProjectStatus : "all"
  const userSearch = rawUser?.trim().slice(0, 120) ?? ""
  const supabase = createAdminClient()
  let userIds: string[] | undefined

  if (userSearch) {
    if (/^user_[a-zA-Z0-9]+$/.test(userSearch)) {
      userIds = [userSearch]
    } else {
      const clerk = await clerkClient()
      const [clerkResult, profileResult] = await Promise.all([
        clerk.users.getUserList({ query: userSearch, limit: 100 }),
        userSearch.includes("@")
          ? supabase
              .from("profiles")
              .select("user_id")
              .ilike("email", `%${userSearch.replace(/[\\%_]/g, (character) => `\\${character}`)}%`)
              .limit(100)
          : Promise.resolve({ data: [], error: null }),
      ])
      if (profileResult.error) throw new Error("Falha ao localizar usuários dos projetos.")
      userIds = [...new Set([
        ...clerkResult.data.map((user) => user.id),
        ...(profileResult.data ?? []).map((profile) => profile.user_id),
      ])]
    }
  }

  const buildProjectsQuery = () => {
    let query = supabase
      .from("projects")
      .select("id,user_id,name,status,area_m2,error_code,error_message,created_at,memorial_type")
      .order("created_at", { ascending: false })
      .limit(100)

    if (status !== "all") query = query.eq("status", status)
    if (userIds?.length) query = query.in("user_id", userIds)
    return query
  }
  const buildLegacyProjectsQuery = () => {
    let query = supabase
      .from("projects")
      .select("id,user_id,name,status,area_m2,error_code,error_message,created_at")
      .order("created_at", { ascending: false })
      .limit(100)

    if (status !== "all") query = query.eq("status", status)
    if (userIds?.length) query = query.in("user_id", userIds)
    return query
  }

  let rows: AdminProjectRow[] = []
  if (userIds?.length !== 0) {
    const result = await buildProjectsQuery()
    if (result.error?.message.toLowerCase().includes("memorial_type")) {
      const legacyResult = await buildLegacyProjectsQuery()
      if (legacyResult.error) throw new Error("Falha ao carregar projetos.")
      rows = (legacyResult.data ?? []).map((project) => ({ ...project, memorial_type: "coordenadas" })) as AdminProjectRow[]
    } else {
      if (result.error) throw new Error("Falha ao carregar projetos.")
      rows = (result.data ?? []).map((project) => ({ ...project, memorial_type: project.memorial_type ?? "coordenadas" })) as AdminProjectRow[]
    }
  }
  const users = await resolveAdminUserDirectory(rows.map((project) => project.user_id))
  const canManage = access.permissions.includes(ADMIN_PERMISSIONS.projectsManage)
  const canDelete = access.permissions.includes(ADMIN_PERMISSIONS.projectsDelete)
  const showActions = canManage || canDelete
  const { count: pendentes } = canManage
    ? await supabase.from("projects").select("id", { count: "exact", head: true }).in("status", ["draft", "error"]).not("source_pdf_path", "is", null)
    : { count: 0 }

  const tomDe = (s: string) => (s === "error" ? "erro" : s === "ready" ? "ok" : s === "processing" ? "info" : "neutro") as "erro" | "ok" | "info" | "neutro"
  const headers = ["Projeto", "Tipo", "Usuário", "Status", "Área", "Erro", "Criado em", ...(showActions ? ["Ações"] : [])]

  return (
    <AdminPage title="Projetos" description="Memoriais enviados à plataforma, erros e ações de suporte.">
      {canManage && (
        <AdminSection
          title="Memoriais sem processar"
          description={`${pendentes ?? 0} projeto(s) em rascunho ou com erro. A leitura foi melhorada: reprocesse sem pedir novo upload. O sistema também faz isso sozinho toda manhã; projetos já revisados pelo usuário são preservados.`}
        >
          <ReprocessPendingButton pendentes={pendentes ?? 0} />
        </AdminSection>
      )}

      <AdminFilters action="/admin/projetos">
        <FilterSelect label="Status" name="status" defaultValue={status}>
          <option value="all">Todos os status</option>
          {projectStatuses.map((projectStatus) => <option key={projectStatus} value={projectStatus}>{statusLabels[projectStatus]}</option>)}
        </FilterSelect>
        <FilterField label="Usuário (e-mail ou ID)" type="search" name="user" defaultValue={userSearch} maxLength={120} placeholder="nome@dominio.com" className="min-w-64" />
        <FilterSubmit />
      </AdminFilters>

      <AdminDataTable caption="Projetos enviados à plataforma" headers={headers} empty={rows.length === 0}>
        {rows.map((project) => {
          const identity = users.get(project.user_id)
          const projectStatus = project.status as ProjectStatus
          return (
            <AdminLinkRow key={project.id} href={`/admin/projetos/${project.id}`}>
              <AdminCell className="pl-4">
                <div className="flex items-center gap-2">
                  <Link href={`/admin/projetos/${project.id}`} className="font-medium text-foreground hover:underline">{project.name}</Link>
                </div>
              </AdminCell>
              <AdminCell><Badge variant="outline">{project.memorial_type === "azimute" ? "Azimute" : "Coordenadas"}</Badge></AdminCell>
              <AdminCell>
                <p className="text-foreground">{identity?.fullName ?? "Sem nome"}</p>
                <p className="text-xs text-muted-foreground">{identity?.email ?? "E-mail indisponível"}</p>
              </AdminCell>
              <AdminCell><StatusPill tom={tomDe(projectStatus)}>{statusLabels[projectStatus] ?? "Desconhecido"}</StatusPill></AdminCell>
              <AdminCell className="text-muted-foreground">{formatArea(project.area_m2)}</AdminCell>
              <AdminCell className="max-w-64 whitespace-normal">
                {project.error_code || project.error_message ? (
                  <div title={project.error_message ?? undefined}>
                    <p className="font-mono text-xs text-destructive">{project.error_code ?? "ERRO"}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{project.error_message ?? "Mensagem indisponível."}</p>
                  </div>
                ) : <span className="text-muted-foreground">—</span>}
              </AdminCell>
              <AdminCell className="text-muted-foreground">{formatDate(project.created_at)}</AdminCell>
              {showActions && (
                <AdminCell>
                  <div className="flex flex-col items-start gap-2">
                    {canManage && (projectStatus === "error" || projectStatus === "draft") && <AdminProjectReprocessButton projectId={project.id} projectName={project.name} />}
                    {canDelete && <AdminProjectDeleteButton projectId={project.id} projectName={project.name} />}
                  </div>
                </AdminCell>
              )}
            </AdminLinkRow>
          )
        })}
      </AdminDataTable>
    </AdminPage>
  )
}
