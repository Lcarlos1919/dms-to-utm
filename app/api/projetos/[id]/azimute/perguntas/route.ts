import { z } from "zod"
import { revalidatePath } from "next/cache"
import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { createAdminClient } from "@/lib/supabase/server"
import { carregarProjetoAzimute } from "@/lib/azimute/processar"
import { azimuteDadosSchema, type AzimuteDados } from "@/lib/azimute/tipos"
import { aplicarRespostas } from "@/lib/geomark-core/respostas"

export const runtime = "nodejs"

const idSchema = z.string().uuid()
const corpoSchema = z.object({ datum: z.string().trim().max(20).optional(), fuso: z.string().trim().max(3).optional() })

/** Responde às perguntas do leitor (datum, fuso). Só aceita valores entre as opções que o próprio leitor ofereceu. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const id = idSchema.safeParse((await params).id)
  if (!id.success) return erroApi(400, "ENTRADA_INVALIDA", "Projeto inválido.")
  const corpo = corpoSchema.safeParse(await request.json().catch(() => null))
  if (!corpo.success || (!corpo.data.datum && !corpo.data.fuso)) return erroApi(400, "ENTRADA_INVALIDA", "Informe o datum e/ou o fuso.")

  let projeto: Awaited<ReturnType<typeof carregarProjetoAzimute>>
  try {
    projeto = await carregarProjetoAzimute(id.data, userId)
  } catch {
    return erroApi(500, "ERRO_BANCO", "Não foi possível carregar o projeto.")
  }
  if (!projeto) return erroApi(404, "NAO_ENCONTRADO", "Projeto não encontrado.")
  const dados = azimuteDadosSchema.safeParse(projeto.azimute_dados)
  if (!dados.success) return erroApi(409, "SEM_TABELA", "Leia os documentos antes de responder.")

  const r = aplicarRespostas(dados.data, corpo.data)
  if (r.erros.length) return erroApi(400, "RESPOSTA_INVALIDA", r.erros[0])
  const novo: AzimuteDados = r.dados
  const { error } = await createAdminClient().from("projects").update({ azimute_dados: novo }).eq("id", id.data).eq("user_id", userId)
  if (error) return erroApi(500, "ERRO_BANCO", "Não foi possível salvar a resposta.")
  revalidatePath(`/dashboard/projeto/${id.data}`)
  return Response.json({ ok: true, perguntas: novo.perguntas ?? [] }, { headers: { "Cache-Control": "no-store" } })
}
