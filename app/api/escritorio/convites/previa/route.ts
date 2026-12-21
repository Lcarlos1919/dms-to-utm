import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { dicaEmailDoConvite, escritorioAtivo, limiteExcedido, minhaSala, previaConvite } from "@/lib/escritorio/servidor"
import { z } from "zod"

export const runtime = "nodejs"
const schema = z.object({ codigo: z.string().trim().min(8).max(20) })

/** Mostra a quem recebeu o link quem convidou, a sala e as permissões, para aceitar ou recusar. Não consome o convite. */
export async function POST(request: Request) {
  if (!escritorioAtivo()) return erroApi(404, "RECURSO_INDISPONIVEL", "Recurso ainda não disponível.")
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  if (await limiteExcedido(userId, "escritorio_previa")) return erroApi(429, "MUITAS_TENTATIVAS", "Muitas tentativas. Aguarde uma hora.")
  const body = schema.safeParse(await request.json().catch(() => null))
  if (!body.success) return erroApi(400, "ENTRADA_INVALIDA", "Convite inválido.")
  if (await minhaSala(userId)) return erroApi(409, "SALA", "Você já participa de uma sala.")
  const previa = await previaConvite(userId, body.data.codigo)
  if (!previa) {
    const dica = await dicaEmailDoConvite(userId, body.data.codigo)
    if (dica) return erroApi(400, "CONVITE_OUTRO_EMAIL", `Este convite é para ${dica}. Saia desta conta e entre com esse e-mail (verificado) para aceitar.`)
    return erroApi(400, "CONVITE_INVALIDO", "Convite inválido ou expirado.")
  }
  return Response.json(previa)
}
