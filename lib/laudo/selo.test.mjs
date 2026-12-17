import assert from "node:assert/strict"
import test from "node:test"
import { conferir } from "./conferencia.ts"
import { calcularSelo } from "./selo.ts"

const v = (codigo, vante, este, norte, az, d, editado = false) => ({ codigo, vante, este, norte, azimuteMemorial: az, distanciaMemorial: d, editado })
const quadrado = [v("A", "B", 0, 0, 90, 100), v("B", "C", 100, 0, 0, 100), v("C", "D", 100, 100, 270, 100), v("D", "A", 0, 100, 180, 100)]

test("quadrado perfeito com área declarada igual: alta", () => {
  const s = calcularSelo({ resultado: conferir(quadrado), areaDeclaradaHa: 1 })
  assert.equal(s.nivel, "alta")
  assert.equal(s.difAreaPct, 0)
})
test("aviso de leitura rebaixa para média", () => {
  assert.equal(calcularSelo({ resultado: conferir(quadrado), avisos: ["datum assumido"] }).nivel, "media")
})
test("área 3% maior que a declarada: baixa", () => {
  const s = calcularSelo({ resultado: conferir(quadrado), areaDeclaradaHa: 0.97 })
  assert.equal(s.nivel, "baixa")
})
test("distância errada em um lado de quatro: média/baixa conforme fração", () => {
  const q = quadrado.map((x, i) => (i === 0 ? { ...x, distanciaMemorial: 80 } : x))
  assert.notEqual(calcularSelo({ resultado: conferir(q) }).nivel, "alta")
})
