// Correlação entre pontos de referência (C3b). Textos sintéticos, sem dados de proprietário.
import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const dir = "../../.test-build/geomark-core/"
const { lerMemorial } = require(dir + "memorial.js")
const { correlacionar, qualidadeTexto } = require(dir + "correlacao.js")

const tabela = (extra = "", cab = "Área: 0,0100 ha\nPerímetro: 40,00 m") => `MEMORIAL DESCRITIVO\nImóvel: LOTE 7\nMunicípio: PORTO VELHO U.F: RO\n${cab}\n${extra}
DADOS DO PERÍMETRO
LADOS AZIMUTES COMPRIMENTOS
M-1 M-2 90°00'00" 10,00
M-2 M-3 180°00'00" 10,00
M-3 M-4 270°00'00" 10,00
M-4 M-1 0°00'00" 10,00`
const ids = (m, estado) => m.leitura.correlacao.cruzamentos.filter((c) => c.estado === estado).map((c) => c.id)

test("pontos que batem: sem conflito e pontuação alta", () => {
  const m = lerMemorial(tabela())
  const c = m.leitura.correlacao
  assert.ok(c, "correlação presente")
  assert.equal(c.conflitos, 0)
  assert.ok(c.pontuacao >= 90)
  assert.ok(ids(m, "ok").includes("encadeamento_marcos"))
})

test("área declarada em m² lida como ha: fator 10.000 vira conflito com reparo", () => {
  const m = lerMemorial(tabela("", "Área: 100,0000 ha\nPerímetro: 40,00 m"))
  assert.ok(ids(m, "conflito").includes("area_declarada_calculada"))
  assert.ok(m.leitura.correlacao.reparos.some((r) => /unidade/i.test(r)))
})

test("perímetro × soma: conflito quando divergem", () => {
  const m = lerMemorial(tabela("", "Área: 0,0100 ha\nPerímetro: 52,00 m"))
  assert.ok(ids(m, "conflito").includes("perimetro_soma"))
})

test("coordenadas fora da UF declarada e MC incompatível", () => {
  const t = tabela("Meridiano Central 51° WGr. Fuso 22\n")
  const m = lerMemorial(t)
  m.coordenadas = { "M-1": { lat: -9.9, lon: -63.0 }, "M-2": { lat: -9.9, lon: -63.0 } }
  const c = correlacionar(t, m, "tabela_lados", undefined)
  assert.equal(c.cruzamentos.find((x) => x.id === "coordenadas_uf").estado, "ok")
  assert.equal(c.cruzamentos.find((x) => x.id === "meridiano_central").estado, "conflito")
  m.uf = "BA"
  assert.equal(correlacionar(t, m, "tabela_lados").cruzamentos.find((x) => x.id === "coordenadas_uf").estado, "conflito")
})

test("documento antigo sem datum: sugere perguntar ao usuário", () => {
  const m = lerMemorial(tabela("Porto Velho, 12 de março de 1983\n"))
  assert.ok(ids(m, "alerta").includes("datum_epoca"))
})

test("quantidade declarada de vértices × lados lidos", () => {
  const m = lerMemorial(tabela("O imóvel possui 6 vértices.\n"))
  assert.ok(ids(m, "conflito").includes("quantidade_vertices"))
  const ok = lerMemorial(tabela("O imóvel possui 4 vértices.\n"))
  assert.ok(ids(ok, "ok").includes("quantidade_vertices"))
})

test("páginas: 'Página 1 de 3' sem as demais gera alerta", () => {
  const m = lerMemorial(tabela("Página 1 de 3\n"))
  assert.ok(ids(m, "alerta").includes("paginas"))
})

test("ha-a-ca conferido com a área lida", () => {
  const m = lerMemorial(tabela("Área: 12ha 34a 56ca\n", "Área: 1,2000 ha\nPerímetro: 40,00 m"))
  assert.ok(ids(m, "conflito").includes("area_ha_a_ca"))
})

test("qualidade do texto: PDF limpo é 'texto'; lixo vira ocr_ruim", () => {
  assert.equal(qualidadeTexto("Memorial descritivo do imóvel rural localizado no município de Porto Velho, com área total declarada e perímetro fechado. ".repeat(4)).origem, "texto")
  assert.equal(qualidadeTexto("| ¬ ~ M 1 | a ¬ b | c ~ d | e \\ f | 1 x 2 | ^ _ { } ".repeat(10)).origem, "ocr_ruim")
})

test("conflito decisivo tira a confiança 'alta'", () => {
  const m = lerMemorial(tabela("", "Área: 100,0000 ha\nPerímetro: 40,00 m"))
  assert.notEqual(m.leitura.confianca, "alta")
})

test("UF deduzida do município quando o cabeçalho não traz (IBGE)", () => {
  const t = tabela().replace("Município: PORTO VELHO U.F: RO", "Município: Curvelo")
  const m = lerMemorial(t)
  assert.equal(m.uf, "MG")
  assert.ok(m.avisos.some((a) => /UF MG deduzida/.test(a)))
})
