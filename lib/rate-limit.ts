import "server-only"

import { createAdminClient } from "@/lib/supabase/server"
import { decidirLimite, LIMITE_OCR, type Limite, type ResultadoLimite } from "@/lib/rate-limit-regras"

export { LIMITE_OCR, LIMITE_BASE_FUNDIARIA, LIMITE_CHECKOUT, LIMITE_EXPORTAR } from "@/lib/rate-limit-regras"
export type { ResultadoLimite } from "@/lib/rate-limit-regras"

/**
 * Registra uma tentativa e recusa quando o usuário passou do teto por hora ou por dia (tabela rate_events).
 * Conta tentativas, não sucessos. Se a tabela não existir ou o banco falhar, deixa passar
 * (o limite é proteção de custo, não de acesso).
 */
export async function verificarLimite(userId: string, acao: string, limite: Limite): Promise<ResultadoLimite> {
  try {
    const db = createAdminClient()
    const agora = Date.now()
    const desde = (ms: number) => new Date(agora - ms).toISOString()
    const conta = (ms: number) =>
      db.from("rate_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("acao", acao).gte("created_at", desde(ms))
    const [hora, dia] = await Promise.all([conta(3_600_000), conta(86_400_000)])
    if (hora.error || dia.error) return { ok: true }
    const r = decidirLimite(hora.count ?? 0, dia.count ?? 0, limite)
    if (!r.ok) return r
    await db.from("rate_events").insert({ user_id: userId, acao })
    return { ok: true }
  } catch {
    return { ok: true }
  }
}

export const verificarLimiteOcr = (userId: string, acao: string) => verificarLimite(userId, acao, LIMITE_OCR)

/** Resposta 429 padrão com Retry-After. */
export function respostaLimite(r: Extract<ResultadoLimite, { ok: false }>, codigo = "LIMITE"): Response {
  return Response.json({ erro: { codigo, mensagem: r.mensagem } }, { status: 429, headers: { "Retry-After": String(r.retryAfter) } })
}
