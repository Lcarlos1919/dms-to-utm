import test from "node:test"
import assert from "node:assert/strict"
import { resumoMarkdown, sanitizarContagens } from "./erros-leitura-resumo.ts"

test("sanitizarContagens mantém só números de pistas conhecidas", () => {
  const r = sanitizarContagens({ azimute: 3.4, vertice: 0, texto: "Fulano da Silva", rumo: "x" })
  assert.deepEqual(r, { azimute: 3, vertice: 0 })
  assert.equal(sanitizarContagens("abc"), null)
})

test("resumoMarkdown agrupa por código e etapa e não inclui texto livre", () => {
  const md = resumoMarkdown([
    { criado_em: "2026-12-25T10:00:00Z", codigo: "SEM_SEGMENTO", etapa: "motor", memorial_type: "azimute", status: "aberto", leitor_versao: "x", contagens: { azimute: 0 } },
    { criado_em: "2026-12-26T10:00:00Z", codigo: "SEM_SEGMENTO", etapa: "motor", memorial_type: "azimute", status: "regra_criada", leitor_versao: "x", contagens: null },
    { criado_em: "2026-12-26T11:00:00Z", codigo: "OCR_VAZIO", etapa: "ocr", memorial_type: null, status: "aberto", leitor_versao: null, contagens: null },
  ], "2026-12-26")
  assert.match(md, /tipo: erro-memorial/)
  assert.match(md, /\| SEM_SEGMENTO \| motor \| 2 \| 1 \| azimute \| 2026-12-26 \|/)
  assert.match(md, /3 falhas, 2 abertas/)
})
