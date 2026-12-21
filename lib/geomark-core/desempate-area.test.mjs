import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url)
const { ordenarCandidatos, pontosPorArea } = require("../../.test-build/geomark-core/fundiario.js")

const mk = (gleba, area) => ({ fonte: "banco", nomeGleba: "G", gleba, lote: "80", areaOficialHa: area, aneis: [], confere: { nome: true, gleba: true, lote: true } })

test("pontosPorArea: casa, perto, longe, sem dado", () => {
  assert.equal(pontosPorArea(40, 40.2), 3)
  assert.equal(pontosPorArea(40, 42), 1)
  assert.equal(pontosPorArea(40, 99.5), -2)
  assert.equal(pontosPorArea(undefined, 99.5), 0)
})
test("lote 80 de 39,6 ha vence o de 99,5 ha mesmo vindo depois", () => {
  const r = ordenarCandidatos([mk("09", 99.5), mk("09", 39.6069)], { lote: "80", areaHa: 39.6 })
  assert.equal(r[0].areaOficialHa, 39.6069)
})
test("sem área do memorial, mantém a ordem original", () => {
  const r = ordenarCandidatos([mk("09", 99.5), mk("09", 39.6)], { lote: "80" })
  assert.equal(r[0].areaOficialHa, 99.5)
})
