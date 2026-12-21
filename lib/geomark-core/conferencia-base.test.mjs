import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url)
const { detectarEmpate, validarGeometriaBase, medirAnel } = require("../../.test-build/geomark-core/conferencia-base.js")
const mk = (gleba, nome, area, id) => ({ fonte: "banco", feicaoId: id, nomeGleba: nome, gleba, lote: "80", areaOficialHa: area, aneis: [], confere: { nome: true, gleba: true, lote: true } })

test("empate real: glebas diferentes com área parecida", () => {
  const r = detectarEmpate([mk("09", "RIO BRANCO", 40, "a"), mk("12", "PIC JY", 41, "b")], 40.5)
  assert.equal(r.empate, true)
  assert.equal(r.alternativas.length, 2)
})
test("sem empate quando a área separa", () => {
  assert.equal(detectarEmpate([mk("09", "RIO BRANCO", 39.6, "a"), mk("12", "PIC JY", 99.5, "b")], 39.6).empate, false)
})
test("partes da mesma gleba não são empate", () => {
  assert.equal(detectarEmpate([mk("09", "RIO BRANCO", 40, "a"), mk("9", "Rio Branco", 40, "b")], 40).empate, false)
})
test("validarGeometriaBase: quadrado 100x100 = 1 ha", () => {
  const q = [[0, 0], [100, 0], [100, 100], [0, 100]]
  assert.equal(medirAnel(q).areaM2, 10000)
  assert.deepEqual(validarGeometriaBase(q, 1, 400).avisos, [])
  const r = validarGeometriaBase(q, 2, 400)
  assert.match(r.sugestao, /perímetro bate/)
  assert.match(validarGeometriaBase(q, 1, 600).sugestao, /área bate/)
  assert.match(validarGeometriaBase(q, 5, 900).sugestao, /outro lote/)
})
