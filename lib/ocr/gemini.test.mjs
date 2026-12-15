import assert from "node:assert/strict"
import test from "node:test"
import { separarPaginasGemini } from "./gemini.ts"

test("separa a transcrição do Gemini por marcador de página e ignora páginas não pedidas", () => {
  const resposta = [
    "=== PÁGINA 1 ===",
    "LOTE 01 AREA 12,5 ha",
    "NORTE- Lote 40",
    "=== PÁGINA 2 ===",
    "SUL- Lote 17",
    "=== PÁGINA 3 ===",
    "texto que não foi pedido",
  ].join("\n")
  const mapa = separarPaginasGemini(resposta, [1, 2])
  assert.equal(mapa.get(1), "LOTE 01 AREA 12,5 ha\nNORTE- Lote 40")
  assert.equal(mapa.get(2), "SUL- Lote 17")
  assert.equal(mapa.has(3), false)
})

test("página sem texto na resposta não entra no resultado", () => {
  const mapa = separarPaginasGemini("=== PÁGINA 1 ===\n   \n=== PÁGINA 2 ===\nOESTE- Lote 05", [1, 2])
  assert.equal(mapa.has(1), false)
  assert.equal(mapa.get(2), "OESTE- Lote 05")
})

test("400 do Gemini com thinkingBudget: repete o pedido sem esse campo", async () => {
  const { transcreverPaginasComGemini } = await import("./gemini.ts")
  const corpos = []
  const original = globalThis.fetch
  process.env.GEMINI_API_KEY = "chave-de-teste"
  globalThis.fetch = async (_url, init) => {
    corpos.push(JSON.parse(init.body))
    if (corpos.length === 1) return new Response(JSON.stringify({ error: { message: "Request contains an invalid argument." } }), { status: 400 })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "=== PÁGINA 3 ===\nM-1 - M-2 90°00'00\" 10,00" }] } }] }), { status: 200 })
  }
  try {
    const r = await transcreverPaginasComGemini(new Uint8Array([1, 2, 3]), [3])
    assert.equal(corpos.length, 2)
    assert.ok(corpos[0].generationConfig.thinkingConfig)
    assert.equal(corpos[1].generationConfig.thinkingConfig, undefined)
    assert.match(r.get(3), /M-1/)
  } finally {
    globalThis.fetch = original
    delete process.env.GEMINI_API_KEY
  }
})
