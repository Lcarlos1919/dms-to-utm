import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { escritorioAtivo, minhaSala, revogarConvite } from "@/lib/escritorio/servidor"

export const runtime = "nodejs"

/** Só o dono revoga um convite que ainda não foi usado. */
export async function DELETE(_: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!escritorioAtivo()) return erroApi(404, "RECURSO_INDISPONIVEL", "Recurso ainda não disponível.")
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const atual = await minhaSala(userId)
  if (!atual || atual.membro.role !== "owner" || atual.membro.status !== "active") return erroApi(403, "PERMISSAO_NEGADA", "Só o dono revoga convites.")
  const { id } = await ctx.params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return erroApi(400, "ENTRADA_INVALIDA", "Convite inválido.")
  const ok = await revogarConvite(atual.sala.id, userId, id)
  return ok ? Response.json({ ok: true }) : erroApi(404, "NAO_ENCONTRADO", "Convite não encontrado ou já usado.")
}
