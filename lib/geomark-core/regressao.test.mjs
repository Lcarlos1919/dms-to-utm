// Suíte de regressão orientada a DADOS: cada caso é uma linha em regressao.casos.json (nome, fonte do texto, resultado esperado).
// Memorial novo = fixture + uma linha; nenhum teste novo em código. Para regenerar após melhora intencional:
//   REGRESSAO_GRAVAR=1 pnpm run test:azimute   (e revisar o diff do JSON)
import assert from "node:assert/strict"
import test from "node:test"
import fs from "node:fs"
import { createRequire } from "node:module"
import { memoriais, textoDe } from "./fixtures-incra.mjs"
import { ocrLote07, ocrLote56 } from "./fixtures-ocr-real.mjs"

const require = createRequire(import.meta.url)
const dir = "../../.test-build/geomark-core/"
const { lerMemorial } = require(dir + "memorial.js")

const fontes = {
  ...Object.fromEntries(Object.keys(memoriais).map((k) => [`incra:${k}`, () => textoDe(k)])),
  "ocr:lote07": () => ocrLote07,
  "ocr:lote56": () => ocrLote56,
}
const arquivo = new URL("./regressao.casos.json", import.meta.url)
const foto = (t) => {
  const m = lerMemorial(t)
  return {
    formato: m.leitura?.formato ?? null,
    confianca: m.leitura?.confianca ?? null,
    segmentos: m.segmentos.length,
    fecha: m.conferencia?.valido === true,
    lote: m.lote ?? null,
    gleba: m.gleba ?? null,
    uf: m.uf ?? null,
  }
}

if (process.env.REGRESSAO_GRAVAR) {
  const novo = {}
  for (const [nome, f] of Object.entries(fontes)) novo[nome] = foto(f())
  fs.writeFileSync(arquivo, JSON.stringify(novo, null, 2) + "\n")
}
const esperado = JSON.parse(fs.readFileSync(arquivo, "utf8"))

test("todo caso da suíte tem fonte e vice-versa", () => {
  assert.deepEqual(Object.keys(esperado).sort(), Object.keys(fontes).sort())
})
for (const [nome, f] of Object.entries(fontes)) {
  test(`regressão: ${nome}`, () => assert.deepEqual(foto(f()), esperado[nome]))
}
