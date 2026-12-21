import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
const { escolherMelhor, pontuarLeitura } = createRequire(import.meta.url)("../../.test-build/geomark-core/candidatos.js")
const seg = { de: "A", para: "B", azimute: 1, azimuteTexto: "1", tipo: "azimute", distancia: 1 }
const cand = (n, valido, confianca) => ({ segmentos: Array(n).fill(seg), avisos: [], conferencia: { valido, problemas: valido ? [] : ["x"] }, leitura: { confianca } })

test("quem fecha vence mesmo com menos segmentos; vazio perde; empate fica com o primeiro", () => {
  assert.equal(escolherMelhor([cand(30, false, "baixa"), cand(4, true, "alta")]), 1)
  assert.equal(escolherMelhor([null, cand(0, true, "alta"), cand(3, false, "baixa")]), 2)
  assert.equal(escolherMelhor([cand(4, true, "alta"), cand(4, true, "alta")]), 0)
  assert.equal(escolherMelhor([null, cand(0, false)]), -1)
  assert.ok(pontuarLeitura(cand(4, true, "alta")) > pontuarLeitura(cand(4, true, "media")))
})
