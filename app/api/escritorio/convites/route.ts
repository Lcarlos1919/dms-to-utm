import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { criarConvite, escritorioAtivo, minhaSala } from "@/lib/escritorio/servidor"
import { z } from "zod"

export const runtime = "nodejs"
const schema = z.object({
  email: z.string().trim().email().max(200).nullish(),
  papel: z.enum(["editor", "reader"]),
  clientes: z.array(z.string().max(120)).max(100).nullish(),
  can_export: z.boolean().optional(),
  can_laudo: z.boolean().optional(),
  can_delete: z.boolean().optional(),
})

/** Só o dono cria convites. O código aparece uma única vez na resposta; só o hash fica no banco. */
export async function POST(request: Request) {
  if (!escritorioAtivo()) return erroApi(404, "RECURSO_INDISPONIVEL", "Recurso ainda não disponível.")
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const atual = await minhaSala(userId)
  if (!atual || atual.membro.role !== "owner" || atual.membro.status !== "active") return erroApi(403, "PERMISSAO_NEGADA", "Só o dono da sala convida pessoas.")
  const body = schema.safeParse(await request.json().catch(() => null))
  if (!body.success) return erroApi(400, "ENTRADA_INVALIDA", "Dados do convite inválidos.")
  const codigo = await criarConvite(atual.sala.id, userId, { ...body.data, clientes: body.data.clientes ?? null })
  if (codigo === "SEM_ASSENTO") return erroApi(409, "SEM_ASSENTO", "A sala não tem assentos livres. Revogue um convite, remova alguém ou peça mais assentos.")
  if (!codigo) return erroApi(500, "ERRO_BANCO", "Não foi possível criar o convite.")
  return Response.json({ codigo, expiraEmDias: 7 }, { status: 201 })
}
