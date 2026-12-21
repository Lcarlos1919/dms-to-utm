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
 * - só pedidos do produto GeoMarkBR Pro (quando CAKTO_PRODUCT_ID está definido) e só o pedido principal;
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

export type PeriodoPlano = "mensal" | "trimestral" | "semestral" | "anual"

/**
 * Ofertas do GeoMarkBR Pro na Cakto. `valor` é o preço mostrado ao cliente e sempre termina em ,99; na Cakto a oferta fica
 * R$ 0,99 abaixo (`precoCakto`), porque a taxa da plataforma de R$ 0,99 completa o valor mostrado.
 */
export const OFERTAS_PRO: Record<PeriodoPlano, { oferta: string; dias: number; valor: number; precoCakto: number }> = {
  mensal: { oferta: "ehy6iz8", dias: 30, valor: 69.99, precoCakto: 69 },
  trimestral: { oferta: "tn8tnkp", dias: 90, valor: 189.99, precoCakto: 189 },
  semestral: { oferta: "ftkss9q", dias: 180, valor: 349.99, precoCakto: 349 },
  anual: { oferta: "327c678", dias: 365, valor: 629.99, precoCakto: 629 },
}
export const OFERTA_SEMESTRAL_PADRAO = OFERTAS_PRO.semestral.oferta

/** Dias de Pro que o pedido libera, pela oferta (ids podem ser trocados por env) ou, sem o id, pelo valor pago. */
export function diasDoPedido(args: { ofertaId?: string | null; valor?: number; ofertaSemestral?: string; ofertaTrimestral?: string; ofertaAnual?: string }): number {
  const ids = {
    trimestral: args.ofertaTrimestral || OFERTAS_PRO.trimestral.oferta,
    semestral: args.ofertaSemestral || OFERTAS_PRO.semestral.oferta,
    anual: args.ofertaAnual || OFERTAS_PRO.anual.oferta,
  }
  if (args.ofertaId) {
    if (args.ofertaId === ids.anual) return OFERTAS_PRO.anual.dias
    if (args.ofertaId === ids.semestral) return OFERTAS_PRO.semestral.dias
    if (args.ofertaId === ids.trimestral) return OFERTAS_PRO.trimestral.dias
    return OFERTAS_PRO.mensal.dias
  }
  // Sem id da oferta: pelo valor (cada plano maior só é alcançado pela oferta dele; cupom pode baixar o valor, então os cortes são folgados).
  const v = args.valor ?? 0
  if (v >= 450) return OFERTAS_PRO.anual.dias
  if (v >= 270) return OFERTAS_PRO.semestral.dias
  if (v >= 150) return OFERTAS_PRO.trimestral.dias
  return OFERTAS_PRO.mensal.dias
}

/** Impressão do e-mail (sha256 do e-mail em minúsculas) para casar compra feita antes do cadastro, sem guardar o e-mail. */
export function hashEmailCompra(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex")
}

/** Plano Max (mensal, 30 dias). A oferta é criada na Cakto; o id vem de CAKTO_OFFER_ID_MAX. Preço mostrado ,99 (Cakto fica R$ 0,99 abaixo). */
export const OFERTA_MAX_PADRAO = "wa2wx7i"
export const PRECO_MAX = { dias: 30, valor: 149.99, precoCakto: 149 }

/** "max" quando o pedido é da oferta do Max; qualquer outro pedido é Pro. */
export function nivelDoPedido(args: { ofertaId?: string | null; ofertaMax?: string | null }): "pro" | "max" {
  return args.ofertaMax && args.ofertaId === args.ofertaMax ? "max" : "pro"
}
