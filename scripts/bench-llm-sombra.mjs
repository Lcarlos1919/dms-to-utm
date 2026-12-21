// Mede o LLM contra as regras nos memoriais de uma pasta (PDFs com texto ou .txt). Uso:
//   pnpm exec tsc -p tsconfig.geomark-test.json
//   LLM_SOMBRA_PROVEDOR=openai LLM_SOMBRA_URL=http://localhost:3001/v1 LLM_SOMBRA_KEY=... LLM_SOMBRA_MODELO=auto \
//     node scripts/bench-llm-sombra.mjs "D:\claude\memoriais-base-vertix" saida.csv
// (ou GEMINI_API_KEY=... para o Gemini). PDFs escaneados (sem texto) são pulados: precisam do OCR do app.
// ATENÇÃO LGPD: o texto vai para o provedor. Use só memoriais do próprio dono/teste.
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, extname } from "node:path"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const b = "../.test-build/geomark-core/"
const { lerMemorial } = require(b + "memorial.js")
const { montarPrompt, lerRespostaLLM, compararLeituras } = require(b + "auditoria-llm.js")

const [pasta, saida = "bench-llm.csv"] = process.argv.slice(2)
if (!pasta) throw new Error("Informe a pasta dos memoriais.")
const prov = process.env.LLM_SOMBRA_PROVEDOR === "openai" ? "openai" : "gemini"
const modelo = process.env.LLM_SOMBRA_MODELO || (prov === "gemini" ? "gemini-flash-lite-latest" : "auto")

async function texto(arq) {
  if (extname(arq).toLowerCase() === ".txt") return readFileSync(arq, "utf8")
  const { extractText, getDocumentProxy } = await import("unpdf")
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(arq)))
  return (await extractText(pdf, { mergePages: true })).text
}

async function chamar(prompt) {
  if (prov === "gemini") {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0, maxOutputTokens: 8192, responseMimeType: "application/json", thinkingConfig: { thinkingBudget: 0 } } }),
    })
    if (!r.ok) throw new Error("HTTP " + r.status)
    const j = await r.json()
    return { resp: j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "", tin: j.usageMetadata?.promptTokenCount, tout: j.usageMetadata?.candidatesTokenCount }
  }
  const r = await fetch(`${process.env.LLM_SOMBRA_URL.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LLM_SOMBRA_KEY ?? ""}` },
    body: JSON.stringify({ model: modelo, temperature: 0, max_tokens: 8192, messages: [{ role: "user", content: prompt }] }),
  })
  if (!r.ok) throw new Error("HTTP " + r.status)
  const j = await r.json()
  return { resp: j.choices?.[0]?.message?.content ?? "", tin: j.usage?.prompt_tokens, tout: j.usage?.completion_tokens }
}

const linhas = [["arquivo", "status", "segRegras", "segLLM", "divergencias", "tokensEntrada", "tokensSaida", "ms", "formato", "detalhe"]]
for (const nome of readdirSync(pasta).filter((n) => /\.(pdf|txt)$/i.test(n)).sort()) {
  const t = await texto(join(pasta, nome)).catch(() => "")
  if (t.trim().length < 200) { linhas.push([nome, "sem_texto(escaneado)", "", "", "", "", "", "", "", ""]); continue }
  const regras = lerMemorial(t)
  const ini = Date.now()
  try {
    const { resp, tin, tout } = await chamar(montarPrompt(t))
    const ms = Date.now() - ini
    const llm = lerRespostaLLM(resp)
    if (!llm) { linhas.push([nome, "json_invalido", regras.segmentos.length, "", "", tin, tout, ms, "", resp.slice(0, 80)]); continue }
    const { divergencias } = compararLeituras({ lote: regras.lote, gleba: regras.gleba, municipio: regras.municipio, uf: regras.uf, areaHa: regras.areaHa, perimetroM: regras.perimetroM, segmentos: regras.segmentos }, llm)
    linhas.push([nome, divergencias.length ? "diverge" : "concorda", regras.segmentos.length, llm.segmentos.length, divergencias.length, tin, tout, ms, llm.formato ?? "", divergencias.slice(0, 4).map((d) => `${d.campo}: regras=${d.regras} llm=${d.llm}`).join(" | ")])
  } catch (e) {
    linhas.push([nome, "erro", regras.segmentos.length, "", "", "", "", Date.now() - ini, "", String(e.message)])
  }
}
const csv = linhas.map((l) => l.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\n")
writeFileSync(saida, csv)
console.log(csv)
