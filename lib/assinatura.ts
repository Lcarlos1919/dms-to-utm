import "server-only"

import { randomBytes } from "node:crypto"
import { createAdminClient } from "@/lib/supabase/server"
import { OFERTAS_PRO, OFERTA_MAX_PADRAO, type PeriodoPlano } from "@/lib/geomark-core/cakto"

export type { PeriodoPlano }

/** Só aceita link de oferta no formato https://pay.cakto.com.br/<id>. Env antiga (link do produto, checkout numérico) deixava o checkout quebrado. */
const URL_OFERTA = /^https:\/\/pay\.cakto\.com\.br\/[a-z0-9]{6,10}\/?$/i

function urlDaOferta(envUrl: string | undefined, oferta: string): string {
  const url = envUrl?.trim()
  return url && URL_OFERTA.test(url) ? url : `https://pay.cakto.com.br/${oferta}`
}

/** Link da oferta na Cakto. O token vai em ?callback= e volta no webhook para achar a conta. */
export async function criarLinkCheckout(userId: string, periodo: PeriodoPlano = "mensal", nivel: "pro" | "max" = "pro"): Promise<string | null> {
  // Todas as ofertas abrem em pay.cakto.com.br/<oferta>; a env só vale se tiver esse formato (senão cai no id da oferta).
  const ofertaMax = process.env.CAKTO_OFFER_ID_MAX?.trim() || OFERTA_MAX_PADRAO
  const base = nivel === "max" ? urlDaOferta(process.env.CAKTO_CHECKOUT_URL_MAX, ofertaMax) : urlDaOferta(process.env[`CAKTO_CHECKOUT_URL${periodo === "mensal" ? "" : `_${periodo.toUpperCase()}`}`], OFERTAS_PRO[periodo].oferta)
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
