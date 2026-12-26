import { createAdminClient } from "@/lib/supabase/server"
import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { criarSala, escritorioAtivo, listarConvites, minhaSala, emailsDe, nomesDeUsuarios, assentosDaSala } from "@/lib/escritorio/servidor"
import { z } from "zod"

export const runtime = "nodejs"

export async function GET() {
  if (!escritorioAtivo()) return erroApi(404, "RECURSO_INDISPONIVEL", "Recurso ainda não disponível.")
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const atual = await minhaSala(userId)
  if (!atual) return Response.json({ sala: null })
  const dono = atual.membro.role === "owner" && atual.membro.status === "active"
  if (atual.membro.status !== "active") return Response.json({ sala: { id: atual.sala.id, name: atual.sala.name }, minhaSituacao: "pending" })
  const db = createAdminClient()
  const [{ data: membros }, { data: eventos }] = await Promise.all([
    db.from("org_members").select("id,user_id,role,status,can_view,can_edit,can_export,can_laudo,can_delete,clients").eq("org_id", atual.sala.id).neq("status", "removed"),
    dono ? db.from("org_events").select("id,actor_id,action,project_id,created_at").eq("org_id", atual.sala.id).order("created_at", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
  ])
  const nomes = await nomesDeUsuarios([...(membros ?? []).map((m) => m.user_id), ...(eventos ?? []).map((v) => v.actor_id)])
  // E-mails e convites só para o dono.
  const emails = dono ? await emailsDe((membros ?? []).map((m) => m.user_id)) : {}
  const assentos = await assentosDaSala(atual.sala.id)
  const convites = dono ? await listarConvites(atual.sala.id) : []
  return Response.json({
    convites,
    assentos: { total: assentos.total, ocupados: assentos.total - assentos.livres, livres: assentos.livres },
    sala: { id: atual.sala.id, name: atual.sala.name },
    eu: atual.membro,
    dono,
    membros: (membros ?? []).map((m) => ({ ...m, nome: nomes[m.user_id] ?? "Pessoa", email: dono ? emails[m.user_id] || null : undefined })),
    eventos: (eventos ?? []).map((v) => ({ ...v, nome: nomes[v.actor_id] ?? "Pessoa" })),
  })
}

const schema = z.object({ nome: z.string().trim().min(1).max(80) })
export async function POST(request: Request) {
  if (!escritorioAtivo()) return erroApi(404, "RECURSO_INDISPONIVEL", "Recurso ainda não disponível.")
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const body = schema.safeParse(await request.json().catch(() => null))
  if (!body.success) return erroApi(400, "ENTRADA_INVALIDA", "Informe o nome da sala.")
  const r = await criarSala(userId, body.data.nome)
  if (!r.ok) return erroApi(409, "SALA", r.mensagem)
  return Response.json({ sala: r.sala }, { status: 201 })
}
