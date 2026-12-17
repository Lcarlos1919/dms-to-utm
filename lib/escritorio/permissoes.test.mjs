import test from "node:test"
import assert from "node:assert/strict"
import { podeAgir, permissoesDoPapel, limparClientes, gerarCodigoConvite, normalizarCodigo } from "./permissoes.ts"

const m = (role, extra = {}) => ({ role, status: "active", ...permissoesDoPapel(role), clients: null, ...extra })

test("dono pode tudo; leitor só vê", () => {
  for (const a of ["view", "edit", "export", "laudo", "delete"]) assert.equal(podeAgir(m("owner"), a, "X"), true)
  assert.equal(podeAgir(m("reader"), "view", null), true)
  assert.equal(podeAgir(m("reader"), "export", null), false)
})
test("editor não exclui nem baixa laudo por padrão", () => {
  assert.equal(podeAgir(m("editor"), "edit", null), true)
  assert.equal(podeAgir(m("editor"), "delete", null), false)
  assert.equal(podeAgir(m("editor"), "laudo", null), false)
})
test("escopo por cliente", () => {
  const e = m("editor", { clients: ["Fazenda Boa"] })
  assert.equal(podeAgir(e, "view", " fazenda  boa".replace(/\s+/g, " ")), true)
  assert.equal(podeAgir(e, "view", "Outro"), false)
  assert.equal(podeAgir(e, "view", null), false)
  assert.equal(podeAgir(m("editor", { clients: [] }), "view", "X"), false)
})
test("pendente e removido não agem; sem ver nega tudo", () => {
  assert.equal(podeAgir(m("editor", { status: "pending" }), "view", null), false)
  assert.equal(podeAgir(m("editor", { status: "removed" }), "view", null), false)
  assert.equal(podeAgir(m("editor", { can_view: false }), "edit", null), false)
  assert.equal(podeAgir(null, "view", null), false)
})
test("limparClientes e código", () => {
  assert.equal(limparClientes(null), null)
  assert.deepEqual(limparClientes([" A ", "A", 3, ""]), ["A"])
  assert.deepEqual(limparClientes("x"), [])
  const c = gerarCodigoConvite(new Uint8Array(12).map((_, i) => i * 7))
  assert.match(c, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
  assert.equal(normalizarCodigo("ab12-cd34 "), "AB12CD34")
})
