import "server-only"

import { randomBytes } from "node:crypto"
import { createAdminClient } from "@/lib/supabase/server"
import { OFERTAS_PRO, OFERTA_MAX_PADRAO, type PeriodoPlano } from "@/lib/vertix-core/cakto"

export type { PeriodoPlano }

const ENV_URL: Record<PeriodoPlano, string> = {
  mensal: "CAKTO_CHECKOUT_URL",
  trimestral: "CAKTO_CHECKOUT_URL_TRIMESTRAL",
  semestral: "CAKTO_CHECKOUT_URL_SEMESTRAL",
  anual: "CAKTO_CHECKOUT_URL_ANUAL",
}


/** Link do produto na Cakto (CAKTO_CHECKOUT_URL). O token vai em ?callback= e volta no webhook para achar a conta. */

export async function criarLinkCheckout(userId: string, periodo: PeriodoPlano = "mensal", nivel: "pro" | "max" = "pro"): Promise<string | null> {
  // Trimestral e anual funcionam sem env: o checkout da Cakto é pay.cakto.com.br/<oferta>. Mensal e semestral seguem pelas env já existentes.
  // Max: só mensal, pelo link da oferta criada na Cakto (CAKTO_CHECKOUT_URL_MAX ou CAKTO_OFFER_ID_MAX).
  const ofertaMax = process.env.CAKTO_OFFER_ID_MAX?.trim() || OFERTA_MAX_PADRAO
  const urlMax = process.env.CAKTO_CHECKOUT_URL_MAX?.trim() || (ofertaMax ? `https://pay.cakto.com.br/${ofertaMax}` : undefined)
  const base = nivel === "max" ? urlMax : process.env[ENV_URL[periodo]]?.trim() || (periodo === "trimestral" || periodo === "anual" ? `https://pay.cakto.com.br/${OFERTAS_PRO[periodo].oferta}` : undefined)
  if (!base) return null
  const db = createAdminClient()
  for (let tentativa = 0; tentativa < 3; tentativa += 1) {
    const token = randomBytes(8).toString("hex")
    const { error } = await db.from("checkout_tokens").insert({ token, user_id: userId })
    if (!error) {
      const url = new URL(base)
      url.searchParams.set("callback", token)
      return url.toString()
    }
    if (error.code !== "23505") throw new Error("Não foi possível preparar o pagamento.")
  }
  throw new Error("Não foi possível preparar o pagamento.")
}
