import { createAdminClient } from "@/lib/supabase/server"
import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { situacaoDoPlano } from "@/lib/plano"

export const runtime = "nodejs"

const limpar = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "")

/** Define cliente e matrícula do projeto (plano Max). Texto vazio limpa o campo. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  if ((await situacaoDoPlano(userId)).nivel !== "max") {
    return erroApi(403, "RECURSO_INDISPONIVEL", "Organizar por cliente e matrícula faz parte do plano Max.")
  }
  const corpo = (await request.json().catch(() => null)) as { cliente?: unknown; matricula?: unknown } | null
  const cliente = limpar(corpo?.cliente, 120)
  const matricula = limpar(corpo?.matricula, 60)
  const { id } = await params
  const { data, error } = await createAdminClient()
    .from("projects")
    .update({ client_name: cliente || null, registration: matricula || null })
    .eq("id", id)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle()
  if (error) {
    const faltaColuna = /client_name|registration/i.test(error.message)
    return erroApi(500, "ERRO_BANCO", faltaColuna ? "Este recurso ainda está sendo ativado. Tente em instantes." : "Não foi possível salvar.")
  }
  if (!data) return erroApi(404, "NAO_ENCONTRADO", "Projeto não encontrado.")
  return Response.json({ ok: true, cliente, matricula })
}
