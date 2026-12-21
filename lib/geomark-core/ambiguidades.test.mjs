import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
const dir = "../../.test-build/geomark-core/"
const require = createRequire(import.meta.url)
const { detectarAmbiguidades } = require(dir + "ambiguidades.js")
const r = require(dir + "regioes.js")

const base = { formato: "tabela_lados", uf: "RO", fuso: 20, fusoDeclarado: false, temCoordenadas: false }

test("RO sem datum: pergunta datum (SAD69 sugerido), sem pergunta de fuso", () => {
  const p = detectarAmbiguidades(base)
  assert.deepEqual(p.map((x) => x.id), ["datum"])
  assert.equal(p[0].opcoes.find((o) => o.sugerida).valor, "SAD69")
})
test("MT sem fuso declarado: pergunta fuso com 20/21/22 e sugestão 21", () => {
  const p = detectarAmbiguidades({ ...base, uf: "MT", datumDeclarado: "SIRGAS 2000" })
  assert.deepEqual(p.map((x) => x.id), ["fuso"])
  assert.deepEqual(p[0].opcoes.map((o) => o.valor), ["20", "21", "22"])
  assert.equal(p[0].opcoes.find((o) => o.sugerida).valor, "21")
})
test("SIGEF com datum e fuso declarados: nada a perguntar; várias partes: pergunta parte", () => {
  const ok = { formato: "sigef_tabela", datumDeclarado: "SIRGAS 2000", uf: "RO", fuso: 20, fusoDeclarado: true, temCoordenadas: true }
  assert.equal(detectarAmbiguidades(ok).length, 0)
  const p = detectarAmbiguidades({ ...ok, partes: ["PARTE 01", "PARTE 02"] })
  assert.deepEqual(p.map((x) => x.id), ["parte"])
  assert.equal(detectarAmbiguidades({ ...ok, partes: ["PARTE 01", "PARTE 02"], parteEscolhida: "PARTE 02" }).length, 0)
})
test("Brasil inteiro como dado: fusos por UF", () => {
  assert.deepEqual(r.fusosDaUf("AC"), [18, 19])
  assert.deepEqual(r.fusosDaUf("SP"), [22, 23])
  assert.deepEqual(r.fusosDaUf("CE"), [24])
  assert.deepEqual(r.fusosDaUf("AM"), [18, 19, 20, 21])
  assert.deepEqual(r.fusosDaUf("RO"), [20])
  assert.deepEqual(r.fusosDaUf("XX"), [])
  assert.equal(r.fusoSugerido("GO", 20), 22)
  assert.equal(r.avisosDeFuso("SP", 22, true).length, 0)
  assert.match(r.avisosDeFuso("CE", 22, true)[0], /não é o usual/)
})
