import assert from "node:assert/strict"
import test from "node:test"
import { converterPaginasAzure } from "./azure-document-intelligence.ts"

test("converte palavras do Azure (polígono em polegadas, y a partir do topo) para pontos do pdf.js", () => {
  const mapa = converterPaginasAzure([
    {
      pageNumber: 1,
      unit: "inch",
      width: 8.5,
      height: 11,
      words: [
        { content: "M-01", polygon: [1, 1, 2, 1, 2, 1.2, 1, 1.2] },
        { content: "  ", polygon: [1, 2] },
        { content: "N", polygon: [] },
      ],
    },
  ])
  const itens = mapa.get(1)
  assert.equal(itens.length, 1)
  assert.equal(itens[0].texto, "M-01")
  assert.equal(itens[0].x, 72)
  // y = linha de base da palavra (1,2 pol), não o canto superior
  assert.ok(Math.abs(itens[0].y - (11 * 72 - 1.2 * 72)) < 1e-6)
})

test("página inclinada: palavras da mesma linha ficam na mesma altura depois de corrigir a inclinação", () => {
  const ang = 0.02 // ~1,1 graus
  const palavras = []
  for (let linha = 0; linha < 10; linha++) {
    for (let col = 0; col < 4; col++) {
      const x = 1 + col * 1.5
      const y = 1 + linha * 0.25 + x * Math.tan(ang) // a linha desce com a largura
      // palavras com alturas diferentes (ex.: símbolo de grau alto)
      const h = col === 1 ? 0.3 : 0.15
      palavras.push({ content: `L${linha}C${col}`, polygon: [x, y - (h - 0.15), x + 1, y - (h - 0.15) + 1 * Math.tan(ang), x + 1, y + 0.15 + Math.tan(ang), x, y + 0.15] })
    }
  }
  const itens = converterPaginasAzure([{ pageNumber: 1, unit: "inch", width: 8.5, height: 11, words: palavras }]).get(1)
  for (let linha = 0; linha < 10; linha++) {
    const ys = itens.filter((i) => i.texto.startsWith(`L${linha}C`)).map((i) => i.y)
    assert.ok(Math.max(...ys) - Math.min(...ys) < 4, `linha ${linha} espalhada: ${ys}`)
  }
})

test("página sem palavras vira lista vazia", () => {
  const mapa = converterPaginasAzure([{ pageNumber: 2, unit: "inch", height: 11 }])
  assert.deepEqual(mapa.get(2), [])
})
