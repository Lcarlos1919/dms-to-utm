import "server-only"

import { createAdminClient } from "@/lib/supabase/server"
import {
  DIAS_PRO,
  calcularSituacao,
  fimDoProApos,
  mesesDoPedido,
  motivoBloqueio,
  type CategoriaMemorial,
  type PerfilPlano,
  type SituacaoPlano,
} from "@/lib/geomark-core/plano"
import { incrementUsage } from "@/lib/usage"
import { hashEmailCompra } from "@/lib/geomark-core/cakto"

export type { CategoriaMemorial, SituacaoPlano } from "@/lib/geomark-core/plano"

async function lerPerfil(userId: string): Promise<PerfilPlano> {
  const { data, error } = await createAdminClient()
    .from("profiles")
    .select("plan,plan_expires_at,plan_started_at,bonus_credits,plan_tier,plan_period_months")
    .eq("user_id", userId)
    .maybeSingle()
  if (error) throw new Error("Não foi possível consultar o plano da conta.")
  return data ?? {}
}

/** Situação do plano: Pro ativo ou cota do Grátis (memoriais já contados por categoria). */
export async function situacaoDoPlano(userId: string, agora = new Date()): Promise<SituacaoPlano> {
  const db = createAdminClient()
  const mes = `${agora.getUTCFullYear()}-${String(agora.getUTCMonth() + 1).padStart(2, "0")}-01`
  const [perfil, { data: usos, error }, { data: uso }] = await Promise.all([
    lerPerfil(userId),
    db.from("memorial_uso").select("categoria").eq("user_id", userId),
    db.from("usage").select("memorials_used").eq("user_id", userId).eq("month", mes).maybeSingle(),
  ])
  if (error) throw new Error("Não foi possível consultar os memoriais usados.")
  return calcularSituacao(perfil, (usos ?? []).map((u) => u.categoria as CategoriaMemorial), agora, Number(uso?.memorials_used ?? 0))
}

/** Projeto da sala (Escritório): a cota é a do dono da sala, compartilhada entre os membros. */
async function usuarioDaCota(userId: string, projectId?: string): Promise<string> {
  if (!projectId || process.env.ESCRITORIO_ATIVO !== "1") return userId
  const db = createAdminClient()
  const { data: p } = await db.from("projects").select("org_id").eq("id", projectId).maybeSingle()
  if (!p?.org_id) return userId
  const { data: o } = await db.from("orgs").select("owner_id").eq("id", p.org_id).is("closed_at", null).maybeSingle()
  return o?.owner_id ?? userId
}

/**
 * Pode processar este memorial agora? `projectId` evita cobrar de novo um projeto já contado.
 * Devolve a mensagem para o usuário quando não pode (sem detalhes técnicos).
 */
export async function verificarCota(userId: string, categoria: CategoriaMemorial, projectId?: string): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  const db = createAdminClient()
  let jaContado = false
  if (projectId) {
    const { data, error } = await db.from("memorial_uso").select("project_id").eq("project_id", projectId).maybeSingle()
    if (error) throw new Error("Não foi possível consultar a cota.")
    jaContado = Boolean(data)
  }
  const situacao = await situacaoDoPlano(await usuarioDaCota(userId, projectId))
  const mensagem = motivoBloqueio(situacao, categoria, jaContado)
  return mensagem ? { ok: false, mensagem } : { ok: true }
}

/**
 * Registra que o memorial foi processado com sucesso. No Grátis, cada projeto consome cota uma única vez;
 * no Pro, não consome cota (só entra na contagem mensal do admin).
 */
export async function registrarUso(projectId: string, userId: string, categoria: CategoriaMemorial): Promise<void> {
  const db = createAdminClient()
  userId = await usuarioDaCota(userId, projectId)
  // Pro/Max também gravam o projeto: reprocessar não conta de novo no limite mensal.
  const { data, error } = await db
    .from("memorial_uso")
    .upsert({ project_id: projectId, user_id: userId, categoria }, { onConflict: "project_id", ignoreDuplicates: true })
    .select("project_id")
  if (error) throw new Error("Não foi possível registrar o uso do plano.")
  // Projeto já contado (reprocessado): não soma de novo na contagem mensal.
  if (data && data.length > 0) await incrementUsage(userId)
}

/** Confirmado o pagamento: Pro por 30 dias a partir de agora (ou soma ao período que ainda falta). */
export async function ativarPro(userId: string, agora = new Date(), dias: number = DIAS_PRO, nivel: "pro" | "max" = "pro"): Promise<string> {
  const db = createAdminClient()
  const perfil = await lerPerfil(userId)
  const fim = fimDoProApos(perfil.plan_expires_at, agora, dias).toISOString()
  const { error } = await db
    .from("profiles")
    .update({ plan: "pro", plan_tier: nivel, plan_period_months: mesesDoPedido(dias), plan_expires_at: fim, plan_started_at: perfil.plan === "pro" ? undefined : agora.toISOString(), updated_at: agora.toISOString() })
    .eq("user_id", userId)
  if (error) throw new Error("Não foi possível ativar o Pro.")
  return fim
}

/** Estorno ou chargeback: o Pro termina agora. */
export async function encerrarPro(userId: string, agora = new Date()): Promise<void> {
  const { error } = await createAdminClient()
    .from("profiles")
    .update({ plan: "free", plan_expires_at: agora.toISOString(), updated_at: agora.toISOString() })
    .eq("user_id", userId)
  if (error) throw new Error("Não foi possível encerrar o Pro.")
}

/**
 * Compra feita no checkout antes do cadastro: o webhook ficou sem conta ("sem_vinculo").
 * No primeiro acesso, casa pelo e-mail (sha256 guardado no evento) e libera o Pro pelo tempo que ainda resta.
 */
export async function resgatarCompraPendente(userId: string, email: string | null, agora = new Date()): Promise<boolean> {
  if (!email) return false
  const db = createAdminClient()
  const { data: eventos, error } = await db
    .from("billing_events")
    .select("id,order_id,event,payload,created_at")
    .eq("provider", "cakto")
    .is("user_id", null)
    .eq("payload->>emailHash", hashEmailCompra(email))
    .eq("payload->>acao", "liberar")
    .order("created_at", { ascending: true })
  if (error || !eventos?.length) return false

  // Estorno/chargeback do mesmo pedido anula a compra.
  const ids = eventos.map((e) => String(e.payload?.id ?? "")).filter(Boolean)
  const { data: revogados } = ids.length
    ? await db.from("billing_events").select("payload").eq("provider", "cakto").in("event", ["refund", "chargeback"]).in("payload->>id", ids)
    : { data: [] as { payload: { id?: string } }[] }
  const revogadosIds = new Set((revogados ?? []).map((r) => String(r.payload?.id ?? "")))

  let fimMax = 0
  let maiorDias = DIAS_PRO
  for (const ev of eventos) {
    if (revogadosIds.has(String(ev.payload?.id ?? ""))) continue
    const dias = Number(ev.payload?.dias) > 0 ? Number(ev.payload.dias) : DIAS_PRO
    maiorDias = Math.max(maiorDias, dias)
    fimMax = Math.max(fimMax, Date.parse(ev.created_at) + dias * 24 * 60 * 60 * 1000)
  }
  await db.from("billing_events").update({ user_id: userId, status: "vinculado" }).in("id", eventos.map((e) => e.id))
  if (fimMax <= agora.getTime()) return false

  const { error: updateError } = await db
    .from("profiles")
    .update({ plan: "pro", plan_expires_at: new Date(fimMax).toISOString(), plan_started_at: agora.toISOString(), plan_period_months: mesesDoPedido(maiorDias), updated_at: agora.toISOString() })
    .eq("user_id", userId)
  if (updateError) throw new Error("Não foi possível liberar o Pro da compra.")
  return true
}
