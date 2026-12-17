import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { aceitarConvite, escritorioAtivo } from "@/lib/escritorio/servidor"
import { createAdminClient } from "@/lib/supabase/server"
import { z } from "zod"

export const runtime = "nodejs"
const schema = z.object({ codigo: z.string().trim().min(8).max(20) })

/** Limite de tentativas por hora, para impedir adivinhar códigos. */
async function tentativasDemais(userId: string) {
  const desde = new Date(Date.now() - 3_600_000).toISOString()
  const db = createAdminClient()
  const { count } = await db.from("rate_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("acao", "escritorio_entrar").gte("created_at", desde)
  if ((count ?? 0) >= 10) return true
  await db.from("rate_events").insert({ user_id: userId, acao: "escritorio_entrar" })
  return false
}

export async function POST(request: Request) {
  if (!escritorioAtivo()) return erroApi(404, "RECURSO_INDISPONIVEL", "Recurso ainda não disponível.")
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  if (await tentativasDemais(userId)) return erroApi(429, "MUITAS_TENTATIVAS", "Muitas tentativas. Aguarde uma hora.")
  const body = schema.safeParse(await request.json().catch(() => null))
  if (!body.success) return erroApi(400, "ENTRADA_INVALIDA", "Informe o código do convite.")
  const r = await aceitarConvite(userId, body.data.codigo)
  if (!r.ok) return erroApi(400, "CONVITE_INVALIDO", r.mensagem)
  return Response.json({ ok: true, status: r.status })
}
