import { acessoAoProjeto } from "@/lib/escritorio/servidor"
import { createAdminClient } from "@/lib/supabase/server"
import { erroApi, identidadeApi } from "@/lib/api/projetos"

export const runtime = "nodejs"

const limpar = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "")

/** Define proprietário e município do projeto (usados no KML). Texto vazio limpa o campo. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const { id } = await params
  const acesso = await acessoAoProjeto(userId, id, "export")
  if (!acesso.ok) return erroApi(404, "NAO_ENCONTRADO", "Projeto não encontrado.")
  const corpo = (await request.json().catch(() => null)) as { proprietario?: unknown; municipio?: unknown } | null
  const proprietario = limpar(corpo?.proprietario, 120)
  const municipio = limpar(corpo?.municipio, 80)
  const { data, error } = await createAdminClient()
    .from("projects")
    .update({ owner_name: proprietario || null, municipality: municipio || null })
    .eq("id", id)
    .eq("user_id", acesso.ownerId!)
    .select("id")
    .maybeSingle()
  if (error) {
    const faltaColuna = /owner_name|municipality/i.test(error.message)
    return erroApi(500, "ERRO_BANCO", faltaColuna ? "Este recurso ainda está sendo ativado. Tente em instantes." : "Não foi possível salvar.")
  }
  if (!data) return erroApi(404, "NAO_ENCONTRADO", "Projeto não encontrado.")
  return Response.json({ ok: true, proprietario, municipio })
}
