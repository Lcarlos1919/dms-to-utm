import { z } from "zod"
import { createAdminClient } from "@/lib/supabase/server"
import { responderSuporte } from "@/lib/suporte/ia"
import { erroApi, identidadeApi } from "@/lib/api/projetos"

export const runtime = "nodejs"

const mensagemSchema = z.object({ mensagem: z.string().trim().min(1, "Escreva uma mensagem.").max(2000, "A mensagem pode ter até 2000 caracteres.") })

export async function GET() {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const { data, error } = await createAdminClient()
    .from("suporte_mensagens")
    .select("id,autor,mensagem,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(200)
  if (error) return erroApi(500, "ERRO_BANCO", "Não foi possível carregar as mensagens.")
  return Response.json({ mensagens: data ?? [] }, { headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: Request) {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const body = mensagemSchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return erroApi(400, "ENTRADA_INVALIDA", body.error.issues[0]?.message ?? "Mensagem inválida.")
  const db = createAdminClient()
  // Freio simples contra spam: no máximo 20 mensagens por hora por conta.
  const { count } = await db
    .from("suporte_mensagens")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("autor", "usuario")
    .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString())
  if ((count ?? 0) >= 20) return erroApi(429, "LIMITE_MENSAGENS", "Muitas mensagens em pouco tempo. Aguarde um pouco e tente de novo.")
  const { data, error } = await db
    .from("suporte_mensagens")
    .insert({ user_id: userId, autor: "usuario", mensagem: body.data.mensagem })
    .select("id,autor,mensagem,created_at")
    .single()
  if (error) return erroApi(500, "ERRO_BANCO", "Não foi possível enviar a mensagem. Tente novamente.")
  // Assistente: responde com FAQ/IA ou escala para a equipe. Falha aqui não perde a mensagem do usuário.
  let resposta: { id: number; autor: string; mensagem: string; created_at: string } | null = null
  try {
    const { texto } = await responderSuporte(body.data.mensagem)
    const ins = await db.from("suporte_mensagens").insert({ user_id: userId, autor: "suporte", mensagem: texto }).select("id,autor,mensagem,created_at").single()
    resposta = ins.data
  } catch {}
  return Response.json({ mensagem: data, resposta }, { status: 201 })
}
