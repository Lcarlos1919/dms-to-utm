"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { ChevronRight, FolderOpen, Search } from "lucide-react"
import { Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { Checkbox } from "@/components/ui/checkbox"
import { useConfirm } from "@/components/ui/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ProjectDeleteButton } from "@/components/dashboard/project-delete-button"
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
  client_name?: string | null
  registration?: string | null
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

/** Busca sem acento e sem diferença de maiúsculas, pelo nome e pelo status. */
const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()

export function ProjectsTable({ projects, canDelete = false }: { projects: ProjectRow[]; canDelete?: boolean }) {
  const [busca, setBusca] = useState("")
  const [cliente, setCliente] = useState("")
  const router = useRouter()
  const { confirm, dialog } = useConfirm()
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const [excluindo, setExcluindo] = useState(false)
  const [erroLote, setErroLote] = useState("")
  const clientes = useMemo(() => [...new Set(projects.map((p) => p.client_name).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "pt-BR")), [projects])
  const filtrados = useMemo(() => {
    const termo = normalizar(busca)
    return projects.filter((p) => (!cliente || p.client_name === cliente) && (!termo || normalizar(`${p.name} ${rotuloStatus(p)} ${p.client_name ?? ""} ${p.registration ?? ""}`).includes(termo)))
  }, [projects, busca, cliente])

  const idsVisiveis = filtrados.map((p) => p.id)
  const todosMarcados = idsVisiveis.length > 0 && idsVisiveis.every((id) => marcados.has(id))
  const alternar = (id: string, on: boolean) => setMarcados((prev) => { const n = new Set(prev); if (on) n.add(id); else n.delete(id); return n })
  const alternarTodos = (on: boolean) => setMarcados((prev) => { const n = new Set(prev); idsVisiveis.forEach((id) => (on ? n.add(id) : n.delete(id))); return n })

  async function excluirMarcados() {
    const ids = [...marcados]
    if (!(await confirm({ title: `Excluir ${ids.length} ${ids.length === 1 ? "projeto" : "projetos"}?`, description: "Os projetos e os arquivos enviados serão removidos. Essa ação não pode ser desfeita.", confirmLabel: "Excluir", destructive: true }))) return
    setExcluindo(true)
    setErroLote("")
    const falhas: string[] = []
    for (const id of ids) {
      try {
        const r = await fetch(`/api/projetos/${id}`, { method: "DELETE" })
        if (!r.ok) falhas.push(id)
      } catch {
        falhas.push(id)
      }
    }
    setMarcados(new Set(falhas))
    if (falhas.length) setErroLote(`Não foi possível excluir ${falhas.length} de ${ids.length} projetos.`)
    setExcluindo(false)
    router.refresh()
  }

  if (projects.length === 0) {
    return (
      <Card>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon"><FolderOpen aria-hidden="true" /></EmptyMedia>
            <EmptyTitle>Nenhum projeto ainda</EmptyTitle>
            <EmptyDescription>Envie seu primeiro memorial descritivo para receber a planilha, o DXF e o KML.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild><Link href="/dashboard/novo">Enviar primeiro memorial</Link></Button>
          </EmptyContent>
        </Empty>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          aria-label="Pesquisar memoriais"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Pesquisar pelo nome, status, cliente ou matrícula"
          className="pl-9"
        />
      </div>
      {clientes.length > 0 && (
        <select aria-label="Filtrar por cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} className="h-9 rounded-md border border-border bg-card px-3 text-sm">
          <option value="">Todos os clientes</option>
          {clientes.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      )}

      {canDelete && filtrados.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <Checkbox checked={todosMarcados} onCheckedChange={(v) => alternarTodos(v === true)} aria-label="Selecionar todos os projetos" />
            Selecionar todos
          </label>
          {marcados.size > 0 && (
            <Button type="button" variant="destructive" size="sm" onClick={excluirMarcados} disabled={excluindo} aria-busy={excluindo}>
              <Trash2 aria-hidden="true" />
              {excluindo ? "Excluindo…" : `Excluir ${marcados.size} ${marcados.size === 1 ? "selecionado" : "selecionados"}`}
            </Button>
          )}
          {erroLote && <span role="alert" className="text-xs text-red-400">{erroLote}</span>}
        </div>
      )}
      {filtrados.length === 0 ? (
        <Card><p className="py-8 text-center text-muted-foreground">Nenhum memorial encontrado para “{busca}”.</p></Card>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {filtrados.map((project) => {
            const rotulo = rotuloStatus(project)
            return (
              <li key={project.id} className="flex items-center gap-2">
                {canDelete && <Checkbox checked={marcados.has(project.id)} onCheckedChange={(v) => alternar(project.id, v === true)} aria-label={`Selecionar ${project.name}`} />}
                <Link
                  href={`/dashboard/projeto/${project.id}`}
                  className="group flex min-w-0 flex-1 items-center gap-4 rounded-xl border border-border bg-card px-4 py-3.5 outline-none transition-[transform,border-color,background-color,box-shadow] duration-200 ease-out hover:-translate-y-px hover:border-primary/40 hover:bg-accent/40 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.995] motion-reduce:transition-colors motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="truncate font-medium">{project.name}</span>
                    {(project.client_name || project.registration) && (
                      <span className="hidden truncate text-xs text-muted-foreground lg:inline">{[project.client_name, project.registration && `mat. ${project.registration}`].filter(Boolean).join(" · ")}</span>
                    )}
                    {project.memorial_type === "azimute" && <Badge variant="outline" className="shrink-0">Azimute</Badge>}
                  </div>
                  <StatusBadge status={project.status} label={rotulo} pendente={rotulo !== (statusLabels[project.status] ?? project.status)} />
                  <span className="hidden w-28 text-right text-sm text-muted-foreground sm:block">{formatArea(project.area_m2)}</span>
                  <span className="hidden w-24 text-right text-sm text-muted-foreground md:block">{formatDate(project.created_at)}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" aria-hidden="true" />
                </Link>
                {canDelete && <ProjectDeleteButton projectId={project.id} projectName={project.name} compacto />}
              </li>
            )
          })}
        </ul>
      )}
      {dialog}
    </div>
  )
}
