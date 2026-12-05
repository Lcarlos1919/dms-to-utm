// Validação e regras dos webhooks da Cakto (puras). Contrato: docs.cakto.com.br/conceitos/webhooks
// Assinatura: header X-Cakto-Signature = "v1=<hmac-sha256 hex>" de "{timestamp}.{corpo cru}", com o secret do webhook.
import { createHash, createHmac, timingSafeEqual } from "node:crypto"

export const TOLERANCIA_ASSINATURA_S = 5 * 60

/** Eventos que liberam (ou estendem) o Pro. */
export const EVENTOS_QUE_LIBERAM = ["purchase_approved", "subscription_renewed"] as const
/** Eventos que tiram o Pro (estorno e chargeback). */
export const EVENTOS_QUE_REVOGAM = ["refund", "chargeback"] as const

export function verificarAssinaturaCakto(args: {
  corpo: string
  timestamp: string | null
  assinatura: string | null
  segredo: string
  agora?: number
}): boolean {
  const { corpo, timestamp, assinatura, segredo } = args
  if (!timestamp || !assinatura || !segredo) return false
  const ts = Number(timestamp)
  if (!Number.isFinite(ts)) return false
  const agoraS = Math.floor((args.agora ?? Date.now()) / 1000)
  if (Math.abs(agoraS - ts) > TOLERANCIA_ASSINATURA_S) return false

  const esperado = `v1=${createHmac("sha256", segredo).update(`${timestamp}.`).update(corpo, "utf8").digest("hex")}`
  // Pode vir mais de uma versão separada por vírgula (transição de versão): basta uma bater.
  return assinatura.split(",").map((p) => p.trim()).some((candidata) => {
    const a = Buffer.from(candidata)
    const b = Buffer.from(esperado)
    return a.length === b.length && timingSafeEqual(a, b)
  })
}

/** Lê o valor como número (a Cakto manda dinheiro às vezes como número, às vezes como texto). */
export function valorCakto(v: unknown): number {
  const n = typeof v === "number" ? v : Number(String(v ?? "0").replace(",", "."))
  return Number.isFinite(n) ? n : 0
}

export type AcaoWebhook = "liberar" | "revogar" | "ignorar"

/**
 * Decide o que o webhook faz com o evento. Regras:
 * - só pedidos do produto Vertix Pro (quando CAKTO_PRODUCT_ID está definido) e só o pedido principal;
 * - libera apenas com status "paid" e se o pedido ainda não foi estornado/contestado
 *   (evita reativar o Pro quando "refund" chega antes de um "purchase_approved" atrasado);
 * - estorno e chargeback revogam; cancelamento, atraso ou pausa não: o Pro vale até o fim dos 30 dias pagos.
 */
export function decidirAcao(args: {
  evento: string
  status: string
  produtoId?: string | null
  offerType?: string | null
  produtoEsperado?: string
  pedidoJaRevogado?: boolean
}): AcaoWebhook {
  const { evento, status, produtoId, offerType, produtoEsperado, pedidoJaRevogado } = args
  if (produtoEsperado && produtoId !== produtoEsperado) return "ignorar"
  if (offerType && offerType !== "main") return "ignorar"
  if ((EVENTOS_QUE_REVOGAM as readonly string[]).includes(evento)) return "revogar"
  if ((EVENTOS_QUE_LIBERAM as readonly string[]).includes(evento)) {
    return status === "paid" && !pedidoJaRevogado ? "liberar" : "ignorar"
  }
  return "ignorar"
}

/** Escapa % e _ para usar o e-mail em ilike sem que vire curinga. */
export function escaparLike(valor: string): string {
  return valor.replace(/[\\%_]/g, (c) => `\\${c}`)
}

/** Oferta semestral do Vertix Pro na Cakto (R$ 349,90 por 6 meses). */
export const OFERTA_SEMESTRAL_PADRAO = "ftkss9q"
/** Valor mínimo (R$) que só a oferta semestral alcança; usado quando a Cakto não manda o id da oferta. */
const VALOR_MINIMO_SEMESTRAL = 200

/** Dias de Pro que o pedido libera: 180 na oferta semestral, 30 nas demais. */
export function diasDoPedido(args: { ofertaId?: string | null; valor?: number; ofertaSemestral?: string }): number {
  const semestral = args.ofertaSemestral || OFERTA_SEMESTRAL_PADRAO
  if (args.ofertaId) return args.ofertaId === semestral ? 180 : 30
  return (args.valor ?? 0) >= VALOR_MINIMO_SEMESTRAL ? 180 : 30
}

/** Impressão do e-mail (sha256 do e-mail em minúsculas) para casar compra feita antes do cadastro, sem guardar o e-mail. */
export function hashEmailCompra(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex")
}
