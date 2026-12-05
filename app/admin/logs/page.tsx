import Link from "next/link"
import { AdminPage, AdminTable } from "@/components/admin/admin-page"
import { AdminFilters, FilterField, FilterSubmit } from "@/components/admin/admin-ui"
import { Button } from "@/components/ui/button"
import { Forbidden } from "@/components/admin/forbidden"
import { ADMIN_PERMISSIONS, ForbiddenError, requirePermission } from "@/lib/admin-auth"
import { createAdminClient } from "@/lib/supabase/server"
import { formatDateTime } from "@/lib/format"

type SearchParams = Promise<{ actor?: string | string[]; action?: string | string[] }>

export default async function AdminLogsPage({ searchParams }: { searchParams: SearchParams }) {
  try {
    await requirePermission(ADMIN_PERMISSIONS.auditRead)
  } catch (error) {
    if (error instanceof ForbiddenError) return <Forbidden />
    throw error
  }

  const params = await searchParams
  const rawActor = Array.isArray(params.actor) ? params.actor[0] : params.actor
  const rawAction = Array.isArray(params.action) ? params.action[0] : params.action
  const actor = rawActor?.trim().slice(0, 120) ?? ""
  const action = rawAction?.trim().slice(0, 120) ?? ""
  let query = createAdminClient()
    .from("admin_audit_log")
    .select("actor_id,target_user_id,action,created_at")
    .order("created_at", { ascending: false })
    .limit(100)

  if (actor) query = query.ilike("actor_id", `%${actor}%`)
  if (action) query = query.ilike("action", `%${action}%`)

  const { data, error } = await query
  if (error) throw new Error("Falha ao carregar auditoria administrativa")

  const exportParams = new URLSearchParams()
  if (actor) exportParams.set("actor", actor)
  if (action) exportParams.set("action", action)
  const exportQuery = exportParams.toString()

  return (
    <AdminPage title="Logs de auditoria" description="Ações administrativas, com filtros e exportação CSV.">
      <AdminFilters action="/admin/logs">
        <FilterField label="Ator (ID)" name="actor" defaultValue={actor} maxLength={120} />
        <FilterField label="Ação" name="action" defaultValue={action} maxLength={120} />
        <FilterSubmit />
        <Button asChild variant="outline">
          <Link href={`/api/admin/logs${exportQuery ? `?${exportQuery}` : ""}`}>Exportar CSV</Link>
        </Button>
      </AdminFilters>

      <AdminTable
        headers={["Ator", "Alvo", "Ação", "Data"]}
        rows={(data ?? []).map((log) => [
          log.actor_id,
          log.target_user_id ?? "—",
          log.action,
          formatDateTime(log.created_at),
        ])}
      />
    </AdminPage>
  )
}
