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
import { CountUp } from "@/components/motion/count-up"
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
          <Link
            href={canStartProject ? "/dashboard/novo" : "/dashboard/planos"}
            title={canStartProject ? undefined : "Você atingiu o limite mensal do plano. Consulte as opções disponíveis."}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_0_24px_-6px] shadow-primary/60 transition-all hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {canStartProject ? "Novo projeto" : "Ver planos"}
          </Link>
        ) : (
          <span title="A criação de memoriais está bloqueada para esta conta. Contate o suporte para solicitar a liberação.">
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo projeto
            </button>
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={FolderOpen} label="Projetos"><CountUp value={projects.length} /></StatTile>
        <StatTile icon={CheckCircle2} label="Prontos" tone="ok" hint="Planilha, DXF e KML"><CountUp value={prontos} /></StatTile>
        <StatTile icon={Loader2} label="Em processamento" tone="info"><CountUp value={emProcesso} /></StatTile>
        <StatTile icon={Ruler} label="Área total" hint="somando os projetos"><CountUp value={hectares} decimals={2} /> <span className="text-sm font-normal text-zinc-400">ha</span></StatTile>
      </div>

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
