import { revalidatePath } from "next/cache"
import { z } from "zod"
import { ADMIN_PERMISSIONS, requireStaffApiPermission } from "@/lib/admin-auth"
import { jsonError } from "@/lib/admin"
import { writeAdminAuditLog } from "@/lib/audit"
import { processMemorial } from "@/lib/engine"
import { excluirProjetoCompletoComoAdmin } from "@/lib/projects/delete-project"
import { createAdminClient } from "@/lib/supabase/server"
import { reprocessarPendentes } from "@/lib/projects/reprocessar-pendentes"

export const runtime = "nodejs"
export const maxDuration = 60

const projectIdSchema = z.object({ id: z.string().uuid() })
const loteSchema = z.object({ acao: z.literal("reprocessar_pendentes") })

export async function GET() {
  const authorization = await requireStaffApiPermission(ADMIN_PERMISSIONS.projectsRead)
  if (!authorization.ok) return authorization.response

  const { data, error } = await createAdminClient()
    .from("projects")
    .select("id,user_id,name,status,area_m2,error_code,error_message,created_at,updated_at")
    .order("created_at", { ascending: false })

  if (error) return jsonError("Não foi possível carregar projetos", 500)
  return Response.json({ ok: true, data })
}

export async function POST(request: Request) {
  const authorization = await requireStaffApiPermission(ADMIN_PERMISSIONS.projectsManage)
  if (!authorization.ok) return authorization.response
  const access = authorization.context

  const corpo = await request.json().catch(() => null)
  if (loteSchema.safeParse(corpo).success) {
    // Reprocessa em lote os memoriais que ficaram sem processar ou incompletos (sem novo upload). Cada clique faz um lote.
    try {
      const resultado = await reprocessarPendentes({ limite: 6, tempoMs: 45_000, forcar: true })
      await writeAdminAuditLog({ actorId: access.userId, targetUserId: access.userId, action: "project.reprocess_batch", metadata: { ...resultado } })
      revalidatePath("/admin/projetos")
      revalidatePath("/dashboard")
      return Response.json({ ok: true, ...resultado })
    } catch {
      return jsonError("Não foi possível reprocessar os projetos pendentes", 500)
    }
  }

  const parsed = projectIdSchema.safeParse(corpo)
  if (!parsed.success) return jsonError("ID de projeto inválido")

  const supabase = createAdminClient()
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("id,user_id,status")
    .eq("id", parsed.data.id)
    .maybeSingle()

  if (projectError) return jsonError("Não foi possível carregar projeto", 500)
  if (!project) return jsonError("Projeto não encontrado", 404)
  if (!["error", "draft"].includes(project.status)) return jsonError("Somente projetos com erro ou ainda não processados podem ser reprocessados", 409)

  await writeAdminAuditLog({
    actorId: access.userId,
    targetUserId: project.user_id,
    action: "project.reprocess_started",
    metadata: { projectId: project.id },
  })

  const result = await processMemorial(project.id, project.user_id)
  if (!result.ok) {
    await writeAdminAuditLog({
      actorId: access.userId,
      targetUserId: project.user_id,
      action: "project.reprocess_failed",
      metadata: { projectId: project.id, errorCode: result.error },
    })
    return jsonError(result.message, result.status)
  }

  await writeAdminAuditLog({
    actorId: access.userId,
    targetUserId: project.user_id,
    action: "project.reprocessed",
    metadata: { projectId: project.id },
  })
  revalidatePath("/admin/projetos")
  revalidatePath(`/admin/projetos/${project.id}`)

  return Response.json({ ok: true })
}

export async function DELETE(request: Request) {
  const authorization = await requireStaffApiPermission(ADMIN_PERMISSIONS.projectsDelete)
  if (!authorization.ok) return authorization.response
  const access = authorization.context

  const parsed = projectIdSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return jsonError("ID de projeto inválido")

  const supabase = createAdminClient()
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("id,user_id")
    .eq("id", parsed.data.id)
    .maybeSingle()

  if (projectError) return jsonError("Não foi possível carregar projeto", 500)
  if (!project) return jsonError("Projeto não encontrado", 404)

  try {
    const result = await excluirProjetoCompletoComoAdmin(project.id, project.user_id)
    if (!result.ok) return jsonError("Projeto não encontrado", 404)
  } catch {
    return jsonError("Não foi possível excluir projeto e arquivos associados", 500)
  }

  await writeAdminAuditLog({
    actorId: access.userId,
    targetUserId: project.user_id,
    action: "project.deleted",
    metadata: { projectId: project.id },
  })
  revalidatePath("/admin/projetos")
  revalidatePath(`/admin/projetos/${project.id}`)
  revalidatePath("/dashboard")
  revalidatePath("/dashboard/planos")

  return Response.json({ ok: true })
}
