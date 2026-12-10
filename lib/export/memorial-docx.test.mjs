import assert from "node:assert/strict"
import test from "node:test"
import { arquivosDocx, trechos } from "./memorial-docx.ts"
import { criarZip } from "../topocad/zip.ts"

const vs = [
  { nome: "P-01", este: 500000, norte: 7740000, azimuteDms: "90°00'00\"", distanciaM: 100, confrontacao: "Rio & Cia <norte>" },
  { nome: "P-02", este: 500100, norte: 7740000, azimuteDms: "0°00'00\"", distanciaM: 100.5 },
  { nome: "P-03", este: 500100, norte: 7740100, azimuteDms: "270°00'00\"", distanciaM: 100 },
]
const dados = { projeto: "Fazenda Boa Vista", municipio: "Cuiabá/MT", cliente: "José", matricula: "12.345", datum: "SIRGAS 2000", fuso: "Fuso 21S", areaM2: 10000, perimetroM: 300.5, emitidoEm: new Date("2026-12-10T12:00:00Z") }

test("trechos fecham no ponto inicial", () => {
  const t = trechos(vs)
  assert.equal(t.length, 3)
  assert.ok(t[2].includes("fechando o perímetro"))
  assert.ok(t[0].includes("100,00 m"))
})

test("DOCX tem as 3 partes obrigatórias e escapa XML", () => {
  const arq = arquivosDocx(vs, dados)
  assert.deepEqual(arq.map((a) => a.nome), ["[Content_Types].xml", "_rels/.rels", "word/document.xml"])
  const xml = arq[2].conteudo
  assert.ok(xml.includes("Rio &amp; Cia &lt;norte&gt;"))
  assert.ok(xml.includes("Matrícula: 12.345"))
  const zip = criarZip(arq)
  assert.equal(zip[0], 0x50)
})
