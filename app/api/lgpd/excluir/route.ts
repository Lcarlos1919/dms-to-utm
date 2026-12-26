import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { planejarExclusao } from "@/lib/lgpd/dados-usuario"

export const dynamic = "force-dynamic"

/**
 * POST /api/lgpd/excluir: por enquanto SÓ dry-run (mostra o que seria apagado).
 * A exclusão real fica desligada até aprovação explícita (ver docs/lgpd-exclusao.md).
 */
export async function POST() {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "nao_autenticado", "Entre na sua conta.")
  try {
    return Response.json(await planejarExclusao(userId), { headers: { "cache-control": "no-store" } })
  } catch {
    return erroApi(500, "plano_falhou", "Não foi possível simular a exclusão.")
  }
}
