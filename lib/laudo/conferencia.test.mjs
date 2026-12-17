import assert from "node:assert/strict"
import test from "node:test"
import { conferir, dmsParaGraus } from "./conferencia.ts"

const quadrado = [
  { codigo: "A", vante: "B", este: 0, norte: 0, azimuteMemorial: 90, distanciaMemorial: 100, editado: false },
  { codigo: "B", vante: "C", este: 100, norte: 0, azimuteMemorial: 0, distanciaMemorial: 100, editado: false },
  { codigo: "C", vante: "D", este: 100, norte: 100, azimuteMemorial: 270, distanciaMemorial: 100, editado: false },
  { codigo: "D", vante: "A", este: 0, norte: 100, azimuteMemorial: 180, distanciaMemorial: 100, editado: false },
]

test("quadrado perfeito confere", () => {
  const r = conferir(quadrado)
  assert.equal(r.areaM2, 10000)
  assert.equal(r.divergencias, 0)
  assert.ok(r.erroFechamento < 1e-9)
  assert.equal(r.veredito, "conferido")
})

test("distância errada no memorial é divergente", () => {
  const v = quadrado.map((x) => ({ ...x }))
  v[0].distanciaMemorial = 100.5
  const r = conferir(v)
  assert.equal(r.divergencias, 1)
  assert.equal(r.veredito, "atencao")
  assert.ok(r.erroFechamento > 0.4)
})

test("vértice editado pede atenção", () => {
  const v = quadrado.map((x) => ({ ...x }))
  v[2].editado = true
  assert.equal(conferir(v).veredito, "atencao")
})

test("diferença de distância em % e leitura de azimute DMS", () => {
  const v = quadrado.map((x, i) => (i === 0 ? { ...x, distanciaMemorial: 101 } : x))
  const l = conferir(v).lados[0]
  assert.ok(Math.abs(l.difDistancia - 1) < 1e-9)
  assert.ok(Math.abs(l.difDistanciaPct - (1 / 101) * 100) < 1e-9)
  assert.ok(Math.abs(dmsParaGraus("270°40'13,0\"") - (270 + 40 / 60 + 13 / 3600)) < 1e-9)
  assert.equal(dmsParaGraus(""), null)
})
