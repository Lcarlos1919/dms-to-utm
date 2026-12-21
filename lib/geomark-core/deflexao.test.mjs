import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
const dir = "../../.test-build/geomark-core/"
const require = createRequire(import.meta.url)
const { lerDeflexoes, aplicarDeflexao } = require(dir + "deflexao.js")
const { lerMemorial } = require(dir + "memorial.js")

// Retângulo sintético 30 x 20 m percorrido no sentido horário a partir do azimute 90°.
const texto = `Partindo do vértice P1, segue com azimute de 90°00'00" por uma distância de 30,00 m até o vértice P2, deflete à direita de 90°00'00" e segue por 20,00 m até o vértice P3, deflete à direita de 90°00'00" e segue por 30,00 m até o vértice P4, deflete à direita de 90°00'00" e segue por 20,00 m até o vértice P1.`

test("aritmética da deflexão", () => {
  assert.equal(aplicarDeflexao(90, "direita", 90), 180)
  assert.equal(aplicarDeflexao(10, "esquerda", 30), 340)
})
test("lê deflexões e acumula o azimute", () => {
  const s = lerDeflexoes(texto)
  assert.deepEqual(s.map((x) => [x.de, x.para, x.azimute, x.distancia]), [["P1", "P2", 90, 30], ["P2", "P3", 180, 20], ["P3", "P4", 270, 30], ["P4", "P1", 0, 20]])
})
test("lerMemorial usa deflexões quando nada mais lê, e a poligonal fecha", () => {
  const m = lerMemorial(texto)
  assert.equal(m.segmentos.length, 4)
  assert.equal(m.conferencia?.valido, true)
})
