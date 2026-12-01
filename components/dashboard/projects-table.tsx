"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { FolderOpen, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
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
          placeholder="Pesquisar memoriais pelo nome ou status"
          className="pl-9"
        />
      </div>

      <Card className="py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Nome</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Área</TableHead>
              <TableHead className="hidden pr-4 md:table-cell">Criado em</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtrados.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Nenhum memorial encontrado para “{busca}”.</TableCell>
              </TableRow>
            ) : (
              filtrados.map((project) => {
                const rotulo = rotuloStatus(project)
                return (
                  <TableRow key={project.id} className="relative">
                    <TableCell className="pl-4">
                      <div className="flex min-w-0 items-center gap-2">
                        <Link href={`/dashboard/projeto/${project.id}`} className="truncate font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset">
                          {project.name}
                        </Link>
                        {project.memorial_type === "azimute" && <Badge variant="outline" className="shrink-0">Azimute</Badge>}
                      </div>
                    </TableCell>
                    <TableCell><StatusBadge status={project.status} label={rotulo} pendente={rotulo !== (statusLabels[project.status] ?? project.status)} /></TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">{formatArea(project.area_m2)}</TableCell>
                    <TableCell className="hidden pr-4 text-muted-foreground md:table-cell">{formatDate(project.created_at)}</TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  )
}
