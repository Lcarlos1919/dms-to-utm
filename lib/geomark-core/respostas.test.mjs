import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
const { aplicarRespostas } = createRequire(import.meta.url)("../../.test-build/geomark-core/respostas.js")
const perguntas = [
  { id: "datum", texto: "?", opcoes: [{ valor: "SIRGAS 2000", rotulo: "" }, { valor: "SAD69", rotulo: "" }], impacto: "" },
  { id: "fuso", texto: "?", opcoes: [{ valor: "20", rotulo: "" }, { valor: "21", rotulo: "" }], impacto: "" },
]
test("fuso e datum respondidos saem da lista e atualizam os dados", () => {
  const { dados, erros } = aplicarRespostas({ fuso: 21, perguntas, coordenadaMemorial: { este: 1 } }, { fuso: "20", datum: "SAD69" })
  assert.deepEqual(erros, [])
  assert.equal(dados.fuso, 20)
  assert.equal(dados.fusoDeclarado, true)
  assert.equal(dados.coordenadaMemorial.datum, "SAD69")
  assert.equal(dados.datumEscolhido, "SAD69")
  assert.equal(dados.perguntas.length, 0)
})
test("resposta fora das opções é recusada e a pergunta continua", () => {
  const { dados, erros } = aplicarRespostas({ fuso: 21, perguntas }, { fuso: "99" })
  assert.equal(erros.length, 1)
  assert.equal(dados.fuso, 21)
  assert.equal(dados.perguntas.length, 2)
})
