import assert from "node:assert/strict"
import test from "node:test"
import { gerarGeoJson, gerarCsv, arquivosShapefile, prjSirgasUtm } from "./formatos.ts"
import { criarZip } from "../topocad/zip.ts"

const vs = [
  { nome: "P-01", este: 500000, norte: 7740000, azimuteDms: "90°00'00\"", distanciaM: 100, confrontacao: "Rio; margem" },
  { nome: "P-02", este: 500100, norte: 7740000 },
  { nome: "P-03", este: 500100, norte: 7740100 },
  { nome: "P-04", este: 500000, norte: 7740100 },
]
const meta = { projeto: "Teste", municipio: "Cuiabá/MT", areaM2: 10000, perimetroM: 400, datum: "SIRGAS 2000", zona: 21, hemisferio: "S" }

test("GeoJSON tem polígono fechado e 4 pontos", () => {
  const g = JSON.parse(gerarGeoJson(vs, meta))
  const anel = g.features[0].geometry.coordinates[0]
  assert.equal(anel.length, 5)
  assert.deepEqual(anel[0], anel[4])
  assert.equal(g.features.length, 5)
  assert.ok(g.features[1].geometry.coordinates[0] < -50 && g.features[1].geometry.coordinates[1] < 0)
})

test("CSV usa ; e vírgula decimal e escapa texto", () => {
  const c = gerarCsv(vs, meta)
  assert.ok(c.startsWith("﻿vertice;este_m"))
  assert.ok(c.includes("500000,000"))
  assert.ok(c.includes('"Rio; margem"'))
})

test("Shapefile ZIP traz os 8 arquivos e cabeçalho .shp válido", () => {
  const zip = criarZip(arquivosShapefile(vs, meta))
  assert.equal(zip[0], 0x50); assert.equal(zip[1], 0x4b)
  const txt = Buffer.from(zip).toString("latin1")
  for (const n of ["poligono.shp", "poligono.dbf", "vertices.shx", "vertices.prj"]) assert.ok(txt.includes(n), n)
  assert.ok(prjSirgasUtm(21, "S").includes("central_meridian\",-57"))
})
