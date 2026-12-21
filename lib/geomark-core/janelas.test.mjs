import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url)
const { classificarPaginas, candidatosDePaginas } = require("../../.test-build/geomark-core/janelas.js")
const { lerMemorial } = require("../../.test-build/geomark-core/memorial.js")
const { escolherMelhor } = require("../../.test-build/geomark-core/candidatos.js")

// Sintético: quadrado de 100 m. Lados por prosa de azimute.
const cab = "Imóvel: LOTE 7 GLEBA 3 Município: EXEMPLO U.F: RO Perímetro (m): 400,00 m Área: 1,0000 ha"
const lados = `DESCRIÇÃO DO PERÍMETRO: Inicia-se no vértice M - 01, segue confrontando com a Rua A com azimute de 90º00'00" por uma distância de 100,00 m, até o vértice M - 02, segue confrontando com a Rua B com azimute de 180º00'00" por uma distância de 100,00 m, até o vértice M - 03, segue confrontando com o lote 8 com azimute de 270º00'00" por uma distância de 100,00 m, até o vértice M - 04, segue confrontando com o lote 6 com azimute de 0º00'00" por uma distância de 100,00 m, até o vértice M - 01.`
const art = "ANOTAÇÃO DE RESPONSABILIDADE TÉCNICA CREA Contratante Obra Serviço Valor Taxa Data Assinatura Profissional Registro Protocolo Declaração"

test("classifica capa/ART como ruído e páginas de lados como geometria", () => {
  const c = classificarPaginas([art, cab, lados, ""])
  assert.deepEqual(c.map((x) => x.classe), ["ruido", "cabecalho", "geometria", "vazia"])
})
test("PDF de 4 páginas: candidatos só com páginas úteis leem o memorial", () => {
  const pags = [art, cab, lados, art]
  const cands = candidatosDePaginas(pags)
  assert.ok(cands.length >= 1)
  assert.deepEqual(cands[0].paginas, [2, 3])
  const lidos = cands.map((c) => lerMemorial(c.texto))
  const i = escolherMelhor(lidos)
  assert.ok(i >= 0)
  assert.equal(lidos[i].segmentos.length, 4)
})
test("PDF de 1 página ou sem geometria não gera candidatos", () => {
  assert.deepEqual(candidatosDePaginas([lados]), [])
  assert.deepEqual(candidatosDePaginas([art, art]), [])
})
