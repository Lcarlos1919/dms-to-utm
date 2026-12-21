import { ADMIN_PERMISSIONS, requireStaffApiPermission } from "@/lib/admin-auth"
import { jsonError } from "@/lib/admin"
import { createAdminClient } from "@/lib/supabase/server"
import { relatorioCompleto, type EventoRelatorio } from "@/lib/relatorio-diagnostico"

export const dynamic = "force-dynamic"

export async function GET() {
  const authorization = await requireStaffApiPermission(ADMIN_PERMISSIONS.projectsRead)
  if (!authorization.ok) return authorization.response

  const { data, error } = await createAdminClient()
    .from("projects")
    .select("id,name,user_id,status,memorial_type,error_code,error_message,updated_at,diagnostico")
    .order("updated_at", { ascending: false })
    .limit(200)
  if (error) return jsonError("Não foi possível gerar o relatório", 500)

  const texto = relatorioCompleto(
    (data ?? []).map((p) => ({
      ...p,
      eventos: ((p.diagnostico as { eventos?: EventoRelatorio[] } | null)?.eventos ?? []),
    })),
    "Relatório completo de leituras GEOMARKBR (últimos 200 projetos)",
  )
  return new Response(`﻿${texto}`, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "content-disposition": 'attachment; filename="vertix-relatorio-leituras.txt"',
      "cache-control": "no-store",
    },
  })
}
