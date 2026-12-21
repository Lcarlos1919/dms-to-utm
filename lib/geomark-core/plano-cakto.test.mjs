// Regras do plano Grátis/Pro e validação da assinatura dos webhooks da Cakto.
import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
import { createHmac } from "node:crypto"

const require = createRequire(import.meta.url)
const plano = require("../../.test-build/geomark-core/plano.js")
const cakto = require("../../.test-build/geomark-core/cakto.js")

const agora = new Date("2026-11-25T12:00:00Z")
const DIA = 24 * 60 * 60 * 1000

test("grátis: 3 memoriais no total, de qualquer tipo", () => {
  const s = plano.calcularSituacao({ plan: "free" }, ["azimute"], agora)
  assert.equal(s.plano, "gratis")
  assert.equal(s.totalUsado, 1)
  assert.equal(s.totalLimite, 3)
  assert.equal(s.podeCriar, true)
  assert.equal(plano.motivoBloqueio(s, "azimute", false), null, "sem limite por tipo")
  assert.equal(plano.motivoBloqueio(s, "ocr", false), null)
  assert.equal(plano.motivoBloqueio(s, "comum", false), null)
})

test("grátis: esgotado o total de 3, bloqueia qualquer categoria", () => {
  const s = plano.calcularSituacao({ plan: "free" }, ["comum", "ocr", "ocr"], agora)
  assert.equal(s.podeCriar, false)
  assert.match(plano.motivoBloqueio(s, "comum", false), /Assine o Pro/)
})

test("grátis: reprocessar um projeto já contado não cobra de novo", () => {
  const s = plano.calcularSituacao({ plan: "free" }, ["azimute", "ocr", "ocr"], agora)
  assert.equal(plano.motivoBloqueio(s, "azimute", true), null)
})

test("bônus de créditos aumenta o total grátis", () => {
  const s = plano.calcularSituacao({ plan: "free", bonus_credits: 2 }, ["comum", "comum", "comum"], agora)
  assert.equal(s.totalLimite, 5)
  assert.equal(s.podeCriar, true)
})

test("pro ativo: ilimitado e com dias restantes", () => {
  const expira = new Date(agora.getTime() + 10 * DIA).toISOString()
  const s = plano.calcularSituacao({ plan: "pro", plan_expires_at: expira }, ["azimute", "ocr", "ocr", "comum", "comum", "comum"], agora)
  assert.equal(s.plano, "pro")
  assert.equal(s.totalLimite, null)
  assert.equal(s.diasRestantes, 10)
  assert.equal(s.podeCriar, true)
  assert.equal(plano.motivoBloqueio(s, "azimute", false), null)
})

test("pro expirado volta para grátis, com o uso já contado", () => {
  const expira = new Date(agora.getTime() - DIA).toISOString()
  const s = plano.calcularSituacao({ plan: "pro", plan_expires_at: expira }, ["comum", "comum", "comum"], agora)
  assert.equal(s.plano, "gratis")
  assert.equal(s.podeCriar, false)
})

test("30 dias: compra soma a partir de agora; renovação antes do fim soma ao fim atual", () => {
  const novo = plano.fimDoProApos(null, agora)
  assert.equal(novo.getTime() - agora.getTime(), 30 * DIA)
  const ainda = new Date(agora.getTime() + 5 * DIA).toISOString()
  assert.equal(plano.fimDoProApos(ainda, agora).getTime() - agora.getTime(), 35 * DIA)
})

const segredo = "segredo-de-teste"
const corpo = JSON.stringify({ secret: "x", event: "purchase_approved", data: { id: "abc" } })
const assina = (ts, c = corpo) => `v1=${createHmac("sha256", segredo).update(`${ts}.`).update(c).digest("hex")}`
const ts = String(Math.floor(agora.getTime() / 1000))

test("assinatura da Cakto: aceita a assinatura correta dentro da janela", () => {
  assert.equal(cakto.verificarAssinaturaCakto({ corpo, timestamp: ts, assinatura: assina(ts), segredo, agora: agora.getTime() }), true)
})

test("assinatura da Cakto: rejeita corpo alterado, segredo errado, falta de header e entrega antiga", () => {
  const base = { segredo, agora: agora.getTime() }
  assert.equal(cakto.verificarAssinaturaCakto({ ...base, corpo: corpo + " ", timestamp: ts, assinatura: assina(ts) }), false)
  assert.equal(cakto.verificarAssinaturaCakto({ ...base, corpo, timestamp: ts, assinatura: assina(ts).replace(/.$/, "0") }), false)
  assert.equal(cakto.verificarAssinaturaCakto({ ...base, corpo, timestamp: null, assinatura: assina(ts) }), false)
  assert.equal(cakto.verificarAssinaturaCakto({ ...base, corpo, timestamp: ts, assinatura: null }), false)
  const antiga = String(Math.floor(agora.getTime() / 1000) - 3600)
  assert.equal(cakto.verificarAssinaturaCakto({ ...base, corpo, timestamp: antiga, assinatura: assina(antiga) }), false)
})

test("assinatura da Cakto: aceita quando uma das versões separadas por vírgula bate", () => {
  const combinada = `v2=0000,${assina(ts)}`
  assert.equal(cakto.verificarAssinaturaCakto({ corpo, timestamp: ts, assinatura: combinada, segredo, agora: agora.getTime() }), true)
})

const mensagens = require("../../.test-build/geomark-core/mensagens.js")
test("erros para o usuário: sem código técnico nem detalhe interno", () => {
  assert.equal(mensagens.mensagemParaUsuario("NENHUM_VERTICE").includes("NENHUM_VERTICE"), false)
  assert.match(mensagens.mensagemParaUsuario("LIMITE_PLANO"), /Assine o Pro/)
  assert.match(mensagens.mensagemParaUsuario("CODIGO_QUE_NAO_EXISTE"), /suporte/)
  assert.match(mensagens.mensagemParaUsuario(null), /suporte/)
})

test("webhook: decide a ação por evento, produto e estorno prévio", () => {
  const base = { status: "paid", offerType: "main", produtoId: "p1", produtoEsperado: "p1" }
  assert.equal(cakto.decidirAcao({ ...base, evento: "purchase_approved" }), "liberar")
  assert.equal(cakto.decidirAcao({ ...base, evento: "subscription_renewed" }), "liberar")
  assert.equal(cakto.decidirAcao({ ...base, evento: "purchase_approved", pedidoJaRevogado: true }), "ignorar")
  assert.equal(cakto.decidirAcao({ ...base, evento: "purchase_approved", status: "waiting_payment" }), "ignorar")
  assert.equal(cakto.decidirAcao({ ...base, evento: "refund", status: "refunded" }), "revogar")
  assert.equal(cakto.decidirAcao({ ...base, evento: "chargeback" }), "revogar")
  assert.equal(cakto.decidirAcao({ ...base, evento: "subscription_canceled" }), "ignorar")
  assert.equal(cakto.decidirAcao({ ...base, evento: "pix_gerado" }), "ignorar")
  assert.equal(cakto.decidirAcao({ ...base, evento: "purchase_approved", produtoId: "outro" }), "ignorar")
  assert.equal(cakto.decidirAcao({ ...base, evento: "purchase_approved", offerType: "orderbump" }), "ignorar")
  assert.equal(cakto.decidirAcao({ evento: "purchase_approved", status: "paid" }), "liberar", "sem CAKTO_PRODUCT_ID não filtra produto")
})

test("escaparLike neutraliza curingas", () => {
  assert.equal(cakto.escaparLike("a_b%c@x.com"), "a\\_b\\%c@x.com")
})

test("Pro vitalício (admin): sem contagem regressiva e renovação não encurta", () => {
  const perfil = { plan: "pro", plan_expires_at: "2999-12-31T23:59:59.000Z" }
  const s = plano.calcularSituacao(perfil, [], agora)
  assert.equal(s.plano, "pro")
  assert.equal(s.vitalicio, true)
  assert.equal(s.diasRestantes, null)
  assert.equal(plano.fimDoProApos(perfil.plan_expires_at, agora, 180).toISOString(), "2999-12-31T23:59:59.000Z")
})

test("Pro com dias: contagem regressiva e soma da oferta semestral", () => {
  const fim = new Date(agora.getTime() + 10 * DIA).toISOString()
  const s = plano.calcularSituacao({ plan: "pro", plan_expires_at: fim }, [], agora)
  assert.equal(s.vitalicio, false)
  assert.equal(s.diasRestantes, 10)
  assert.equal(plano.fimDoProApos(fim, agora, 180).getTime(), agora.getTime() + 190 * DIA)
})

test("webhook: oferta semestral libera 180 dias, mensal 30", () => {
  assert.equal(cakto.diasDoPedido({ ofertaId: "ftkss9q" }), 180)
  assert.equal(cakto.diasDoPedido({ ofertaId: "ehy6iz8" }), 30)
  assert.equal(cakto.diasDoPedido({ valor: 349.99 }), 180)
  assert.equal(cakto.diasDoPedido({ valor: 69.99 }), 30)
})

test("webhook: trimestral libera 90 dias e anual 365, por oferta ou por valor", () => {
  assert.equal(cakto.diasDoPedido({ ofertaId: "tn8tnkp" }), 90)
  assert.equal(cakto.diasDoPedido({ ofertaId: "327c678" }), 365)
  assert.equal(cakto.diasDoPedido({ valor: 189.99 }), 90)
  assert.equal(cakto.diasDoPedido({ valor: 599.99 }), 365)
  assert.equal(cakto.diasDoPedido({ ofertaId: "outra", ofertaAnual: "outra" }), 365)
})

test("Pro sem data de fim (legado do admin) segue ativo, mas não aparece como vitalício", () => {
  const s = plano.calcularSituacao({ plan: "pro", plan_expires_at: null }, [], agora)
  assert.equal(s.plano, "pro")
  assert.equal(s.vitalicio, false)
  assert.equal(s.semDataFim, true)
  assert.equal(s.nomePlano, "Pro")
  assert.equal(s.podeCriar, true)
})

test("nome do plano pela duração: mensal, trimestral, semestral, anual e vitalício", () => {
  const nome = (dias) => plano.calcularSituacao({ plan: "pro", plan_started_at: agora.toISOString(), plan_expires_at: new Date(agora.getTime() + dias * DIA).toISOString() }, [], agora).nomePlano
  assert.equal(nome(30), "Mensal")
  assert.equal(nome(90), "Trimestral")
  assert.equal(nome(180), "Semestral")
  assert.equal(nome(365), "Anual")
  assert.equal(plano.calcularSituacao({ plan: "pro", plan_expires_at: "2999-12-31T23:59:59.000Z" }, [], agora).nomePlano, "Vitalício")
})

test("preços dos planos terminam em ,99 e a oferta da Cakto fica R$ 0,99 abaixo", () => {
  for (const o of Object.values(cakto.OFERTAS_PRO)) {
    assert.equal(Math.round(o.valor * 100) % 100, 99)
    assert.equal(Math.round((o.valor - o.precoCakto) * 100), 99)
  }
})

test("hash do e-mail da compra ignora maiúsculas e espaços", () => {
  assert.equal(cakto.hashEmailCompra(" Joao@Exemplo.com "), cakto.hashEmailCompra("joao@exemplo.com"))
  assert.match(cakto.hashEmailCompra("a@b.c"), /^[0-9a-f]{64}$/)
})

test("avisoDeUso: avisa no último memorial grátis e no limite; Pro sem aviso", () => {
  const g = (usado) => plano.avisoDeUso({ plano: "gratis", totalUsado: usado, totalLimite: 3 })
  assert.equal(g(1).nivel, "ok")
  assert.equal(g(2).nivel, "ultimo")
  assert.equal(g(3).nivel, "limite")
  assert.equal(plano.avisoDeUso({ plano: "pro", totalUsado: 99, totalLimite: null }).mensagem, null)
})

test("Pro tem limite mensal de 100 e Max de 500; reprocessar não bloqueia", () => {
  const agora = new Date("2026-12-10T12:00:00Z")
  const fim = "2027-01-10T00:00:00Z"
  const pro = plano.calcularSituacao({ plan: "pro", plan_expires_at: fim }, [], agora, 99)
  assert.equal(pro.nivel, "pro")
  assert.equal(pro.limiteMes, 100)
  assert.equal(pro.podeCriar, true)
  const cheio = plano.calcularSituacao({ plan: "pro", plan_expires_at: fim }, [], agora, 100)
  assert.equal(cheio.podeCriar, false)
  assert.match(plano.motivoBloqueio(cheio, "comum", false), /Max/)
  assert.equal(plano.motivoBloqueio(cheio, "comum", true), null, "projeto já contado reprocessa")
  const max = plano.calcularSituacao({ plan: "pro", plan_tier: "max", plan_expires_at: fim }, [], agora, 100)
  assert.equal(max.nivel, "max")
  assert.equal(max.limiteMes, 500)
  assert.equal(max.podeCriar, true)
  assert.equal(plano.avisoMensal(plano.calcularSituacao({ plan: "pro", plan_expires_at: fim }, [], agora, 92)), "Restam 8 memoriais neste mês.")
  assert.equal(plano.calcularSituacao({ plan: "free" }, [], agora).nivel, "gratis")
})

test("limite mensal do Pro sobe com o período; vitalício é ilimitado", () => {
  const agora = new Date("2026-12-10T12:00:00Z")
  const dia = 86_400_000
  const lim = (meses, extra = {}) => plano.calcularSituacao({ plan: "pro", plan_period_months: meses, plan_expires_at: "2027-12-10T00:00:00Z", ...extra }, [], agora, 0).limiteMes
  assert.deepEqual([1, 3, 6, 12].map((m) => lim(m)), [100, 120, 160, 240])
  // Conta antiga sem período gravado: deduz pela duração início → fim.
  const ini = agora.getTime()
  const antigo = (dias) => plano.calcularSituacao({ plan: "pro", plan_started_at: new Date(ini).toISOString(), plan_expires_at: new Date(ini + dias * dia).toISOString() }, [], agora, 0).limiteMes
  assert.deepEqual([30, 90, 180, 365].map(antigo), [100, 120, 160, 240])
  assert.equal(plano.mesesDoPedido(90), 3)
  assert.equal(plano.mesesDoPedido(365), 12)
  // Max segue 500, qualquer período.
  assert.equal(lim(12, { plan_tier: "max" }), 500)
  // Vitalício e Pro antigo sem data de fim: sem limite, nunca bloqueia.
  const vit = plano.calcularSituacao({ plan: "pro", plan_expires_at: plano.FIM_VITALICIO }, [], agora, 99999)
  assert.equal(vit.limiteMes, null)
  assert.equal(vit.ilimitado, true)
  assert.equal(vit.podeCriar, true)
  assert.equal(plano.motivoBloqueio(vit, "comum", false), null)
  assert.equal(plano.avisoMensal(vit), null)
  const semFim = plano.calcularSituacao({ plan: "pro" }, [], agora, 99999)
  assert.equal(semFim.ilimitado, true)
})
