import type { Metadata } from "next"
import Link from "next/link"
import { CheckCircle2, FolderOpen, Loader2, Plus, Ruler } from "lucide-react"
import { requireUser } from "@/lib/auth"
import { createServerClient } from "@/lib/supabase/server"
import { isSupabaseConfigured } from "@/lib/supabase/config"
import { getUsageStatus } from "@/lib/usage"
import { UsageCard } from "@/components/dashboard/usage-card"
import { ProjectsTable, type ProjectRow } from "@/components/dashboard/projects-table"
import { StatTile } from "@/components/dashboard/stat-tile"
import CountUp from "@/components/react-bits/CountUp"
import AnimatedContent from "@/components/react-bits/AnimatedContent"
import { Button } from "@/components/ui/button"
import { SetupNotice } from "@/components/setup-notice"

export const metadata: Metadata = { title: "Projetos — Vertix" }

export default async function DashboardPage() {
  const userId = await requireUser()

  if (!isSupabaseConfigured()) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-semibold text-zinc-100">Projetos</h1>
        <SetupNotice variables={["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]} />
      </div>
    )
  }

  const supabase = createServerClient()
  const [projectResult, usage] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, status, area_m2, created_at, memorial_type, azimute_status")
      .order("created_at", { ascending: false }),
    getUsageStatus(userId),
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

  const canStartProject = usage.canCreate
  const prontos = projects.filter((p) => p.status === "ready").length
  const emProcesso = projects.filter((p) => p.status === "processing").length
  const hectares = projects.reduce((soma, p) => soma + (Number(p.area_m2) || 0), 0) / 10_000

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-zinc-50">Projetos</h1>
          <p className="mt-1 text-sm text-zinc-400">Seus memoriais convertidos, prontos para baixar.</p>
        </div>
        {usage.canCreateMemorials ? (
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
        )}
      </div>

      <AnimatedContent><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={FolderOpen} label="Projetos"><CountUp to={projects.length} trigger="load" /></StatTile>
        <StatTile icon={CheckCircle2} label="Prontos" hint="Planilha, DXF e KML"><CountUp to={prontos} trigger="load" /></StatTile>
        <StatTile icon={Loader2} label="Em processamento"><CountUp to={emProcesso} trigger="load" /></StatTile>
        <StatTile icon={Ruler} label="Área total" hint="somando os projetos"><CountUp to={hectares} decimals={2} decimalSeparator="," separator="." trigger="load" /> <span className="text-sm font-normal text-zinc-400">ha</span></StatTile>
      </div></AnimatedContent>

      <UsageCard usage={usage} />

      {error ? (
        <p role="alert" className="text-sm text-red-400">
          Não foi possível carregar os projetos: {error.message}
        </p>
      ) : (
        <ProjectsTable projects={projects} />
      )}
    </div>
  )
}
