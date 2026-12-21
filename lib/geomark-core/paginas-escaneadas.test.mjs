import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
const { situacaoDaPagina, ocrSubstituiNativo } = createRequire(import.meta.url)("../../.test-build/geomark-core/paginas-escaneadas.js")

test("classificação da página", () => {
  assert.equal(situacaoDaPagina(0, 1), "sem_texto")
  assert.equal(situacaoDaPagina(400, 1), "suspeita_carimbo") // carimbo sobre imagem escaneada
  assert.equal(situacaoDaPagina(400, 0), "texto")            // PDF digital curto, sem imagem
  assert.equal(situacaoDaPagina(2500, 3), "texto")           // página cheia de texto, mesmo com logo
})
test("OCR só substitui o nativo quando traz bem mais", () => {
  assert.equal(ocrSubstituiNativo("a".repeat(300), "b".repeat(310)), false)
  assert.equal(ocrSubstituiNativo("a".repeat(300), "b".repeat(1500)), true)
})
