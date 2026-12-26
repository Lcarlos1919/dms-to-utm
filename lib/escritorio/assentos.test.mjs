import test from "node:test"
import assert from "node:assert/strict"
import { assentosLivres, podeConvidar, podeEntrar, totalDeAssentos } from "./assentos.ts"

const uso = (membrosAtivos, pendentes = 0, convitesPorEmail = 0) => ({ membrosAtivos, pendentes, convitesPorEmail })

test("total inválido cai no padrão (3) e respeita o teto", () => {
  assert.equal(totalDeAssentos(null), 3)
  assert.equal(totalDeAssentos(0), 3)
  assert.equal(totalDeAssentos(NaN), 3)
  assert.equal(totalDeAssentos(5.9), 5)
  assert.equal(totalDeAssentos(999), 50)
})
test("pendentes e convites por e-mail reservam vaga", () => {
  assert.equal(assentosLivres(3, uso(1)), 2)
  assert.equal(assentosLivres(3, uso(1, 1, 1)), 0)
  assert.equal(assentosLivres(3, uso(5)), 0)
})
test("convidar exige vaga livre", () => {
  assert.equal(podeConvidar(3, uso(2)), true)
  assert.equal(podeConvidar(3, uso(2, 0, 1)), false)
})
test("aceitar: por e-mail usa a vaga reservada; por link precisa de vaga livre", () => {
  assert.equal(podeEntrar(3, uso(2, 0, 1), true), true)
  assert.equal(podeEntrar(3, uso(3, 0, 0), false), false)
  assert.equal(podeEntrar(3, uso(2, 0, 0), false), true)
  assert.equal(podeEntrar(3, uso(2, 1, 0), false), false)
})
