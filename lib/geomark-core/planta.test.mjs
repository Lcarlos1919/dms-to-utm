// Planta Sigef (só cabeçalho, desenho em imagem). Fixture sintética: nomes, CPF e matrícula fictícios.
import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { ehPlantaSigef, lerRodapePlanta, conferirPlantaComMemorial } = require("../../.test-build/geomark-core/planta.js")
const { mensagemParaUsuario } = require("../../.test-build/geomark-core/mensagens.js")

const PLANTA = [
  "Peça técnica prévia para instrução processual e/ou verificação de dados. Documento sem validade para fins de atendimento ao disposto no § 3º do art. 176",
  "da Lei 6.015/1973.",
  "Denominação: Natureza da Área:",
  "LOTE 11-B, GLEBA 12, GLEBA RIO BRANCO, SETOR SÃO MIGUEL - . Particular",
  "Proprietário(a): CPF/CNPJ:",
  "FULANO DE TAL 000.000.000-00",
  "Matrícula: Código INCRA/SNCR:",
  "00000 0000000000000",
  "Área (Sistema Geodésico Local)*: Perímetro: Sistema Geodésico: Sistema de Coordenadas: Escala: Formato:",
  "3,6313 ha 1.414,38 m SIRGAS 2000 Lat./Long. - não projetado 1:25000 A4",
  "Esta planta foi gerada automaticamente pelo Sigef com base nas informações transmitidas e assinadas digitalmente pelo(a) Responsável Técnico(a) (Credenciado(a)).",
].join("\n")

test("reconhece planta do Sigef e lê área e perímetro", () => {
  assert.equal(ehPlantaSigef(PLANTA), true)
  const r = lerRodapePlanta(PLANTA)
  assert.equal(r.areaHa, 3.6313)
  assert.equal(r.perimetroM, 1414.38)
  assert.equal(r.lote, "11-B")
  assert.equal(r.gleba, "12")
})

test("lê proprietário e matrícula do cabeçalho e nunca o CPF", () => {
  const r = lerRodapePlanta(PLANTA)
  assert.equal(r.proprietario, "FULANO DE TAL")
  assert.equal(r.matricula, "00000")
  assert.ok(!JSON.stringify(r).includes("000.000.000"))
  // ordem do texto trocada (valor antes do rótulo seguinte) e matrícula com ponto
  const r2 = lerRodapePlanta("Proprietário(a): MARIA SOUZA CPF/CNPJ: 111.111.111-11 Matrícula: 12.857 Código INCRA/SNCR: 1")
  assert.equal(r2.proprietario, "MARIA SOUZA")
  assert.equal(r2.matricula, "12.857")
})

test("memorial com coordenadas não é tomado por planta", () => {
  assert.equal(ehPlantaSigef("MEMORIAL DESCRITIVO\nVértice M-01 E 123.456,78 N 8.765.432,10"), false)
})

test("conferência com o memorial: confere e diverge", () => {
  const p = lerRodapePlanta(PLANTA)
  assert.equal(conferirPlantaComMemorial(p, { areaHa: 3.63, perimetroM: 1414.4 }).ok, true)
  const d = conferirPlantaComMemorial(p, { areaHa: 8.03, perimetroM: 1414.38 })
  assert.equal(d.ok, false)
  assert.match(d.avisos[0], /Área da planta/)
  assert.equal(conferirPlantaComMemorial(p, {}).ok, true)
})

test("mensagem pede o memorial e não expõe o código", () => {
  const m = mensagemParaUsuario("PLANTA_SEM_VERTICES")
  assert.match(m, /memorial descritivo/)
  assert.equal(m.includes("PLANTA_SEM_VERTICES"), false)
})
