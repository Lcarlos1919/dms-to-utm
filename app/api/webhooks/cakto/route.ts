import { createAdminClient } from "@/lib/supabase/server"
import { ativarPro, encerrarPro } from "@/lib/plano"
import { decidirAcao, diasDoPedido, escaparLike, hashEmailCompra, nivelDoPedido, OFERTA_MAX_PADRAO, valorCakto, verificarAssinaturaCakto } from "@/lib/geomark-core/cakto"

export const runtime = "nodejs"

type Dados = Record<string, unknown> & {
  id?: unknown
  status?: unknown
  callback?: unknown
  offer_type?: unknown
  subscription_period?: unknown
  customer?: { email?: unknown }
  product?: { id?: unknown }
  offer?: { id?: unknown } | null
  amount?: unknown
  subscription?: { id?: unknown } | null
}

/** Acha a conta do pedido: pelo token do checkout, pelo pedido já registrado ou pelo e-mail do comprador. */
async function descobrirUsuario(dados: Dados, pedidoId: string, assinaturaId: string): Promise<string | null> {
  const db = createAdminClient()
  if (typeof dados.callback === "string" && dados.callback) {
    const { data } = await db.from("checkout_tokens").select("user_id").eq("token", dados.callback).maybeSingle()
    if (data?.user_id) return data.user_id
  }
  const { data: anterior } = await db.from("billing_events").select("user_id").eq("provider", "cakto").eq("order_id", pedidoId).not("user_id", "is", null).limit(1).maybeSingle()
  if (anterior?.user_id) return anterior.user_id
  // Renovação: o pedido é novo, mas a assinatura é a mesma de uma cobrança já vinculada.
  if (assinaturaId) {
    const { data: daAssinatura } = await db.from("billing_events").select("user_id").eq("provider", "cakto").eq("payload->>subscriptionId", assinaturaId).not("user_id", "is", null).limit(1).maybeSingle()
    if (daAssinatura?.user_id) return daAssinatura.user_id
  }
  const email = typeof dados.customer?.email === "string" ? dados.customer.email.trim().toLowerCase() : ""
  if (email) {
    const { data } = await db.from("profiles").select("user_id").ilike("email", escaparLike(email)).limit(1).maybeSingle()
    if (data?.user_id) return data.user_id
  }
  return null
}

export async function POST(request: Request) {
  const corpo = await request.text()
  const segredo = process.env.CAKTO_WEBHOOK_SECRET?.trim() ?? ""
  if (!segredo) return new Response("Webhook não configurado", { status: 503 })

  const valida = verificarAssinaturaCakto({
    corpo,
    timestamp: request.headers.get("x-cakto-timestamp"),
    assinatura: request.headers.get("x-cakto-signature"),
    segredo,
  })
  if (!valida) return new Response("Assinatura inválida", { status: 401 })

  let payload: { event?: unknown; data?: unknown }
  try {
    payload = JSON.parse(corpo)
  } catch {
    return new Response("Corpo inválido", { status: 400 })
  }

  const evento = typeof payload.event === "string" ? payload.event : ""
  const produtoEsperado = process.env.CAKTO_PRODUCT_ID?.trim() || undefined

  // Webhook V1 manda um objeto; V2 manda uma lista. Trata os dois.
  const itens = (Array.isArray(payload.data) ? payload.data : [payload.data]) as Dados[]
  const db = createAdminClient()

  for (const dados of itens) {
    if (!dados || typeof dados !== "object") continue
    const pedidoId = String(dados.id ?? "")
    if (!pedidoId) continue
    const status = String(dados.status ?? "")
    const assinaturaId = dados.subscription?.id ? String(dados.subscription.id) : ""

    // Antes de gravar: eventos que não mexem no plano (Pix gerado, cancelamento etc.) e outros produtos da conta.
    const acaoBase = decidirAcao({
      evento,
      status: "paid",
      produtoId: dados.product?.id ? String(dados.product.id) : null,
      offerType: typeof dados.offer_type === "string" ? dados.offer_type : null,
      produtoEsperado,
    })
    if (acaoBase === "ignorar") continue

    const userId = await descobrirUsuario(dados, pedidoId, assinaturaId)
    // Renovações reaproveitam o mesmo pedido em alguns casos: o período entra na chave de idempotência.
    const periodo = dados.subscription_period != null ? `:${String(dados.subscription_period)}` : ""

    // Estorno/chargeback já registrado para este pedido: um "compra aprovada" atrasado não reativa o Pro.
    let pedidoJaRevogado = false
    if (acaoBase === "liberar") {
      const { data: revogado } = await db.from("billing_events").select("id").eq("provider", "cakto").eq("order_id", pedidoId).in("event", ["refund", "chargeback"]).limit(1).maybeSingle()
      pedidoJaRevogado = Boolean(revogado)
    }
    const acao = decidirAcao({ evento, status, produtoEsperado, produtoId: dados.product?.id ? String(dados.product.id) : null, offerType: typeof dados.offer_type === "string" ? dados.offer_type : null, pedidoJaRevogado })

    const emailComprador = typeof dados.customer?.email === "string" ? dados.customer.email.trim() : ""
    const diasPedido = diasDoPedido({
      ofertaId: dados.offer?.id ? String(dados.offer.id) : null,
      valor: valorCakto(dados.amount),
      ofertaSemestral: process.env.CAKTO_OFFER_ID_SEMESTRAL?.trim(),
      ofertaTrimestral: process.env.CAKTO_OFFER_ID_TRIMESTRAL?.trim(),
      ofertaAnual: process.env.CAKTO_OFFER_ID_ANUAL?.trim(),
    })

    const nivelPedido = nivelDoPedido({ ofertaId: dados.offer?.id ? String(dados.offer.id) : null, ofertaMax: process.env.CAKTO_OFFER_ID_MAX?.trim() || OFERTA_MAX_PADRAO })

    // Só o necessário fica guardado (sem dados pessoais do comprador).
    const { data: registro, error } = await db.from("billing_events").insert({
      provider: "cakto",
      event: evento,
      order_id: `${pedidoId}${periodo}`,
      user_id: userId,
      status: userId ? status : "sem_vinculo",
      payload: { id: pedidoId, refId: dados.refId ?? null, status, amount: dados.amount ?? null, paymentMethod: dados.paymentMethod ?? null, subscriptionId: assinaturaId || null, acao, dias: diasPedido, nivel: nivelPedido, emailHash: emailComprador ? hashEmailCompra(emailComprador) : null },
    }).select("id").single()
    // Mesmo evento e mesmo pedido já processados: a Cakto reenviou. Não aplica de novo.
    if (error?.code === "23505") continue
    if (error || !registro) return new Response("Não foi possível registrar o evento", { status: 500 })
    if (!userId || acao === "ignorar") continue

    try {
      if (acao === "liberar") {
        await ativarPro(userId, new Date(), diasPedido, nivelPedido)
      }
      else await encerrarPro(userId)
    } catch {
      // Desfaz o registro para que o reenvio do evento (a Cakto não retenta respostas 5xx sozinha) seja aplicado.
      await db.from("billing_events").delete().eq("id", registro.id)
      return new Response("Não foi possível atualizar o plano", { status: 500 })
    }
  }

  return Response.json({ ok: true })
}
