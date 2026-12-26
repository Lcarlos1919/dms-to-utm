import "server-only"

import { createHash, randomBytes } from "node:crypto"
import { clerkClient } from "@clerk/nextjs/server"
import { createAdminClient } from "@/lib/supabase/server"
import { assentosLivres, podeConvidar, podeEntrar, totalDeAssentos, type Uso } from "./assentos"
import { gerarCodigoConvite, limparClientes, normalizarCodigo, permissoesDoPapel, podeAgir, type Acao, type Membro, type Papel } from "./permissoes"

/** O Escritório fica atrás de flag até o plano ser decidido. */
export function escritorioAtivo() {
  return process.env.ESCRITORIO_ATIVO === "1"
}

const hash = (codigo: string) => createHash("sha256").update(normalizarCodigo(codigo)).digest("hex")
const db = () => createAdminClient()

export type Sala = { id: string; name: string; owner_id: string }
export type MembroSala = Membro & { id: string; org_id: string; user_id: string }

export async function minhaSala(userId: string): Promise<{ sala: Sala; membro: MembroSala } | null> {
  const { data: membro } = await db().from("org_members").select("*").eq("user_id", userId).in("status", ["active", "pending"]).order("created_at", { ascending: false }).limit(1).maybeSingle()
  if (!membro) return null
  const { data: sala } = await db().from("orgs").select("id,name,owner_id").eq("id", membro.org_id).is("closed_at", null).maybeSingle()
  return sala ? { sala, membro: membro as MembroSala } : null
}

/** Assentos da sala: total (orgs.seats, padrão 3 se a coluna ainda não existe) e uso atual. */
export async function assentosDaSala(orgId: string) {
  const { data: org } = await db().from("orgs").select("*").eq("id", orgId).maybeSingle()
  const total = totalDeAssentos((org as { seats?: number } | null)?.seats)
  const [{ data: membros }, { data: convites }] = await Promise.all([
    db().from("org_members").select("status").eq("org_id", orgId).in("status", ["active", "pending"]),
    db().from("org_invites").select("email").eq("org_id", orgId).not("email", "is", null).is("used_at", null).is("revoked_at", null).is("declined_at", null).gt("expires_at", new Date().toISOString()),
  ])
  const uso: Uso = {
    membrosAtivos: (membros ?? []).filter((m) => m.status === "active").length,
    pendentes: (membros ?? []).filter((m) => m.status === "pending").length,
    convitesPorEmail: (convites ?? []).length,
  }
  return { total, uso, livres: assentosLivres(total, uso) }
}

export async function registrarEvento(orgId: string, actorId: string, action: string, projectId?: string | null, meta: Record<string, unknown> = {}) {
  await db().from("org_events").insert({ org_id: orgId, actor_id: actorId, action, project_id: projectId ?? null, meta })
}

export async function criarSala(userId: string, nome: string) {
  if (await minhaSala(userId)) return { ok: false as const, mensagem: "Você já participa de uma sala." }
  const { data: sala, error } = await db().from("orgs").insert({ name: nome, owner_id: userId }).select("id,name,owner_id").single()
  if (error || !sala) return { ok: false as const, mensagem: "Não foi possível criar a sala." }
  const { error: e2 } = await db().from("org_members").insert({ org_id: sala.id, user_id: userId, role: "owner", status: "active", ...permissoesDoPapel("owner") })
  if (e2) {
    await db().from("orgs").delete().eq("id", sala.id)
    return { ok: false as const, mensagem: "Não foi possível criar a sala." }
  }
  await registrarEvento(sala.id, userId, "sala.criada")
  return { ok: true as const, sala }
}

/** Dono cria convite: com e-mail (entra direto ao aceitar) ou só código (entra pendente e o dono aprova). */
export async function criarConvite(salaId: string, donoId: string, dados: { email?: string | null; papel: "editor" | "reader"; clientes?: unknown; can_export?: boolean; can_laudo?: boolean; can_delete?: boolean }) {
  const a = await assentosDaSala(salaId)
  if (!podeConvidar(a.total, a.uso)) return "SEM_ASSENTO" as const
  const bytes = randomBytes(12)
  const codigo = gerarCodigoConvite(bytes)
  const base = permissoesDoPapel(dados.papel)
  const { error } = await db().from("org_invites").insert({
    org_id: salaId,
    email: dados.email ? dados.email.trim().toLowerCase() : null,
    code_hash: hash(codigo),
    role: dados.papel,
    can_edit: base.can_edit,
    can_export: dados.can_export ?? base.can_export,
    can_laudo: dados.can_laudo ?? base.can_laudo,
    can_delete: dados.can_delete ?? base.can_delete,
    clients: limparClientes(dados.clientes),
    created_by: donoId,
  })
  if (error) return null
  await registrarEvento(salaId, donoId, "convite.criado", null, { porEmail: Boolean(dados.email) })
  return codigo
}

async function emailDoUsuario(userId: string): Promise<string | null> {
  const user = await (await clerkClient()).users.getUser(userId)
  const verificado = user.emailAddresses.find((e) => e.verification?.status === "verified" && e.id === user.primaryEmailAddressId)
  return verificado?.emailAddress.toLowerCase() ?? null
}

export async function aceitarConvite(userId: string, codigo: string): Promise<{ ok: true; status: "active" | "pending" } | { ok: false; mensagem: string }> {
  const generica = { ok: false as const, mensagem: "Convite inválido ou expirado." }
  if (await minhaSala(userId)) return { ok: false, mensagem: "Você já participa de uma sala." }
  const { data: conv } = await db().from("org_invites").select("*").eq("code_hash", hash(codigo)).maybeSingle()
  if (!conv || conv.used_at || conv.revoked_at || conv.declined_at || new Date(conv.expires_at).getTime() < Date.now()) return generica
  let status: "active" | "pending" = "pending"
  if (conv.email) {
    if ((await emailDoUsuario(userId)) !== conv.email) return { ok: false, mensagem: `Este convite é para ${mascararEmail(conv.email)}. Entre com esse e-mail (verificado) para aceitar.` }
    status = "active"
  }
  const a = await assentosDaSala(conv.org_id)
  if (!podeEntrar(a.total, a.uso, Boolean(conv.email))) return { ok: false, mensagem: "A sala está sem assentos livres. Peça ao dono para liberar uma vaga." }
  // Uso único: só quem marcar used_at primeiro entra.
  const { data: marcado } = await db().from("org_invites").update({ used_at: new Date().toISOString(), used_by: userId }).eq("id", conv.id).is("used_at", null).select("id").maybeSingle()
  if (!marcado) return generica
  const { error } = await db().from("org_members").upsert(
    { org_id: conv.org_id, user_id: userId, role: conv.role, status, can_view: true, can_edit: conv.can_edit, can_export: conv.can_export, can_laudo: conv.can_laudo, can_delete: conv.can_delete, clients: conv.clients, updated_at: new Date().toISOString() },
    { onConflict: "org_id,user_id" },
  )
  if (error) return { ok: false, mensagem: "Não foi possível entrar na sala." }
  await registrarEvento(conv.org_id, userId, status === "active" ? "membro.entrou" : "membro.pediu_entrada")
  return { ok: true, status }
}

/** Acesso a um projeto: o criador sempre; membro da sala conforme a permissão (e só com a flag ligada). */
export async function acessoAoProjeto(userId: string, projectId: string, acao: Acao): Promise<{ ok: boolean; orgId: string | null; ownerId: string | null }> {
  const { data: p } = await db().from("projects").select("user_id,org_id,client_name").eq("id", projectId).maybeSingle()
  if (!p) return { ok: false, orgId: null, ownerId: null }
  if (p.user_id === userId) return { ok: true, orgId: p.org_id, ownerId: p.user_id }
  if (!escritorioAtivo() || !p.org_id) return { ok: false, orgId: null, ownerId: null }
  const { data: m } = await db().from("org_members").select("*").eq("org_id", p.org_id).eq("user_id", userId).maybeSingle()
  const ok = podeAgir(m as Membro | null, acao, p.client_name)
  if (ok) await registrarEvento(p.org_id, userId, `projeto.${acao}`, projectId)
  return { ok, orgId: p.org_id, ownerId: p.user_id }
}

export async function donoDaSalaDoMembro(userId: string, orgId: string) {
  const { data } = await db().from("org_members").select("role,status").eq("org_id", orgId).eq("user_id", userId).maybeSingle()
  return data?.role === "owner" && data.status === "active"
}

export type { Papel }


/** Nomes para exibir na tela (só o nome, nunca o e-mail). Falha silenciosa: cai no rótulo "Pessoa". */
export async function nomesDeUsuarios(ids: string[]): Promise<Record<string, string>> {
  const unicos = [...new Set(ids)].slice(0, 100)
  if (!unicos.length) return {}
  try {
    const { data } = await (await clerkClient()).users.getUserList({ userId: unicos, limit: 100 })
    return Object.fromEntries(data.map((u) => [u.id, [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username || "Pessoa"]))
  } catch {
    return {}
  }
}

/** Dados do convite para a tela de aceitar/recusar. Mesmas regras do aceite; nada é consumido. */
export async function previaConvite(userId: string, codigo: string) {
  const { data: conv } = await db().from("org_invites").select("*").eq("code_hash", hash(codigo)).maybeSingle()
  if (!conv || conv.used_at || conv.revoked_at || conv.declined_at || new Date(conv.expires_at).getTime() < Date.now()) return null
  if (conv.email && (await emailDoUsuario(userId)) !== conv.email) return null
  const { data: sala } = await db().from("orgs").select("name").eq("id", conv.org_id).is("closed_at", null).maybeSingle()
  if (!sala) return null
  const nomes = await nomesDeUsuarios([conv.created_by])
  return {
    sala: sala.name as string,
    convidadoPor: nomes[conv.created_by] ?? "O dono da sala",
    papel: conv.role as "editor" | "reader",
    permissoes: { editar: Boolean(conv.can_edit), exportar: Boolean(conv.can_export), laudo: Boolean(conv.can_laudo), excluir: Boolean(conv.can_delete) },
    entraDireto: Boolean(conv.email),
  }
}

/** Recusar: invalida o convite (revoked_at). Só quem passaria pelas mesmas regras do aceite consegue. */
export async function recusarConvite(userId: string, codigo: string) {
  if (!(await previaConvite(userId, codigo))) return false
  const { data } = await db().from("org_invites").update({ declined_at: new Date().toISOString(), used_by: userId }).eq("code_hash", hash(codigo)).is("used_at", null).is("revoked_at", null).is("declined_at", null).select("id,org_id").maybeSingle()
  if (!data) return false
  await registrarEvento(data.org_id, userId, "convite.recusado")
  return true
}

/** Limite por hora por ação, contra tentativa de adivinhar códigos. */
export async function limiteExcedido(userId: string, acao: string, max = 20) {
  const desde = new Date(Date.now() - 3_600_000).toISOString()
  const { count } = await db().from("rate_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("acao", acao).gte("created_at", desde)
  if ((count ?? 0) >= max) return true
  await db().from("rate_events").insert({ user_id: userId, acao })
  return false
}

/** "joao@gmail.com" -> "j***@gmail.com": diz com qual e-mail entrar sem expor o endereço inteiro. */
export function mascararEmail(email: string) {
  const [u, d] = email.split("@")
  return `${u.slice(0, 1)}***@${d}`
}

/** Convite válido mas travado a outro e-mail: devolve a dica mascarada (ou null). */
export async function dicaEmailDoConvite(userId: string, codigo: string): Promise<string | null> {
  const { data: conv } = await db().from("org_invites").select("email,used_at,revoked_at,declined_at,expires_at").eq("code_hash", hash(codigo)).maybeSingle()
  if (!conv?.email || conv.used_at || conv.revoked_at || conv.declined_at || new Date(conv.expires_at).getTime() < Date.now()) return null
  return (await emailDoUsuario(userId)) === conv.email ? null : mascararEmail(conv.email)
}

export async function revogarConvite(salaId: string, donoId: string, conviteId: string) {
  const { data } = await db().from("org_invites").update({ revoked_at: new Date().toISOString() }).eq("id", conviteId).eq("org_id", salaId).is("used_at", null).is("revoked_at", null).is("declined_at", null).select("id").maybeSingle()
  if (data) await registrarEvento(salaId, donoId, "convite.revogado")
  return Boolean(data)
}

export type ConviteLista = { id: string; email: string | null; papel: string; status: "pendente" | "aceito" | "recusado" | "expirado" | "revogado"; criado: string; quem: string | null }

/** Só o dono chama: convites com e-mail, papel e situação. */
export async function listarConvites(salaId: string): Promise<ConviteLista[]> {
  const { data } = await db().from("org_invites").select("id,email,role,created_at,expires_at,used_at,used_by,revoked_at,declined_at").eq("org_id", salaId).order("created_at", { ascending: false }).limit(100)
  const linhas = data ?? []
  const nomes = await nomesDeUsuarios(linhas.map((l) => l.used_by).filter((x): x is string => Boolean(x)))
  return linhas.map((l) => ({
    id: l.id,
    email: l.email,
    papel: l.role,
    status: l.revoked_at ? "revogado" : l.declined_at ? "recusado" : l.used_at ? "aceito" : new Date(l.expires_at).getTime() < Date.now() ? "expirado" : "pendente",
    criado: l.created_at,
    quem: l.used_by ? (nomes[l.used_by] ?? null) : null,
  }))
}

/** E-mails (Clerk) só para o dono ver na lista de pessoas. */
export async function emailsDe(ids: string[]): Promise<Record<string, string>> {
  const unicos = [...new Set(ids)].slice(0, 100)
  if (!unicos.length) return {}
  try {
    const { data } = await (await clerkClient()).users.getUserList({ userId: unicos, limit: 100 })
    return Object.fromEntries(data.map((u) => [u.id, u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId)?.emailAddress ?? ""]))
  } catch {
    return {}
  }
}
