import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
const r = createRequire(import.meta.url)("../../.test-build/geomark-core/regioes.js")

test("fusos e meridianos de RO, MT e PA", () => {
  assert.deepEqual(r.REGIOES.MT.fusos, [20, 21, 22])
  assert.deepEqual(r.REGIOES.PA.fusos, [21, 22, 23])
  assert.equal(r.meridianoCentral(21), -57)
  assert.equal(r.meridianoCentral(22), -51)
  assert.equal(r.fusoDaLongitude(-56.1), 21)
  assert.equal(r.fusoDaLongitude(-48.5), 22)
})
test("fuso sugerido e avisos", () => {
  assert.equal(r.fusoSugerido("PA", 20), 22)
  assert.equal(r.fusoSugerido(undefined, 20), 20)
  assert.equal(r.avisosDeFuso("MT", 21, true).length, 0)
  assert.equal(r.avisosDeFuso("MT", 21, false).length, 1)
  assert.match(r.avisosDeFuso("PA", 20, true)[0], /não é o usual/)
  assert.equal(r.avisosDeFuso("RO", 20, false).length, 0)
})
test("base fundiária só cobre RO; UF desconhecida tenta", () => {
  assert.equal(r.baseCobreUf("RO"), true)
  assert.equal(r.baseCobreUf("MT"), false)
  assert.equal(r.baseCobreUf("PA"), false)
  assert.equal(r.baseCobreUf(undefined), true)
  assert.match(r.motivoSemBase("PA"), /ITERPA/)
})
