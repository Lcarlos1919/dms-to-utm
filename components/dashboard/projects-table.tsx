"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { FolderOpen, Search } from "lucide-react"
import { Stagger, StaggerItem } from "@/components/motion/reveal"
import { DashboardCard } from "@/components/dashboard/dashboard-card"
import { Badge } from "@/components/ui/badge"
import { StatusBadge } from "@/components/dashboard/status-badge"
import { formatArea, formatDate, statusLabels, type ProjectStatus } from "@/lib/format"

export type ProjectRow = {
  id: string
  name: string
  status: ProjectStatus
  area_m2: number | null
  created_at: string
  memorial_type?: string | null
  azimute_status?: string | null
}

/** Status mostrado na lista: memoriais por azimute dizem o que falta para ficarem prontos. */
function rotuloStatus(project: ProjectRow): string {
  if (project.memorial_type === "azimute" && project.status !== "ready" && project.status !== "processing") {
    if (project.azimute_status === "revisado") return "Falta o ponto de partida"
    if (project.azimute_status === "lido" || project.azimute_status === "erro_leitura") return "Revisar tabela"
    if (project.azimute_status === "pendente") return "Aguardando leitura"
  }
  return statusLabels[project.status] ?? project.status
}

const projectGrid = "sm:grid-cols-[minmax(0,2fr)_minmax(110px,1fr)_minmax(110px,1fr)_minmax(130px,1fr)]"

/** Busca sem acento e sem diferença de maiúsculas, pelo nome e pelo status. */
const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()

export function ProjectsTable({ projects }: { projects: ProjectRow[] }) {
  const [busca, setBusca] = useState("")
  const filtrados = useMemo(() => {
    const termo = normalizar(busca)
    if (!termo) return projects
    return projects.filter((p) => normalizar(`${p.name} ${rotuloStatus(p)}`).includes(termo))
  }, [projects, busca])

  if (projects.length === 0) {
    return (
      <DashboardCard>
        <div className="p-12 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/10 ring-1 ring-primary/25">
            <FolderOpen className="size-7 text-primary" aria-hidden="true" />
          </span>
          <p className="mt-3 font-medium text-zinc-300">Nenhum projeto ainda</p>
          <p className="mt-1 text-sm text-zinc-500">Envie seu primeiro memorial descritivo para começar.</p>
          <Link
            href="/dashboard/novo"
            className="mt-5 inline-flex min-h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-all hover:brightness-110 active:scale-[0.98]"
          >
            Enviar primeiro memorial
          </Link>
        </div>
      </DashboardCard>
    )
  }

  return (
    <div className="space-y-3">
      <label className="relative block">
        <span className="sr-only">Pesquisar memoriais</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Pesquisar memoriais pelo nome ou status"
          className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </label>

      {filtrados.length === 0 ? (
        <p className="px-1 py-6 text-center text-sm text-zinc-500">Nenhum memorial encontrado para “{busca}”.</p>
      ) : (
        <>
          <div className={`hidden grid-cols-4 gap-4 px-5 text-xs font-medium text-zinc-500 ${projectGrid} sm:grid`} aria-hidden="true">
            <span>Nome</span>
            <span>Status</span>
            <span>Área</span>
            <span>Criado em</span>
          </div>
          <Stagger key={filtrados.length} className="space-y-3" step={0.04}>
          {filtrados.map((project) => (
            <StaggerItem key={project.id}>
              <DashboardCard>
                <div className="group relative">
                  <Link
                    href={`/dashboard/projeto/${project.id}`}
                    aria-label={`Abrir projeto ${project.name}`}
                    className="absolute inset-0 z-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
                  />
                  <div className={`pointer-events-none relative z-10 grid grid-cols-2 gap-x-4 gap-y-3 p-4 sm:grid-cols-4 sm:items-center sm:gap-4 ${projectGrid}`}>
                    <div className="col-span-2 min-w-0 sm:col-span-1">
                      <span className="mb-1 block text-xs text-zinc-500 sm:hidden">Nome</span>
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium text-zinc-100 transition-colors group-hover:text-primary">{project.name}</span>
                        {project.memorial_type === "azimute" && <Badge variant="outline" className="shrink-0">Azimute</Badge>}
                      </div>
                    </div>
                    <div>
                      <span className="mb-1 block text-xs text-zinc-500 sm:hidden">Status</span>
                      <StatusBadge status={project.status} label={rotuloStatus(project)} pendente={rotuloStatus(project) !== (statusLabels[project.status] ?? project.status)} />
                    </div>
                    <div>
                      <span className="mb-1 block text-xs text-zinc-500 sm:hidden">Área</span>
                      <p className="text-sm text-zinc-400">{formatArea(project.area_m2)}</p>
                    </div>
                    <div>
                      <span className="mb-1 block text-xs text-zinc-500 sm:hidden">Criado em</span>
                      <p className="text-sm text-zinc-400">{formatDate(project.created_at)}</p>
                    </div>
                  </div>
                </div>
              </DashboardCard>
            </StaggerItem>
          ))}
          </Stagger>
        </>
      )}
    </div>
  )
}
