import Link from "next/link"
import { AdminPage } from "@/components/admin/admin-page"
import { Forbidden } from "@/components/admin/forbidden"
import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ADMIN_PERMISSIONS, ForbiddenError, requirePermission } from "@/lib/admin-auth"
import { createAdminClient } from "@/lib/supabase/server"
import { formatDateTime } from "@/lib/format"
import type { EventoDiagnostico } from "@/lib/engine/diagnostico"

export const dynamic = "force-dynamic"

type Linha = { id: string; name: string; status: string; azimute_status: string | null; updated_at: string; diagnostico: { eventos?: EventoDiagnostico[] } | null }

export default async function AdminLeituras() {
  try {
    await requirePermission(ADMIN_PERMISSIONS.projectsRead)
  } catch (error) {
    if (error instanceof ForbiddenError) return <Forbidden />
    throw error
  }
  const { data, error } = await createAdminClient()
    .from("projects")
    .select("id,name,status,azimute_status,updated_at,diagnostico")
    .order("updated_at", { ascending: false })
    .limit(60)
  if (error) throw new Error("Falha ao carregar leituras.")
  const linhas = (data ?? []) as Linha[]

  return (
    <AdminPage title="Leituras" description="Últimas leituras de memorial: OCR usado, erros e onde parou. Clique para ver a linha do tempo.">
      <div>
        <Button asChild variant="outline" size="sm">
          <a href="/api/admin/leituras/relatorio"><Download /> Baixar relatório completo</a>
        </Button>
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <ul className="divide-y divide-border">
          {linhas.map((p) => {
            const ev = p.diagnostico?.eventos ?? []
            const ultimo = ev[ev.length - 1]
            const erros = ev.filter((e) => e.nivel === "erro").length
            return (
              <li key={p.id}>
                <Link href={`/admin/projetos/${p.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-accent/40">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{p.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{ultimo ? `${ultimo.etapa}: ${ultimo.mensagem}` : "Sem registro de leitura"}</span>
                  </span>
                  <Badge variant="outline">{p.azimute_status ?? p.status}</Badge>
                  {erros > 0 && <Badge variant="outline" className="border-destructive/50 text-destructive">{erros} erro(s)</Badge>}
                  <span className="text-xs text-muted-foreground">{formatDateTime(p.updated_at)}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </AdminPage>
  )
}
