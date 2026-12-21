// Auditoria por LLM em sombra: leitura da resposta JSON e comparação com as regras (sem rede).
import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { lerRespostaLLM, compararLeituras, montarPrompt } = require("../../.test-build/geomark-core/auditoria-llm.js")

const regras = {
  lote: "22", gleba: undefined, municipio: "São Miguel do Guaporé", uf: "RO", perimetroM: 76.26,
  segmentos: [
    { de: "M-01", para: "M-05", azimute: 104.84, distancia: 8.12 },
    { de: "M-05", para: "M-12", azimute: 195.127, distancia: 30 },
  ],
}

test("lê JSON com cerca de código e vírgula decimal em string", () => {
  const l = lerRespostaLLM('```json\n{"lote":"22","perimetroM":"76,26","segmentos":[{"de":"M-01","para":"M-05","azimute":104.84,"distancia":8.12}]}\n```')
  assert.equal(l.lote, "22")
  assert.equal(l.perimetroM, 76.26)
  assert.equal(l.segmentos.length, 1)
})

test("resposta que não é JSON devolve null", () => {
  assert.equal(lerRespostaLLM("não consegui"), null)
  assert.equal(lerRespostaLLM("{quebrado"), null)
})

test("leituras iguais concordam (acentos e caixa ignorados)", () => {
  const llm = { lote: "22", municipio: "SAO MIGUEL DO GUAPORE", uf: "ro", perimetroM: 76.26, segmentos: regras.segmentos }
  assert.equal(compararLeituras(regras, llm).concordam, true)
})

test("aponta distância, azimute e quantidade divergentes", () => {
  const llm = {
    lote: "22", municipio: "São Miguel do Guaporé", uf: "RO", perimetroM: 76.26,
    segmentos: [{ de: "M-01", para: "M-05", azimute: 104.84, distancia: 80.12 }],
  }
  const { divergencias, concordam } = compararLeituras(regras, llm)
  assert.equal(concordam, false)
  assert.ok(divergencias.some((d) => d.campo === "qtdSegmentos"))
  assert.ok(divergencias.some((d) => d.campo === "segmento 1 distância" && d.llm === 80.12))
})

test("azimute atravessando 360° e diferença de 1 segundo não divergem", () => {
  const r = { segmentos: [{ de: "A", para: "B", azimute: 359.9999, distancia: 10 }] }
  const l = { segmentos: [{ de: "A", para: "B", azimute: 0.0001, distancia: 10 }] }
  assert.equal(compararLeituras(r, l).concordam, true)
})

test("prompt limita o texto enviado", () => {
  assert.ok(montarPrompt("x".repeat(50000), 1000).length < 3000)
})
