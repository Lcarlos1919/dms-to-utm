import { createAdminClient } from "@/lib/supabase/server"
import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { escritorioAtivo, minhaSala, registrarEvento } from "@/lib/escritorio/servidor"
import { limparClientes } from "@/lib/escritorio/permissoes"
import { z } from "zod"

export const runtime = "nodejs"
const schema = z.object({
  aprovar: z.boolean().optional(),
  can_edit: z.boolean().optional(),
  can_export: z.boolean().optional(),
  can_laudo: z.boolean().optional(),
  can_delete: z.boolean().optional(),
  clientes: z.array(z.string().max(120)).max(100).nullable().optional(),
})

async function doDono(userId: string, id: string) {
  const atual = await minhaSala(userId)
  if (!atual || atual.membro.role !== "owner" || atual.membro.status !== "active") return null
  const { data: alvo } = await createAdminClient().from("org_members").select("id,org_id,user_id,role,status").eq("id", id).eq("org_id", atual.sala.id).maybeSingle()
  return alvo ? { sala: atual.sala, alvo } : null
}

/** Dono aprova entrada e ajusta o que cada pessoa pode fazer (o dono não é alterado). */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!escritorioAtivo()) return erroApi(404, "RECURSO_INDISPONIVEL", "Recurso ainda não disponível.")
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const ctx = await doDono(userId, (await params).id)
  if (!ctx) return erroApi(404, "NAO_ENCONTRADO", "Membro não encontrado.")
  if (ctx.alvo.role === "owner") return erroApi(403, "PERMISSAO_NEGADA", "O dono não pode ser alterado.")
  const body = schema.safeParse(await request.json().catch(() => null))
  if (!body.success) return erroApi(400, "ENTRADA_INVALIDA", "Dados inválidos.")
  const { aprovar, clientes, ...flags } = body.data
  const update: Record<string, unknown> = { ...flags, updated_at: new Date().toISOString() }
  if (clientes !== undefined) update.clients = limparClientes(clientes)
  if (aprovar && ctx.alvo.status === "pending") update.status = "active"
  const { error } = await createAdminClient().from("org_members").update(update).eq("id", ctx.alvo.id)
  if (error) return erroApi(500, "ERRO_BANCO", "Não foi possível salvar.")
  await registrarEvento(ctx.sala.id, userId, aprovar ? "membro.aprovado" : "membro.permissoes", null, { membro: ctx.alvo.id })
  return Response.json({ ok: true })
}

/** Remove na hora: o acesso é checado a cada requisição, então a revogação vale já. Projetos ficam na sala. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!escritorioAtivo()) return erroApi(404, "RECURSO_INDISPONIVEL", "Recurso ainda não disponível.")
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const id = (await params).id
  let ctx = await doDono(userId, id)
  if (!ctx) {
    // Qualquer membro pode sair da sala (não o dono).
    const atual = await minhaSala(userId)
    if (!atual || atual.membro.id !== id || atual.membro.role === "owner") return erroApi(404, "NAO_ENCONTRADO", "Membro não encontrado.")
    ctx = { sala: atual.sala, alvo: { ...atual.membro } } as never
  }
  if (ctx!.alvo.role === "owner") return erroApi(403, "PERMISSAO_NEGADA", "O dono não pode ser removido.")
  const { error } = await createAdminClient().from("org_members").update({ status: "removed", updated_at: new Date().toISOString() }).eq("id", id)
  if (error) return erroApi(500, "ERRO_BANCO", "Não foi possível remover.")
  await registrarEvento(ctx!.sala.id, userId, "membro.removido", null, { membro: id })
  return Response.json({ ok: true })
}
