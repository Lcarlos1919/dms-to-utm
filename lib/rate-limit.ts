import "server-only"

import { createAdminClient } from "@/lib/supabase/server"

/** Limites por usuário das rotas que gastam OCR (Azure, Gemini, Vision). Contam tentativas, não sucessos. */
export const LIMITE_OCR = { porHora: 15, porDia: 60 } as const

export type ResultadoLimite = { ok: true } | { ok: false; mensagem: string }

/**
 * Registra uma tentativa e recusa quando o usuário passou do teto por hora ou por dia.
 * Se a tabela não existir ou o banco falhar, deixa passar (o limite é proteção de custo, não de acesso).
 */
export async function verificarLimiteOcr(userId: string, acao: string): Promise<ResultadoLimite> {
  try {
    const db = createAdminClient()
    const agora = Date.now()
    const desde = (ms: number) => new Date(agora - ms).toISOString()
    const [hora, dia] = await Promise.all([
      db.from("rate_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("acao", acao).gte("created_at", desde(3_600_000)),
      db.from("rate_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("acao", acao).gte("created_at", desde(86_400_000)),
    ])
    if (hora.error || dia.error) return { ok: true }
    if ((hora.count ?? 0) >= LIMITE_OCR.porHora) {
      return { ok: false, mensagem: "Muitos processamentos em pouco tempo. Aguarde cerca de uma hora e tente de novo." }
    }
    if ((dia.count ?? 0) >= LIMITE_OCR.porDia) {
      return { ok: false, mensagem: "Você atingiu o limite diário de processamentos. Tente novamente amanhã ou fale com o suporte." }
    }
    await db.from("rate_events").insert({ user_id: userId, acao })
    return { ok: true }
  } catch {
    return { ok: true }
  }
}
