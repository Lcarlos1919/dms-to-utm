import type { Metadata } from "next"
import Link from "next/link"
import { FolderOpen, Plus } from "lucide-react"
import { requireUser } from "@/lib/auth"
import { createServerClient } from "@/lib/supabase/server"
import { isSupabaseConfigured } from "@/lib/supabase/config"
import { getUsageStatus } from "@/lib/usage"
import { getMemorialPermissions } from "@/lib/profiles"
import { ProjectsTable, type ProjectRow } from "@/components/dashboard/projects-table"
import { StatTile } from "@/components/dashboard/stat-tile"
import CountUp from "@/components/react-bits/CountUp"
import AnimatedContent from "@/components/react-bits/AnimatedContent"
import { PageHeader } from "@/components/app-shell/page-header"
import { Button } from "@/components/ui/button"
import { SetupNotice } from "@/components/setup-notice"

export const metadata: Metadata = { title: "Projetos — GeoMarkBR" }

export default async function DashboardPage() {
  const userId = await requireUser()

  if (!isSupabaseConfigured()) {
    return (
      <div className="space-y-6">
        <PageHeader title="Projetos" />
        <SetupNotice variables={["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]} />
      </div>
    )
  }

  const supabase = createServerClient()
  const [projectResult, usage, permissions] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, status, area_m2, created_at, memorial_type, azimute_status")
      .order("created_at", { ascending: false }),
    getUsageStatus(userId),
    getMemorialPermissions(userId),
  ])

  let projects: ProjectRow[] = []
  let error = projectResult.error
  if (error && /memorial_type|azimute_status/i.test(error.message)) {
    const legacyProjectResult = await supabase
      .from("projects")
      .select("id, name, status, area_m2, created_at")
      .order("created_at", { ascending: false })
    error = legacyProjectResult.error
    projects = (legacyProjectResult.data ?? []).map((project) => ({ ...project, memorial_type: "coordenadas" })) as ProjectRow[]
  } else if (!error) {
    projects = (projectResult.data ?? []) as ProjectRow[]
  }

  // Cliente e matrícula (plano Max): consulta separada para não quebrar a lista sem a migração 016.
  if (projects.length > 0) {
    const { data: pastas } = await supabase.from("projects").select("id, client_name, registration")
    const porId = new Map((pastas ?? []).map((p) => [p.id, p]))
    projects = projects.map((p) => ({ ...p, client_name: porId.get(p.id)?.client_name ?? null, registration: porId.get(p.id)?.registration ?? null }))
  }

  const canStartProject = usage.canCreate
  // O card conta só o que foi convertido; erro, rascunho e processando aparecem à parte.
  const prontos = projects.filter((p) => p.status === "ready").length
  const outros = projects.length - prontos

  return (
    <div className="space-y-8">
      <PageHeader
        title="Projetos"
        description="Seus memoriais convertidos, prontos para baixar."
        actions={
          usage.canCreateMemorials ? (
          <Button asChild title={canStartProject ? undefined : "Você atingiu o limite do plano. Consulte as opções disponíveis."}>
            <Link href={canStartProject ? "/dashboard/novo" : "/dashboard/planos"}>
              <Plus aria-hidden="true" />
              {canStartProject ? "Novo projeto" : "Ver planos"}
            </Link>
          </Button>
        ) : (
          <span title="A criação de memoriais está bloqueada para esta conta. Contate o suporte para solicitar a liberação.">
            <Button disabled>
              <Plus aria-hidden="true" />
              Novo projeto
            </Button>
          </span>
          )
        }
      />

      <AnimatedContent><div className="grid grid-cols-1 gap-3 sm:max-w-xs">
        <StatTile icon={FolderOpen} label="Projetos prontos" hint={outros > 0 ? `${outros} com erro ou em andamento · ${projects.length} no total` : undefined}>
          <CountUp to={prontos} trigger="load" />
        </StatTile>
      </div></AnimatedContent>

      {error ? (
        <p role="alert" className="text-sm text-red-400">
          Não foi possível carregar os projetos: {error.message}
        </p>
      ) : (
        <ProjectsTable projects={projects} canDelete={permissions.canDeleteMemorials} />
      )}
    </div>
  )
}
